import math, tempfile, textwrap, uuid
from shots import *
from dialogue import timing,driven

def cmd(*args):
    return subprocess.check_output(list(map(str,args)),stdin=subprocess.DEVNULL,text=True)
def duration(f):
    return float(cmd('ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f))
def ff(*args):
    cmd('ffmpeg','-nostdin','-loglevel','error','-y',*args)
def timestamp(t):
    c=round(t*100)
    return f'{c//360000}:{c//6000%60:02}:{c//100%60:02}.{c%100:02}'
def subtitle(path,line,start,end):
    words=textwrap.wrap(re.sub(r'[\\{}]+','',line),24)
    with path.open('w') as f:
        f.write("""[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720
WrapStyle: 2
[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Dialogue,Noto Sans CJK JP,43,&H00FFFFFF,&H00FFFFFF,&H001F1422,&H70000000,-1,0,0,0,100,100,0,0,1,3,2,2,38,38,36,1
[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
""")
        for i in range(0,len(words),2):
            a=start+(end-start)*i/len(words);b=min(end,start+(end-start)*(i+2)/len(words))
            f.write(f'Dialogue: 0,{timestamp(a)},{timestamp(b)},Dialogue,,0,0,0,,'+r'\N'.join(words[i:i+2])+'\n')

def marks(path,p,at,t,total):
    def label(text,begin,end,anchor,x,y,size,color):
        text=' '.join(re.sub(r'[\\{}]+','',str(text)).split())[:72]
        a=max(0,begin-at);b=min(t,end-at)
        if not text or b<=a:return
        font=min(size,int(900/max(1,len(text))))
        style=rf'{{\an{anchor}\pos({x},{y})\fs{font}\bord2.5\shad1.3\1c&H{color}&\3c&H241B17&\fad(0,{min(230,int((b-a)*500)) if end<=at+t+.001 else 0})}}'
        with path.open('a') as f:
            f.write(f'Dialogue: 1,{timestamp(a)},{timestamp(b)},Dialogue,,0,0,0,,{style}{text}\n')
    title=p.get('showTitle',True) and str(p.get('title') or '').strip()
    if title and not p.get('blender'):
        label(title,0,min(3.7,total),7,38,23,60,'E7FBFF')
    if p.get('showAuthor',True):
        label(p.get('author',''),0,min(3.7,total),7,42, (222 if p.get('blender') else 90) if title else 28,36,'83DEFF')
    if p.get('showWatermark',True):
        label(p.get('watermark','FURU Animation Studio'),max(0,total-2.15),total,3,1243,692,25,'FFFFFF')


def enhanced(src,label):
    import os
    target=CACHE/('v2-'+digest(str(src),src.stat().st_size,src.stat().st_mtime_ns)+'.mp4')
    from shots import fcntl
    with target.with_suffix('.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        if not target.exists():
            from installer import HOME
            py=HOME/'.venv/bin/python'
            args=[py if py.is_file() else sys.executable,'-u',ROOT/'upscale.py',src,target,label]
            report(stage='AnimeSharpV2 • '+label+' 準備中',job='')
            if subprocess.call(list(map(str,args)),stdin=subprocess.DEVNULL)!=0:
                raise ValueError('AnimeSharpV2 の処理に失敗しました。ComfyUIのPyTorch、spandrelとGPUの空き容量を確認してください')
    return target

def fit_hd(src):
    size=cmd('ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',src).strip()
    w,h=map(int,size.split(','))
    if w*h<=1920*1080:return src
    target=CACHE/('fit-'+digest(str(src),src.stat().st_size,src.stat().st_mtime_ns)+'.mp4')
    with target.with_suffix('.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        if not target.exists():
            temp=target.with_suffix('.part.mp4')
            ff('-i',src,'-an','-vf','scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,crop=1920:1080,setsar=1','-threads',4,'-preset','veryfast','-crf','13','-pix_fmt','yuv420p',temp)
            temp.replace(target)
    return target

def stabilized(src,label):
    src=fit_hd(src)
    from temporal import stabilize
    from shots import fcntl
    target=CACHE/('stable-'+digest(str(src),src.stat().st_size,src.stat().st_mtime_ns)+'.mp4')
    with target.with_suffix('.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        if not target.exists():stabilize(src,target,label,report)
    return target

def movie(p,d):
    shots=p['shots']
    # Restore saved display options separately from the generated media keys.
    project=d/'project.json'
    if project.exists():
        saved=json.loads(project.read_text())
        for key in ('title','author','showTitle','showAuthor','showWatermark','watermark','showFooter','footer1','footer2','thumbnailCut'):
            if key in saved:p[key]=saved[key]
    (d/'render-input.json').write_text(json.dumps(p,ensure_ascii=False))
    hd=p.get('quality')=='anime1080'
    W,H=(1920,1080) if hd else (1280,720)
    if hd:
        from upscale import weights
        weights()
    music=p.get('music','').strip()
    if music:
        report(stage='ACE-Step • BGM')
        k=digest('music-v1',music)
        if music==DEFAULT_MUSIC and (CACHE/'score-test.job').exists(): k='score-test'
        bgm=render(k,score(music,k))
    parts=[];warnings=[];sources=[]
    for i,s in enumerate(shots):
        report(stage=f'H3 • カット {i+1} / {len(shots)}',job='')
        wav=CACHE/(s['audio']+'.wav') if s.get('audio') else None
        voice=duration(wav) if wav else 0
        frames,offset=timing(s,voice)
        t=frames/24
        sync=bool(wav and s.get('keyframe') and s.get('speechMode','drive')=='drive')
        args=driven(s,wav,frames,offset) if sync else prepare(d/'page',s,max(5,math.ceil(t)))
        moviefile=render(*args)
        reports=sorted((OUTPUT/'h3_long_video/FURU_Animation').glob(args[0]+'*/manifest.json'),key=lambda f:f.stat().st_mtime)
        try:verdict=json.loads(reports[-1].read_text()).get('status','unknown')
        except (OSError,IndexError,ValueError):verdict='unknown'
        if sync:
            warnings.append(str(i+1)+'（音声駆動・目視確認）')
            report(audit='音声駆動は口の動きと顔を再生して確認してください。')
        elif (CACHE/(args[0]+'.review.json')).is_file():
            warnings.append(str(i+1)+'（候補を選択）')
            report(audit='要確認 • H3 自動検査で合格を確認できないカット '+', '.join(warnings))
        elif verdict not in ('complete','completed','success'):
            warnings.append(str(i+1))
            report(audit='要確認 • H3 自動検査で合格を確認できないカット '+', '.join(warnings))
        sources.append((s,wav,voice,t,moviefile,offset))
    total=sum(x[3] for x in sources)
    starts=[round(sum(x[3] for x in sources[:i]),5) for i in range(len(sources))]
    (d/'timeline.json').write_text(json.dumps([dict(shot=i+1,start=starts[i],seconds=t,voiceStart=offset,voiceLength=voice,source=moviefile.name) for i,(s,wav,voice,t,moviefile,offset) in enumerate(sources)],indent=2))
    for i,(s,wav,voice,t,moviefile,offset) in enumerate(sources):
        if hd:moviefile=enhanced(moviefile,f'{i+1}/{len(shots)}')
        if p.get('stabilize',hd):moviefile=stabilized(moviefile,f'{i+1}/{len(shots)}')
        report(stage=f'合成 • {i+1}/{len(shots)}',job='')
        part=d/f'cut{i}.mp4'
        filt=f'setpts={max(1,t/duration(moviefile))}*PTS,fps=24,scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H},setsar=1'
        ass=d/f'line{i}.ass'
        line=s['line'] if p.get('subtitles',True) else ''
        subtitle(ass,line,max(0,offset-.07),min(t,voice+offset+.13) if voice else t-.12)
        marks(ass,p,starts[i],t,total)
        from credits import message,cover
        message(ass,s,t,starts[i],timestamp)
        if i==min(len(shots),max(1,p.get('thumbnailCut',1)))-1:
            cover(d,p,moviefile,ff,subtitle,ROOT,W,H)
        filt+=',ass='+str(ass.relative_to(ROOT))
        aux=['-i',wav] if wav else ['-f','lavfi','-i','anullsrc=r=48000:cl=stereo']
        extra=[];layers=[];stream='scene'
        if s.get('overlay') and s.get('keyframe'):
            extra+=['-i',CACHE/'art'/(s['keyframe']+'.overlay.png')]
            layers+=[f'[2:v]scale={W}:{H}[fg]','[scene][fg]overlay=0:0[occluded]'];stream='occluded'
        if i==0 and p.get('blender') and p.get('showTitle',True):
            from installer import blender
            if not blender() or not str(p.get('title','')).strip():raise ValueError('Blenderとタイトルを確認してください')
            report(stage='Blender • 立体タイトル')
            cmd(blender(),'-b','--factory-startup','--disable-autoexec','-t','3','--python-exit-code','1','-P',ROOT/'title3d.py','--',d)
            j=3 if layers else 2
            extra+=['-framerate',24,'-start_number',1,'-i',d/'title-%04d.png']
            layers+=[f"[{stream}][{j}:v]overlay=0:0:enable='lt(t,2.4)'[title]"];stream='title'
        if layers:
            chain=['[0:v]'+filt.split(',ass=')[0]+'[scene]',*layers]
            if ',ass=' in filt:
                chain.append(f'[{stream}]ass='+filt.split(',ass=')[1]+'[subbed]');stream='subbed'
            video=[*extra,'-filter_complex',';'.join(chain),'-map',f'[{stream}]','-map','1:a']
        else:video=['-map','0:v','-map','1:a','-vf',filt]
        ff('-i',moviefile,*aux,*video,'-af',f'aresample=48000,adelay={round(offset*1000)}:all=1,apad','-ac',2,'-t',t,'-c:v','libx264','-threads',4,'-preset','fast','-crf',17,'-pix_fmt','yuv420p','-c:a','pcm_s16le','-f','matroska',part.with_suffix('.mkv'))
        parts.append(f"file 'cut{i}.mkv'\n")
    report(stage='音声ミックス・MP4書き出し',job='')
    (d/'parts').write_text(''.join(parts))
    ff('-f','concat','-safe','1','-i',d/'parts','-c','copy',d/'joined.mkv')
    length=duration(d/'joined.mkv')
    extra=['-stream_loop','-1','-i',bgm,'-filter_complex',f'[1:a]volume=0.12,afade=t=out:st={max(0,length-1.4)}:d=1.4[b];[0:a][b]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[m]','-map','0:v','-map','[m]'] if music else ['-map','0:v','-map','0:a']
    dest=OUTPUT/'FURU_Animation'/d.name/'anime.mp4'
    dest.parent.mkdir(parents=True,exist_ok=True)
    ff('-i',d/'joined.mkv',*extra,'-c:v','copy','-c:a','aac','-b:a','192k','-movflags','+faststart',dest)
    if abs(duration(dest)-length)>.25:raise ValueError('書き出しの長さを確認できません')
    if cmd('ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',dest).strip()!=f'{W},{H}':raise ValueError('出力解像度を確認してください')
    shutil.copyfile(d/'thumbnail.png',dest.with_name('thumbnail.png'))
    shutil.copyfile(dest,d/'anime.mp4')
    for f in d.glob('*.mkv'): f.unlink()
    report(stage='書き出し完了'+(' • 要確認 '+','.join(warnings) if warnings else ''),file=str(dest),seconds=round(length,2))
if __name__=='__main__':
    try:
        p=json.load(sys.stdin)
        movie(p,ROOT/'data'/sys.argv[1])
    except Exception as e:
        report(error=str(e)[:340]);sys.exit(1)
