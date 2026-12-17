"""Stage, render and verify individual 3D cuts for the Studio timeline."""

import hashlib
import base64
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image

from installer import ROOT, blender, emit
from scene_geometry import write_scene
from worker import cmd, duration, ff

IDENTITY = re.compile(r"^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$")
DATA = ROOT / "data"
SIZES = {("mv", 720): (1280, 720), ("mv", 1080): (1920, 1080),
         ("manga", 720): (1280, 720), ("manga", 1080): (1920, 1080),
         ("trailer", 720): (1280, 720), ("trailer", 1080): (1920, 1080),
         ("short", 720): (720, 1280), ("short", 1080): (1080, 1920)}


def isolated(folder, name):
    path = folder / name
    if path.is_symlink() or not path.resolve().is_relative_to(folder.resolve()):
        raise ValueError("描画ファイルが作業領域を越えています")
    return path


def content_hash(path):
    digest = hashlib.sha256()
    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1024*1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def directory(options):
    run_id, cut_id = options["runId"], options["cut"]["cutId"]
    if not IDENTITY.fullmatch(run_id) or not IDENTITY.fullmatch(cut_id):
        raise ValueError("描画の実行IDまたはカットを確認してください")
    return isolated(DATA, f"scene-runs/{run_id}/{cut_id}")


def stage(options, location):
    cut = options["cut"]
    width, height = SIZES[(options["mode"], options["resolution"])]
    foreground = "separate" if "pillar" in cut["foregroundIds"] else "together"
    settings = {"stage":cut["sceneId"], "frames":cut["frames"], "width":width, "height":height,
                "move":cut["camera"]["move"], "travel":cut["camera"]["travelM"],
                "fov":cut["camera"]["verticalFovDeg"], "renderer":"auto",
                "track":cut["camera"].get("track")}
    write_scene(location, **settings, foreground=foreground)
    if cut.get("actor"):
        actor=cut["actor"]
        source=require_asset(options["assets"],actor["rigId"],"glb")
        shutil.copyfile(source,isolated(location,"actor.glb"))
        spec=isolated(location,"blender.json")
        config=json.loads(spec.read_text(encoding="utf-8"))
        config["actor"]=actor
        if "orbitDegrees" in cut["camera"]:
            config["actorOrbitDegrees"]=cut["camera"]["orbitDegrees"]
        spec.write_text(json.dumps(config),encoding="utf-8")
    if foreground == "separate":
        write_scene(isolated(location, "foreground"), **settings, foreground="only")
    emit(stage="3Dの舞台とカメラを準備しました", width=width, height=height)


def render_blender(location, timeout):
    command = blender()
    if not command:
        raise ValueError("環境・API設定でBlenderを導入してください")
    base = [command, "--background", "--factory-startup", "--disable-autoexec",
            "--python-exit-code", "3", "--python", str(ROOT/"blender_scene.py"), "--"]
    for root in (location, isolated(location,"foreground")):
        if not (root/"blender.json").is_file():
            continue
        emit(stage="Blender • フレームを描画中")
        log = isolated(root,"blender.log")
        with log.open("xb") as out:
            status = subprocess.run([*base, str(root/"blender.json")], stdout=out, stderr=subprocess.STDOUT, timeout=timeout)
        if status.returncode:
            raise ValueError("Blenderの描画に失敗しました。カットは保留です")
    emit(stage="Blenderの描画完了", renderer="cycles-cpu", engine="blender")


def frames_of(root, engine, size, count, *, alpha=False):
    config = {"blender":("blender","frame_",1), "formframe":("formframe","rgb_",0)}
    folder, prefix, start = config[engine]
    folder = isolated(root,folder)
    required = [f"{prefix}{i+start:04}.png" for i in range(count)]
    if sorted(p.name for p in folder.glob("*.png")) != required:
        raise ValueError("3Dフレームの枚数または番号が設計と一致しません")
    digests = set()
    for name in required:
        path = isolated(folder,name)
        with Image.open(path) as picture:
            if picture.size != size or picture.format != "PNG" or (alpha and picture.mode != "RGBA"):
                raise ValueError("3Dフレームの解像度または透過形式が不正です")
            picture.load()
        digests.add(content_hash(path))
    if len(digests) == 1 and count > 1:
        return folder/f"{prefix}%04d.png",start,False
    return folder/f"{prefix}%04d.png",start,True


