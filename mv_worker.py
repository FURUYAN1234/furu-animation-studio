"""Song-led Studio timeline export and single-shot H3 footage."""

import hashlib
import json
import shutil
import subprocess
import sys
import numpy as np

from PIL import Image, ImageOps

from dialogue import driven
from frame_audit import scan_movie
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
    track = 'unknown'
    try:
        from appearance import audio
        intended = audio(ASSETS / (project['song']+'.audio'))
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
                grid = Image.new('RGB', (960, 540))
                for j, frame in enumerate(samples):
                    capture.set(cv2.CAP_PROP_POS_FRAMES, frame)
                    ok, picture = capture.read()
                    if not ok:
                        break
                    sample = cv2.resize(picture, (480, 270), interpolation=cv2.INTER_AREA)
                    grid.paste(Image.fromarray(sample[:, :, ::-1]), ((j % 2)*480, (j // 2)*270))
                else:
                    grid.save(folder / f'compare-{row["cut"]}.jpg', quality=90)
                    row['times'] = [round(frame/FPS, 3) for frame in samples]
        finally:
            capture.release()
    return {'mv': True, 'rows': rows, 'events': events, 'frames': frame_status, 'track': track,
            'captionCount': len(project['lyrics']), 'captionMode': project.get('captionStatus', 'unknown')}


def prepare_picture(source, start, span, frames, out, caption=None):
    target=frames/FPS
    fit=('scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,'
         'crop=1920:1080,setsar=1')
    filters=(f'setpts={(target/span):.10f}*(PTS-STARTPTS),fps=24,{fit},'
             'tpad=stop_mode=clone:stop_duration=1')
    if caption:
        filters+=','+caption
    ff('-ss',start,'-t',span,'-i',source,'-map','0:v:0','-an','-vf',filters,
       '-frames:v',frames,'-c:v','libx264','-threads',3,'-preset','fast','-crf',
       '17','-pix_fmt','yuv420p',out)


def write_mv_title(stream, name, start, end):
    # Separate from the lower lyric line and per-cut captions. ASS coordinates are 1280 x 720.
    text = name.replace('\\', '').replace('{', '').replace('}', '')
    rows = [text] if len(text) <= 24 else [text[:(len(text)+1)//2], text[(len(text)+1)//2:]]
    size = min(94, 1100 // max(map(len, rows)))
    fade = min(240, (end-start-1)*1000//(FPS*4))
    style = rf'{{\an5\pos(640,210)\fs{size}\b1\bord4\shad2\3c&H25243B&\fad({fade},{fade})}}'
    lines = r'\N'.join(rows)
    # Floor to centiseconds so a boundary is active on exactly the requested frame.
    def at(frame):
        return timestamp((frame*100//FPS)/100)
    stream.write(f'Dialogue: 2,{at(start)},{at(end)},Dialogue,,0,0,0,,{style}{lines}\n')


def export_timeline(project, folder):
    song = ASSETS / (project['song'] + '.audio')
    song_length = duration(song)
    length = project['durationFrames'] / FPS
    if abs(song_length - length) > 1 / FPS + .005:
        raise ValueError('曲と映像の全体尺が一致しません。最後のカットを調整してください。')
    parts = []
    for index, cut in enumerate(project['cuts']):
        report(stage=f'OP／MV • カット {index+1} / {len(project["cuts"])}')
        source = ASSETS / (cut['asset'] + '.video')
        if cut['to'] > duration(source) + .05:
            raise ValueError(f'カット {index+1} の素材終了時刻が元の動画を越えています。')
        part = folder / f'mv-{index:03}.mp4'
        frames=cut['frames']
        target=frames/FPS
        title=title_card(folder/f'title-{index:03}.ass',cut['title'],target,ROOT) if cut.get('title') else None
        layers=cut.get('layers',[])
        graphic=cut.get('graphic')
        composed=folder/f'composite-{index:03}.mp4' if graphic else part
        main=folder/f'base-{index:03}.mp4' if layers else composed
        prepare_picture(source,cut['from'],cut['to']-cut['from'],frames,main,None if layers or graphic else title)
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
               '[1:v]scale=1920:1080,format=yuva420p[art];[0:v][art]overlay=eof_action=pass'+ass,
               '-an','-frames:v',frames,'-c:v','libx264','-threads',3,'-preset','fast','-crf','17','-pix_fmt','yuv420p',part)
        parts.append("file '{}'".format(part.name))
    concat = folder / 'mv-parts.txt'
    concat.write_text('\n'.join(parts)+'\n', encoding='utf8')
    extra = ['-c:v', 'copy']
    if project['lyrics'] or project.get('titleCues'):
        ass = folder / 'lyrics.ass'
        subtitle(ass, '', 0, 0)
        with ass.open('a', encoding='utf8') as stream:
            for cue in project.get('titleCues', []):
                write_mv_title(stream, project['title'], cue['start'], cue['end'])
            for cue in project['lyrics']:
                text = cue['text'].replace('\\', '').replace('{', '').replace('}', '').replace('\n', r'\N')
                stream.write(f'Dialogue: 0,{timestamp(cue["from"])},{timestamp(cue["to"])},Dialogue,,0,0,0,,{text}\n')
        extra = ['-vf', f'ass={ass.relative_to(ROOT)}', '-c:v', 'libx264',
                 '-threads', 4, '-preset', 'fast', '-crf', '17']
    report(stage='OP／MV • 曲を合わせてMP4を書き出し')
    result = folder / 'anime.mp4'
    ff('-f', 'concat', '-safe', '1', '-i', concat, '-i', song, '-map', '0:v:0', '-map', '1:a:0',
       *extra, '-t', length, '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
       '-movflags', '+faststart', '-metadata', 'title='+project['title'], result)
    actual_frames = cmd('ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=nb_frames',
                        '-of','csv=p=0',result).strip()
    if int(actual_frames) != project['durationFrames'] or abs(duration(result)-length) > 1/FPS:
        raise ValueError('曲に対する映像の長さを確認できません。')
    thumbnail = folder / 'thumbnail.png'
    ff('-i', result, '-frames:v', 1, '-threads', 2, thumbnail)
    destination = OUTPUT/'FURU_Animation'/folder.name
    destination.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(result,destination/result.name)
    shutil.copyfile(thumbnail,destination/thumbnail.name)
    report(stage='OP／MV • 書き出し完了', file=str(destination/result.name), seconds=round(length,3))


def make_clip(settings, folder):
    picture = folder / 'keyframe.png'
    with Image.open(folder/'page') as src:
        ImageOps.fit(src.convert('RGB'),(1024,576),Image.Resampling.LANCZOS).save(picture)
    CACHE.joinpath('art').mkdir(parents=True, exist_ok=True)
    key = hashlib.sha256(picture.read_bytes()).hexdigest()
    shutil.copyfile(picture, CACHE/'art'/(key+'.png'))
    shot = {'keyframe':key,'action':settings['motion'],'line':'','subject':'the same subject and background as the provided keyframe',
            'seed':int(folder.name[:8],16),'detail':False}
    frames = round(settings['seconds']*FPS)
    report(stage='OP／MV • H3でカットを生成')
    move = render(*driven(shot,None,frames,0))
    ASSETS.mkdir(exist_ok=True,parents=True)
    asset=ASSETS/(folder.name+'.video')
    ff('-i',move,'-map','0:v:0','-an','-vf','fps=24','-frames:v',frames,'-c:v','libx264',
       '-threads',3,'-preset','fast','-crf','16','-f','mp4',asset)
    try:
        events = scan_movie(asset, [0, frames], frames)
    except (OSError, ValueError, subprocess.SubprocessError):
        events = None
    report(stage='OP／MV • 生成したクリップを素材に追加',
           mvClip={'id': folder.name, 'seconds': duration(asset), 'events': events})


def make_score(settings, folder):
    from flash import score
    report(stage='ACE Music • 新曲を生成')
    source=score(CACHE,settings['brief'],dict(musicLength=settings['seconds'],bpm=settings['bpm'],
                 musicSeed=int(folder.name[:8],16)&0x7fffffff,vocal=settings['kind']=='vocal',
                 lyrics=settings.get('lyrics',''),useActualTrackLength=True),None,report)
    ASSETS.mkdir(exist_ok=True,parents=True)
    asset=ASSETS/(folder.name+'.audio')
    ff('-i',source,'-map','0:a:0','-ar','48000','-ac','2','-f','wav',asset)
    (ASSETS / (folder.name+'.score.json')).write_text(json.dumps({'kind': settings['kind']}), encoding='utf8')
    report(stage='ACE Music • 新曲を基準の曲に追加',
           mvScore={'id': folder.name, 'seconds': duration(asset), 'kind': settings['kind']})


if __name__ == '__main__':
    try:
        mode, job_id = sys.argv[1:]
        folder = ROOT/'data'/job_id
        if mode=='render':export_timeline(json.load(sys.stdin),folder)
        elif mode=='review':report(**review_timeline(json.load(sys.stdin),folder))
        elif mode=='clip':make_clip(json.load(sys.stdin),folder)
        elif mode=='score':make_score(json.load(sys.stdin),folder)
        else:raise ValueError('OP／MVの操作を確認してください。')
    except Exception as error:
        report(error=str(error)[:330])
        sys.exit(1)
