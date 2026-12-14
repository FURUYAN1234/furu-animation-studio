"""Song-led Studio timeline export and single-shot H3 footage."""

import hashlib
import json
import shutil
import sys

from PIL import Image, ImageOps

from dialogue import driven
from mv_visual import compose, title_card
from shots import CACHE, OUTPUT, ROOT, render, report
from worker import cmd, duration, ff, subtitle, timestamp

FPS = 24
ASSETS = ROOT / 'data' / 'mv-assets'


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
        main=folder/f'base-{index:03}.mp4' if layers else part
        prepare_picture(source,cut['from'],cut['to']-cut['from'],frames,main,None if layers else title)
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
            compose(main,extra,part,frames,title)
        parts.append("file '{}'".format(part.name))
    concat = folder / 'mv-parts.txt'
    concat.write_text('\n'.join(parts)+'\n', encoding='utf8')
    extra = ['-c:v', 'copy']
    if project['lyrics']:
        ass = folder / 'lyrics.ass'
        subtitle(ass, '', 0, 0)
        with ass.open('a', encoding='utf8') as stream:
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
    report(stage='OP／MV 書き出し完了',file=str(destination/result.name),seconds=round(length,3))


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
    report(stage='OP／MV • 生成したクリップを素材に追加',mvClip={'id':folder.name,'seconds':duration(asset)})


if __name__ == '__main__':
    try:
        mode, job_id = sys.argv[1:]
        folder = ROOT/'data'/job_id
        if mode=='render':export_timeline(json.load(sys.stdin),folder)
        elif mode=='clip':make_clip(json.load(sys.stdin),folder)
        else:raise ValueError('OP／MVの操作を確認してください。')
    except Exception as error:
        report(error=str(error)[:330])
        sys.exit(1)