def require_asset(assets, identifier, kind):
    entry = assets.get(identifier)
    if not entry or entry["kind"] != kind or not IDENTITY.fullmatch(identifier):
        raise ValueError("素材の識別子が無効です")
    import_dir = DATA / ("mv-assets" if kind in ("audio","video") else "scene-assets")
    path = isolated(import_dir,identifier+"."+kind)
    if path.stat().st_size != entry["bytes"] or content_hash(path) != entry["sha256"]:
        raise ValueError("採用後に素材が変わっています。再読と再承認が必要です")
    return path


def video_frames(path):
    info = cmd("ffprobe","-v","error","-select_streams","v:0","-count_frames",
               "-show_entries","stream=nb_read_frames","-of","csv=p=0",path).strip()
    if not info.isdigit():
        raise ValueError("遠隔または破損した動画は使用できません")
    return int(info)

def source_dimensions(path):
    dimensions = cmd("ffprobe","-v","error","-select_streams","v:0",
                     "-show_entries","stream=width,height","-of","csv=p=0:s=x",path).strip()
    if not re.fullmatch(r"\d+x\d+", dimensions):
        raise ValueError("人物素材の解像度を取得できません")
    return tuple(map(int,dimensions.split("x")))


def local_video(path):
    with path.open("rb") as file:
        header=file.read(12)
    if header[4:8]!=b"ftyp" and header[:4]!=b"\x1a\x45\xdf\xa3":
        raise ValueError("人物素材には自己完結したMP4、MOV、WebMまたはMKVを指定してください")
    return path


def subject_frame(options):
    identifier, frame = options["asset"], options["frame"]
    if not IDENTITY.fullmatch(identifier) or type(frame) is not int or not 0 <= frame <= 24*3600:
        raise ValueError("人物の確認用フレームを指定してください")
    source = local_video(isolated(DATA/"mv-assets", identifier+".video"))
    picture = subprocess.check_output([
        "ffmpeg","-v","error","-nostdin","-protocol_whitelist","file,pipe","-ss",str(frame/24),"-i",str(source),"-an",
        "-vf","scale=960:540:force_original_aspect_ratio=decrease,setsar=1",
        "-frames:v","1","-threads","2","-f","image2pipe","-vcodec","mjpeg","pipe:1",
    ], timeout=10)
    if not picture:
        raise ValueError("素材に指定したフレームがありません")
    emit(jpeg=base64.b64encode(picture).decode("ascii"))


def verify_matte(path, count):
    pixels = subprocess.check_output([
        "ffmpeg","-v","error","-nostdin","-i",str(path),"-vf","alphaextract,scale=48:27,format=gray",
        "-frames:v",str(count),"-f","rawvideo","pipe:1",
    ])
    inspect_subject_matte(pixels, count)


