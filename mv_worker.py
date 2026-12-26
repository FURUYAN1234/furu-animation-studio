"""Song-led Studio timeline export and single-shot H3 footage."""

import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import numpy as np

from PIL import Image, ImageOps

from dialogue import driven
from frame_audit import scan_movie
from mv_title import load_logo, overlay_filters
from mv_visual import compose, title_card
from shots import CACHE, OUTPUT, ROOT, render, report
from worker import cmd, duration, ff, subtitle, timestamp

FPS = 24
ASSETS = ROOT / 'data' / 'mv-assets'


def review_timeline(project, folder):
    boundaries = [0]
    for cut in project['cuts']:
        boundaries.append(boundaries[-1] + cut['frames'])
    movie = folder / 'anime.mp4'
    vertical = project.get('format') == 'short'
    track = 'unknown' if project.get('song') else 'na'
    try:
        if not project.get('song'):
            raise ValueError('No soundtrack')
        from appearance import audio, RATE
        intended = audio(ASSETS / (project['song']+'.audio'))
        if vertical:
            begin = round(project['songStart']*RATE/FPS)
            end = begin+round(project['durationFrames']*RATE/FPS)
            intended = intended[begin:end]
        actual = audio(movie)
        n = min(len(intended),len(actual))
        if n > 8000 and np.std(intended) > .0001:
            scores = [np.corrcoef(intended[200:n-200:12], actual[200+lag:n-200+lag:12])[0,1]
                      for lag in range(-120,121,4)]
            track = 'match' if max(scores) >= .96 else 'issue'
    except (OSError, ValueError, subprocess.SubprocessError):
        pass
    try:
        events = scan_movie(movie, boundaries, project['durationFrames'])
        frame_status = 'review' if events else 'checked'
    except (OSError, ValueError, subprocess.SubprocessError):
        events = []
        frame_status = 'unknown'
    rows = [{'cut': index + 1, 'start': boundaries[index] / FPS, 'times': [], 'results': {},
             'note': cut.get('reviewNote', '')} for index, cut in enumerate(project['cuts'])]
    if rows:
        import cv2
        capture = cv2.VideoCapture(str(movie))
        try:
            for index, row in enumerate(rows):
                begin, end = boundaries[index:index+2]
                # Include the actual last frame. A prop can vanish after a sampled near-end frame.
                samples = [begin + round((end - begin - 1) * fraction) for fraction in (0, .33, .67, 1)]
                sw, sh = (270,480) if vertical else (480,270)
                grid = Image.new('RGB', (sw*2, sh*2))
                for j, frame in enumerate(samples):
                    capture.set(cv2.CAP_PROP_POS_FRAMES, frame)
                    ok, picture = capture.read()
                    if not ok:
                        break
                    sample = cv2.resize(picture, (sw, sh), interpolation=cv2.INTER_AREA)
                    grid.paste(Image.fromarray(sample[:, :, ::-1]), ((j % 2)*sw, (j // 2)*sh))
                else:
                    grid.save(folder / f'compare-{row["cut"]}.jpg', quality=90)
                    row['times'] = [round(frame/FPS, 3) for frame in samples]
        finally:
            capture.release()
    return {'mv': True, 'rows': rows, 'events': events, 'frames': frame_status, 'track': track,
            'captionCount': len(project['lyrics']), 'captionMode': project.get('captionStatus', 'unknown')}


def prepare_picture(source, start, span, frames, out, caption=None, size=(1920, 1080), focus=.5, locked=False):
    target=frames/FPS
    width, height = size
    fit=(f'scale={width}:{height}:force_original_aspect_ratio=increase:flags=lanczos,'
         f'crop={width}:{height}:x=(in_w-out_w)*{focus:.6f},setsar=1')
    speed = 1 if locked else target/span
    filters=f'setpts={speed:.10f}*(PTS-STARTPTS),fps=24,{fit}'
    if not locked:
        filters+=',tpad=stop_mode=clone:stop_duration=1'
    if caption:
        filters+=','+caption
    ff('-ss',start,'-t',span,'-i',source,'-map','0:v:0','-an','-vf',filters,
       '-frames:v',frames,'-c:v','libx264','-threads',3,'-preset','fast','-crf',
       '17','-pix_fmt','yuv420p',out)


def write_mv_title(stream, name, start, end, vertical=False, layer=2, *, work_title=False):
    # Separate from the lower lyric line and per-cut captions. ASS coordinates are 1280 x 720.
    text = name.replace('\\', '').replace('{', '').replace('}', '')
    max_chars = 14 if vertical else 24
    rows = [text[i:i+max_chars] for i in range(0,len(text),max_chars)] if vertical else (
        [text] if len(text)<=24 else [text[:(len(text)+1)//2],text[(len(text)+1)//2:]])
    size = min(62 if vertical else 94, (510 if vertical else 1100) // max(map(len, rows)))
    x, y = (315,720 if work_title else 300) if vertical else (640,210)
    fade = min(240, (end-start-1)*1000//(FPS*4))
    style = rf'{{\an5\pos({x},{y})\fs{size}\b1\bord4\shad2\3c&H25243B&\fad({fade},{fade})}}'
    lines = r'\N'.join(rows)
    # Floor to centiseconds so a boundary is active on exactly the requested frame.
    def at(frame):
        return timestamp((frame*100//FPS)/100)
    stream.write(f'Dialogue: {layer},{at(start)},{at(end)},Dialogue,,0,0,0,,{style}{lines}\n')


def write_mv_credit(stream, text, frames, *, ending, vertical, lyric_lines=0):
    if not text:
        return
    span=min(48,max(1,frames//3))
    start,end=(frames-span,frames) if ending else (0,span)
    if vertical:
        x,y,align=(52,930 if lyric_lines>1 else 1016,1) if ending else (52,120,7)
        width=505
    else:
        x,y,align=(1234,570 if lyric_lines>1 else 675,3) if ending else (46,78,7)
        width=950
    font=max(10,min(32,width//max(1,len(text))))
    override=rf'{{\an{align}\pos({x},{y})\fs{font}\b1\bord3\shad2\3c&H25243B&}}'
    def at(frame):
        return timestamp((frame*100//FPS)/100)
    stream.write(f'Dialogue: 3,{at(start)},{at(end)},Dialogue,,0,0,0,,{override}{text}\n')


def export_timeline(project, folder):
    from scene_worker import isolated, content_hash, video_frames, IDENTITY

    style = project.get('titleStyle', 'font')
    if style not in {'font', 'ai', 'upload', 'none'}:
        raise ValueError('作品名の表示方式を確認してください。')
    work_cues = project.get('titleCues', []) if style != 'none' else []
    effect = project.get('titleEffect', 'fade')
    if work_cues and effect not in {'assemble', 'fade', 'none'}:
        raise ValueError('題字の表示演出を確認してください。')
    author = project.get('author', '') if project.get('showAuthor') else ''
    logo = None
    if work_cues and style in {'ai', 'upload'}:
        identifier = project.get('titleLogo')
        if not isinstance(identifier, str) or not IDENTITY.fullmatch(identifier):
            raise ValueError('登録した透過PNGの題字を指定してください。')
        logo = load_logo(isolated(ASSETS,identifier+'.png'))
    vertical = project.get('format') == 'short'
    height = (project['resolution'] * 16)//9 if vertical else 1080
    width = project['resolution'] if vertical else 1920
    song = ASSETS / (project['song'] + '.audio') if project.get('song') else None
    start_frame = project.get('songStart', 0)
    length = project['durationFrames'] / FPS
    if song and vertical and duration(song) + .005 < (start_frame + project['durationFrames'])/FPS:
        raise ValueError('選んだ曲の範囲に映像の全体尺が収まりません。')
    if song and not vertical and abs(duration(song) - length) > 1 / FPS + .005:
        raise ValueError('曲と映像の全体尺が一致しません。最後のカットを調整してください。')
    timeline = []
    position = 0
    for index, cut in enumerate(project['cuts']):
        scene = project['sceneCuts'][index] if 'sceneCuts' in project else None
        info=ASSETS/(cut['asset']+'.singing.json')
        sync=json.loads(info.read_text(encoding='utf8')) if not (scene and scene['pure']) and info.is_file() else None
        if sync and (sync['song']!=project['song'] or sync['start']!=start_frame+position or
                     cut['from']!=0 or abs(cut['to']*FPS-cut['frames'])>.03 or sync['frames']!=cut['frames']):
            raise ValueError(f'カット {index+1} の歌唱素材と曲の位置・尺が一致しません。')
        timeline.append((cut, position, bool(sync), scene))
        position += cut['frames']
    parts = []
    cut_titles = []
    for index, (cut, position, locked, scene) in enumerate(timeline):
        report(stage=f'OP／MV • カット {index+1} / {len(project["cuts"])}')
        source = ASSETS / (cut['asset'] + '.video')
        start, end=cut['from'],cut['to']
        if scene:
            run_id,cut_id=scene['runId'],scene['cutId']
            if not all(IDENTITY.fullmatch(value) for value in (run_id,cut_id)):
                raise ValueError('3Dカットの書き出しIDを確認してください。')
            source=isolated(ROOT/'data'/'scene-runs',f'{run_id}/{cut_id}/cut.mp4')
            if content_hash(source)!=scene['sha256'] or video_frames(source)!=cut['frames']:
                raise ValueError('描画済み3Dカットが変わりました。再描画してください。')
            start,end,locked=0,cut['frames']/FPS,True
        if end > duration(source) + .05:
            raise ValueError(f'カット {index+1} の素材終了時刻が元の動画を越えています。')
        part = folder / f'mv-{index:03}.mp4'
        frames=cut['frames']
        target=frames/FPS
        title=title_card(folder/f'title-{index:03}.ass',cut['title'],target,ROOT) if cut.get('title') and not vertical else None
        layers=cut.get('layers',[])
        graphic=cut.get('graphic')
        composed=folder/f'composite-{index:03}.mp4' if graphic else part
        main=folder/f'base-{index:03}.mp4' if layers else composed
        prepare_picture(source,start,end-start,frames,main,None if layers or graphic else title,
                        size=(width,height),focus=cut.get('focus',.5),locked=locked)
        if vertical and cut.get('title'):
            cut_titles.append((cut['title'], position, position+frames))
        if layers:
            extra=[]
            for pos,layer in enumerate(layers):
                footage=ASSETS/(layer['asset']+'.video')
                start=layer['from']
                span=min(target,duration(footage)-start)
                if span<1/FPS:
                    raise ValueError(f'カット {index+1} の追加映像 {pos+1} の開始時刻を確認してください。')
                lane=folder/f'layer-{index:03}-{pos}.mp4'
                prepare_picture(footage,start,span,frames,lane)
                extra.append(lane)
            compose(main,extra,composed,frames,None if graphic else title)
        if graphic:
            layer=ASSETS/(graphic+'.graphic')
            ass=','+title if title else ''
            ff('-i',composed,'-c:v','libvpx-vp9','-i',layer,
               '-filter_complex_threads',2,'-filter_complex',
               f'[1:v]scale={width}:{height}:force_original_aspect_ratio=decrease,format=yuva420p[art];'
               '[0:v][art]overlay=(W-w)/2:(H-h)/2:eof_action=pass'+ass,
               '-an','-frames:v',frames,'-c:v','libx264','-threads',3,'-preset','fast','-crf','17','-pix_fmt','yuv420p',part)
        parts.append("file '{}'".format(part.name))
    concat = folder / 'mv-parts.txt'
    concat.write_text('\n'.join(parts)+'\n', encoding='utf8')
    needs_ass=bool(project['lyrics'] or cut_titles or author and not work_cues or project.get('showWatermark'))
    ass_filter = None
    if needs_ass:
        ass = folder / 'lyrics.ass'
        subtitle(ass, '', 0, 0, vertical=vertical, raised=project.get('captionRaised',vertical))
        with ass.open('a', encoding='utf8') as stream:
            for name, begin, end in cut_titles:
                overlaps=any(begin<cue['end'] and end>cue['start'] for cue in work_cues)
                write_mv_title(stream, name, begin, end, vertical, layer=1, work_title=overlaps)
            if author and not work_cues:
                write_mv_credit(stream, author, project['durationFrames'], ending=False, vertical=vertical)
            if project.get('showWatermark'):
                frames=project['durationFrames']
                start=(frames-min(48,max(1,frames//3)))/FPS
                lines=max((cue['text'].count('\n')+1 for cue in project['lyrics'] if cue['to']>start), default=0)
                write_mv_credit(stream, project['watermark'], frames, ending=True, vertical=vertical, lyric_lines=lines)
            for cue in project['lyrics']:
                text = cue['text'].replace('\\', '').replace('{', '').replace('}', '').replace('\n', r'\N')
                stream.write(f'Dialogue: 0,{timestamp(cue["from"])},{timestamp(cue["to"])},Dialogue,,0,0,0,,{text}\n')
        ass_filter=f'ass={ass.relative_to(ROOT)}'
    report(stage='OP／MV • 曲を合わせてMP4を書き出し')
    result = folder / 'anime.mp4'
    audio_input = ['-i', song] if song else []
    audio_map = ['-map', '1:a:0'] if song else []
    af = []
    if song and vertical:
        begin = start_frame*2000
        end = begin+project['durationFrames']*2000
        af = ['-af', f'aresample=48000,atrim=start_sample={begin}:end_sample={end},asetpts=PTS-STARTPTS']
    encode=['-c:v','libx264','-threads',4,'-preset','fast','-crf','17','-pix_fmt','yuv420p']
    with TemporaryDirectory(prefix='title-',dir=folder) as temporary:
        title_inputs, filters, video = [], [], '0:v:0'
        if work_cues:
            title_inputs, filters, mixed=overlay_filters(Path(temporary), work_cues, (width,height),
                                                       project['title'],author,logo,effect,1+bool(song))
            if ass_filter:
                filters.append(f'[{mixed}]{ass_filter}[output]')
                mixed='output'
            video=f'[{mixed}]'
        if filters:
            extra=['-filter_complex_threads',2,'-filter_complex',';'.join(filters),*encode]
        elif ass_filter:
            extra=['-vf',ass_filter,*encode]
        else:
            extra=['-c:v','copy']
        ff('-f', 'concat', '-safe', '1', '-i', concat, *audio_input, *title_inputs,
           '-map', video, *audio_map, *extra, '-t', length, *af, '-c:a', 'aac', '-b:a', '320k',
           '-ar', '48000', '-movflags', '+faststart', '-metadata', 'title='+project['title'], result)
    actual_frames = cmd('ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=nb_frames',
                        '-of','csv=p=0',result).strip()
    if int(actual_frames) != project['durationFrames'] or abs(duration(result)-length) > 1/FPS:
        raise ValueError('曲に対する映像の長さを確認できません。')
    dimensions=cmd('ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',result).strip()
    if dimensions != f'{width},{height}':
        raise ValueError('書き出しの解像度を確認できません。')
    thumbnail = folder / 'thumbnail.png'
    ff('-i', result, '-frames:v', 1, '-threads', 2, thumbnail)
    destination = OUTPUT/'FURU_Animation'/folder.name
    destination.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(result,destination/result.name)
    shutil.copyfile(thumbnail,destination/thumbnail.name)
    report(stage='OP／MV • 書き出し完了', file=str(destination/result.name), seconds=round(length,3))


def make_clip(settings, folder, references=False):
    picture = folder / 'keyframe.png'
    with Image.open(folder/'page') as src:
        size=(720,1280) if settings.get('vertical') else (1280,720)
        if settings.get('use')!='muse':size=(576,1024) if settings.get('vertical') else (1024,576)
        ImageOps.fit(src.convert('RGB'),size,Image.Resampling.LANCZOS).save(picture)
    CACHE.joinpath('art').mkdir(parents=True, exist_ok=True)
    key = hashlib.sha256(picture.read_bytes()).hexdigest()
    shutil.copyfile(picture, CACHE/'art'/(key+'.png'))
    shot = {'keyframe':key,'action':settings['motion'],'line':'','subject':'the same subject and background as the provided keyframe',
            'seed':int(folder.name[:8],16),'detail':False,'vertical':settings.get('vertical',False)}
    frames = round(settings['seconds']*FPS)
    sync=settings.get('singing')
    guide=None
    if sync:
        original=ASSETS/(sync['song']+'.audio')
        vocal=ASSETS/((sync.get('guide') or sync['song'])+'.audio')
        begin=sync['start']*2000
        start=begin+sync.get('offset',0)
        end=start+frames*2000
        if start<0 or duration(original)+.005<(sync['start']+frames)/FPS or duration(vocal)+.005<end/48000:
            raise ValueError('歌唱範囲が曲またはガイドの範囲外です。')
        guide=folder/'singing-guide.wav'
        ff('-i',vocal,'-vn','-af',f'aresample=48000,atrim=start_sample={start}:end_sample={end},asetpts=PTS-STARTPTS',
           '-ac',2,'-c:a','pcm_s16le',guide)
        from appearance import audio
        samples=audio(guide)
        if len(samples)<frames*8000/FPS-8 or np.max(np.abs(samples))<.001:
            raise ValueError('歌唱ガイドが無音か、指定した範囲に足りません。')
        shot.update(singing=sync.get('delivery')!='speech', subject=sync['singer'],line=sync.get('lyrics',''),
                    audio=hashlib.sha256(guide.read_bytes()).hexdigest())
    if references:
        shutil.copyfile(picture,folder/'ref-0.png')
        if guide:shutil.copyfile(guide,folder/'ref-0.wav')
        report(refs=[dict(frames=frames,vertical=settings.get('vertical',False),motion=settings['motion'],
                          guide=bool(guide),nativeAudio=settings.get('audio')=='muse',speaker=shot['subject'],line=shot['line'])])
        return
    ASSETS.mkdir(exist_ok=True,parents=True)
    from continuity import validate_muse, repair
    muse=settings.get('use')=='muse'
    # A local review draft has no Meta soundtrack yet.
    native=muse and settings.get('audio')=='muse'
    if muse:
        move=folder/'muse-0.mp4'
        validate_muse(move,frames,settings.get('vertical',False))
        if native:
            ff('-i',move,'-map','0:a:0','-af','aresample=48000,apad','-t',frames/FPS,
               '-ac',2,'-c:a','pcm_s16le','-f','wav',ASSETS/(folder.name+'.audio'))
    else:
        report(stage='OP／MV • H3でカットを生成')
        move=render(*driven(shot,guide,frames,0))
    move=repair(move,folder/'continuous.mp4',report)
    upscale=muse and settings.get('upscale')=='anime'
    if upscale:
        from worker import enhanced
        move=enhanced(move,'Muse 720p')
    asset=ASSETS/(folder.name+'.video')
    video='fps=24'+((',scale=1080:1920' if settings.get('vertical') else ',scale=1920:1080') if upscale else '')
    # Keep guide audio in previews while the timeline uses the original master.
    sound=(ASSETS/(folder.name+'.audio')) if native else guide
    inputs=['-i',sound,'-map','0:v:0','-map','1:a:0','-c:a','aac','-b:a','256k'] if sound else ['-map','0:v:0','-an']
    ff('-i',move,*inputs,'-vf',video,'-t',frames/FPS,'-c:v','libx264',
       '-threads',3,'-preset','fast','-crf','16','-f','mp4',asset)
    if abs(duration(asset)*FPS-frames)>.1:raise ValueError('生成クリップのフレーム数が不足しています')
    if native:sync={'song':folder.name,'start':0,'delivery':'muse'}
    if sync:
        (ASSETS/(folder.name+'.singing.json')).write_text(json.dumps({**sync,'frames':frames}),encoding='utf8')
    try:
        events = scan_movie(asset, [0, frames], frames)
    except (OSError, ValueError, subprocess.SubprocessError):
        events = None
    report(stage='OP／MV • 生成したクリップを素材に追加', phase='',
           mvClip={'id':folder.name,'seconds':frames/FPS,'events':events,'singing':sync,'vertical':bool(settings.get('vertical')),
                   'provider':'Muse' if muse else 'H3','nativeAudio':native,'upscaled':upscale})


def mix_voice(settings, target):
    """Keep the two originals, including the guide's silent lead-in."""
    import wave
    rate, hop = 48000, 480

    def read_track(key):
        source = ASSETS / (settings[key] + '.audio')
        data = subprocess.run(
            ['ffmpeg', '-v', 'error', '-nostdin', '-protocol_whitelist', 'file,pipe', '-format_whitelist', 'wav,mp3,flac,ogg,aac,mov,mp4,m4a,3gp,3g2,mj2,matroska,webm',
             '-i', str(source), '-t', '181', '-vn', '-ac', '2', '-ar', str(rate),
             '-f', 'f32le', 'pipe:1'], capture_output=True, check=True).stdout
        track = np.frombuffer(data, dtype='<f4').reshape(-1, 2)
        if len(track) > rate*180:
            raise ValueError('音声ミックスには180秒以内の曲と声を使ってください')
        if not len(track) or not np.isfinite(track).all() or np.max(np.abs(track)) < .0001:
            raise ValueError('無音の素材があります。曲と声を確認してください')
        return track

    music, voice = read_track('song'), read_track('guide')
    n = len(music)
    if len(voice) > n:
        raise ValueError('声が曲より長いため、語尾を残せる長さの曲を使ってください')
    # Measure both channels separately so that anti-phase stereo cannot cancel.
    padded = np.pad(voice, ((0, -n % hop + n - len(voice)), (0, 0)))
    rms = np.sqrt(np.mean(np.square(padded.reshape(-1, hop, 2)), axis=(1, 2)))
    active = np.clip((rms / rms.max() - .012) / .043, 0, 1)
    # Start 40 ms early, hold through syllables and let the music return gently.
    held = np.max(np.lib.stride_tricks.sliding_window_view(
        np.pad(active, (9, 4)), 14), axis=1)
    for i in range(1, len(held)):
        held[i] = max(held[i], held[i-1] - 1/18)
    control = np.convolve(np.pad(held, (2, 2), mode='edge'), np.ones(5)/5, mode='valid')
    gain = 10 ** (-settings['duckDb'] * control / 20)
    mixed = np.empty_like(music)
    points = np.arange(len(gain))*hop
    for begin in range(0, n, rate):
        end = min(n, begin+rate)
        level = np.interp(np.arange(begin, end), points, gain)
        mixed[begin:end] = music[begin:end]*level[:, None] + padded[begin:end]
    peak = float(np.max(np.abs(mixed)))
    if peak < .0001:
        raise ValueError('合成結果が無音です。入力トラックを確認してください')
    mixed *= min(1, .95/peak)
    with wave.open(str(ASSETS/(target+'.audio')), 'wb') as wav:
        wav.setparams((2, 2, rate, 0, 'NONE', ''))
        wav.writeframes(np.rint(mixed*32767).astype('<i2').tobytes())
    return dict(id=target, seconds=n/rate, guide=settings['guide'], duckDb=settings['duckDb'])


def check_score_tail(path):
    # Inspect the registered track. This cannot certify whether every lyric was sung.
    import numpy as np
    buf=subprocess.check_output(['ffmpeg','-nostdin','-v','error','-sseof','-0.12','-i',str(path),'-f','f32le','-'])
    samples=np.frombuffer(buf,dtype='<f4')
    return bool(samples.size and np.sqrt(np.mean(samples**2))>0.01)

def make_score(settings, folder):
    hq=settings.get('musicEngine')=='yue2'
    if hq:from yue import score
    else:from flash import score
    report(stage='ACE Music • 新曲を生成')
    source=score(CACHE,settings['brief'],dict(musicLength=settings['seconds'],bpm=settings['bpm'],
                 musicSeed=int(folder.name[:8],16)&0x7fffffff,vocal=settings['kind']=='vocal',
                 lyrics=settings.get('lyrics',''),useActualTrackLength=True),None,report)
    ASSETS.mkdir(exist_ok=True,parents=True)
    asset=ASSETS/(folder.name+'.audio')
    ff('-i',source,'-map','0:a:0','-ar','48000','-ac','2','-c:a','pcm_s24le' if hq else 'pcm_s16le','-f','wav',asset)
    (ASSETS / (folder.name+'.score.json')).write_text(json.dumps({k:settings.get(k) for k in ('kind','bpm','brief','lyrics','musicEngine')},ensure_ascii=False), encoding='utf8')
    report(stage='ACE Music • 新曲を基準の曲に追加',
           mvScore={'checkEnding':check_score_tail(asset) if hq else False,'musicEngine':settings.get('musicEngine','flash'),'id': folder.name, 'seconds': duration(asset), 'kind': settings['kind']})


if __name__ == '__main__':
    try:
        mode, job_id = sys.argv[1:]
        folder = ROOT/'data'/job_id
        if mode=='render':export_timeline(json.load(sys.stdin),folder)
        elif mode=='review':report(**review_timeline(json.load(sys.stdin),folder))
        elif mode=='clip':make_clip(json.load(sys.stdin),folder)
        elif mode=='references':make_clip(json.load(sys.stdin),folder,True)
        elif mode=='mix':report(**mix_voice(json.load(sys.stdin),job_id))
        elif mode=='score':make_score(json.load(sys.stdin),folder)
        else:raise ValueError('OP／MVの操作を確認してください。')
    except Exception as error:
        report(error=str(error)[:330])
        sys.exit(1)