def inspect_subject_matte(pixels, count):
    """Reject broken masks and abrupt translations of the entire visible subject."""
    width, height = 48, 27
    area = width * height
    if len(pixels) != area * count:
        raise ValueError("人物の透過マスクを検査できません")

    previous = None
    previous_motion = None
    pending = None

    def similar_motion(first, second):
        dx, dy = (a - b for a, b in zip(first, second))
        return (dx / width)**2 + (dy / height)**2 < .032**2

    for frame in range(count):
        grid = pixels[frame*area:(frame+1)*area]
        mask = {(i % width, i // width) for i, value in enumerate(grid) if value >= 128}
        if not .02 <= len(mask) / area <= .93:
            raise ValueError(f"フレーム {frame+1} で人物と背景を分離できません")

        center = tuple(sum(axis) / len(mask) for axis in zip(*mask))
        if previous is not None:
            last_mask, last_center = previous
            motion = tuple(now - before for now, before in zip(center, last_center))
            if pending is not None and not similar_motion(pending[1], motion):
                raise ValueError(f"フレーム {pending[0]+1} で人物の表示位置が急に飛びました。素材と合成位置を確認してください")
            pending = None
            dx, dy = map(round, motion)
            continuous = previous_motion is not None and similar_motion(previous_motion, motion)
            # Compare the whole silhouette, then require a change in motion
            # on either side of the jump. A fast, continuous move is valid.
            if not continuous and (dx / width)**2 + (dy / height)**2 >= .05**2:
                unshifted = len(mask & last_mask)
                shifted = len(mask & {(x + dx, y + dy) for x, y in last_mask})
                average_area = (len(last_mask) + len(mask)) / 2
                if shifted >= .76 * average_area and shifted - unshifted >= .2 * average_area:
                    pending = frame, motion
            previous_motion = motion
        previous = mask, center
    if pending is not None and count >= 3:
        raise ValueError(f"フレーム {pending[0]+1} で人物の表示位置が急に飛びました。素材と合成位置を確認してください")



def prepare_subject(source, cut, assets, size, location, options):
    local_video(source)
    start = cut["source"]["inFrame"]/24
    count = cut["frames"]
    width,height = size
    matte = cut["matte"]
    if duration(source) < start+count/24-.002:
        raise ValueError("人物映像の元の区間に指定のフレームがありません")
    kind = matte["kind"]
    mask_start = start
    if kind=="tracked" and source_dimensions(source)==(1280,736) and width>1280 and height>720:
        normalized=isolated(location,"subject-tracking-input.mkv")
        ff("-ss",start,"-i",source,"-vf","fps=24,crop=1280:720:0:8,setsar=1",
           "-frames:v",count,"-an","-c:v","ffv1","-threads",3,normalized)
        source,start=normalized,0
    if kind == "alpha":
        pixel = cmd("ffprobe","-v","error","-select_streams","v:0","-show_entries","stream=pix_fmt",
                    "-of","csv=p=0",source).strip()
        if not pixel.startswith(("rgba","argb","bgra","abgr","yuva","gbrap")):
            raise ValueError("取り込んだ動画に人物のアルファチャンネルを確認できません")
    elif kind == "provided":
        mask = require_asset(assets,matte["assetId"],"mask")
        if duration(mask) < start+count/24-.002:
            raise ValueError("人物マスクの範囲が元の映像と一致しません")
    elif kind == "tracked":
        result = subprocess.run([sys.executable, str(ROOT/"scene_matte.py"), str(source), str(start),
                                 str(count), str(location)], input=json.dumps(matte["anchors"]),
                                text=True, stdout=subprocess.PIPE,
                                timeout=max(1,options.get("budget",300)))
        try:
            tracked = json.loads(result.stdout.strip().splitlines()[-1])
        except (ValueError, IndexError) as error:
            raise ValueError("人物追跡の結果を確認できません") from error
        if result.returncode:
            raise ValueError(tracked.get("error","人物追跡に失敗しました"))
        evidence = tracked["tracking"]
        isolated(location,"tracking.json").write_text(json.dumps(evidence),encoding="utf-8")
        mask,mask_start = isolated(location,"tracking-matte.mkv"),0
    # Masks and RGB use the same full-frame fit, with an explicit black matte margin.
    fit = f"scale={width}:{height}:force_original_aspect_ratio=decrease:flags=lanczos,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2"
    target = location/"subject.mov"
    tokens = ["-ss",start,"-i",source]
    if kind in ("chroma","tracked"):
        original_size = source_dimensions(source)
        if any(original < output for original,output in zip(original_size,size)):
            from upscale import enhance, weights
            clip = location/"subject-original.mp4"
            enhanced = location/"subject-enhanced.mp4"
            ff(*tokens,"-an","-vf","fps=24,setsar=1","-frames:v",count,
               "-c:v","libx264","-threads",3,"-crf",12,clip)
            if video_frames(clip) != count:
                raise ValueError("超解像する人物素材の枚数が一致しません")
            enhance(clip,enhanced,"3D合成用の人物")
            if video_frames(enhanced) != count:
                raise ValueError("超解像後の人物素材の枚数が一致しません")
            evidence={"model":"AnimeSharpV2","modelSha256":content_hash(weights()),"frames":count,
                      "input":original_size,"output":source_dimensions(enhanced),"sha256":content_hash(enhanced)}
            isolated(location,"upscale.json").write_text(json.dumps(evidence),encoding="utf-8")
            emit(upscale=evidence)
            tokens = ["-i",enhanced]
    if kind == "chroma":
        tokens += ["-filter_threads","2","-vf",
                   f"fps=24,setsar=1,format=yuva444p,chromakey=0x00ff00:0.18:0.1,"
                   f"format=rgba,despill=type=green,{fit}:color=black@0,format=rgba"]
    elif kind in ("provided","tracked"):
        tokens += ["-ss",mask_start,"-i",mask,"-filter_complex_threads",1,"-filter_complex",
                   f"[0:v]fps=24,setsar=1,{fit},format=rgb24[v];[1:v]fps=24,setsar=1,{fit},format=gray[m];[v][m]alphamerge[vout]",
                   "-map","[vout]"]
    else:
        tokens += ["-vf",f"fps=24,setsar=1,format=rgba,{fit}:color=black@0,format=rgba"]
    ff(*tokens,"-an","-frames:v",count,"-c:v","qtrle","-pix_fmt","argb",target)
    if video_frames(target) != count:
        raise ValueError("人物映像とマスクの枚数がカットに一致しません")
    verify_matte(target,count)
    return target


def finish(options, location):
    cut = options["cut"]
    size = SIZES[(options["mode"], options["resolution"])]
    count = cut["frames"]
    engine = options["engine"]
    sequence,start,changes = frames_of(location,engine,size,count)
    if cut["camera"]["move"] != "hold" and count > 1 and not changes:
        raise ValueError("カメラを動かす設計ですがフレームが停止しています")
    args = ["-framerate",24,"-start_number",start,"-i",sequence]
    filters = []
    is_hybrid = cut["mode"] == "hybrid"
    has_foreground = "pillar" in cut["foregroundIds"]
    if is_hybrid:
        source = require_asset(options["assets"],cut["source"]["assetId"],"video")
        args += ["-i",prepare_subject(source,cut,options["assets"],size,location,options)]
        filters.append("[0:v][1:v]overlay=shortest=1:format=auto[subject]")
    if has_foreground:
        if engine != "blender":
            raise ValueError("手前の柱を重ねるカットはBlenderで描画してください")
        front = 2 if is_hybrid else 1
        sequence,start,_ = frames_of(isolated(location,"foreground"),engine,size,count,alpha=True)
        args += ["-framerate",24,"-start_number",start,"-i",sequence]
        background = "subject" if is_hybrid else "0:v"
        filters.append(f"[{background}][{front}:v]overlay=shortest=1:format=auto[out]")
    if filters:
        args += ["-filter_complex_threads",2,"-filter_complex",";".join(filters),"-map","[out]" if has_foreground else "[subject]"]
    temporary = isolated(location,"encoded.mp4")
    ff(*args,"-an","-frames:v",count,"-c:v","libx264","-threads",3,"-crf",17,
       "-preset","fast","-pix_fmt","yuv420p","-movflags","+faststart",temporary)
    if video_frames(temporary) != count:
        raise ValueError("合成後のカットの枚数が一致しません")
    final = isolated(location,"cut.mp4")
    temporary.replace(final)
    emit(stage="カットの描画・照合完了", frames=count, engine=engine, sha256=content_hash(final), width=size[0],height=size[1])


if __name__ == "__main__":
    try:
        opts = json.load(sys.stdin)
        operation = sys.argv[1]
        if operation == "subject-frame":
            subject_frame(opts)
        elif operation == "stage":
            stage(opts, directory(opts))
        elif operation == "blender":
            render_blender(directory(opts), opts["budget"])
        elif operation == "finish":
            finish(opts, directory(opts))
        else:
            raise ValueError("3D操作を確認してください")
    except (KeyError, ValueError, OSError, subprocess.SubprocessError) as error:
        emit(error=str(error)[:220])
        sys.exit(1)
