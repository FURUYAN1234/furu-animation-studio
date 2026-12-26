import hashlib, math, tempfile, textwrap, uuid
from shots import *
from dialogue import timing,driven

def imported_track(key):
    import wave
    if not isinstance(key,str) or str(uuid.UUID(key))!=key: raise ValueError('WAVのIDが不正です')
    track=ROOT/'data'/'mv-assets'/(key+'.audio')
    with wave.open(str(track),'rb') as audio:
        if not audio.getnframes() or audio.getnchannels() not in (1,2): raise ValueError('モノラルまたはステレオのPCM WAVを選んでください')
    return track

def cmd(*args):
    return subprocess.check_output(list(map(str,args)),stdin=subprocess.DEVNULL,text=True)
def duration(f):
    return float(cmd('ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f))
def ff(*args):
    cmd('ffmpeg','-nostdin','-loglevel','error','-y',*args)
def timestamp(t):
    c=round(t*100)
    return f'{c//360000}:{c//6000%60:02}:{c//100%60:02}.{c%100:02}'
from finish import color,options,mix
def subtitle(path,line,start,end,o=None,*,vertical=False,raised=False):
    o=o or options({})
    size=o['captionSize']
    width,height=(720,1280) if vertical else (1280,720)
    left,right=(46,130) if vertical else (38,38)
    margin=max(o['captionMargin'],228) if vertical and o['captionPosition']!='top' else o['captionMargin']
    border=4 if vertical and raised else o['captionBorder']
    shadow=3 if raised else 2
    shade='&H10151A32' if raised else '&H70000000'
    align=8 if o['captionPosition']=='top' else 2
    words=textwrap.wrap(re.sub(r'[\\{}]+','',line),min(o['captionChars'],int((width-left-right-44)/size)))
    with path.open('w',encoding='utf8') as f:
        f.write(f"""[Script Info]
ScriptType: v4.00+
PlayResX: {width}
PlayResY: {height}
WrapStyle: 2
[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Dialogue,Noto Sans CJK JP,{size},&H00{color(o['captionColor'])},&H00FFFFFF,&H001F1422,{shade},-1,0,0,0,100,100,0,0,1,{border},{shadow},{align},{left},{right},{margin},1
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
    o=options(p)
    right=o['creditSide']=='right' and not p.get('blender')
    left=o['markSide']=='left'
    credit=min(o['creditTime'],total)
    title=p.get('showTitle',True) and str(p.get('title') or '').strip()
    if title and not p.get('blender'):
        label(title,0,credit,9 if right else 7,1242 if right else 38,23,o['titleSize'],color(o['titleColor']))
    if p.get('showAuthor') is True:
        label(p.get('author',''),0,credit,9 if right else 7,1238 if right else 42, (222 if p.get('blender') else 30+o['titleSize']) if title else 28,o['authorSize'],color(o['authorColor']))
    card=(p.get('shots') or [{}])[-1].get('endCard')
    if card:label(card,max(0,total-1.05),total,5,640,360,62,'FFFFFF')
    if p.get('showWatermark') is True:
        label(p.get('watermark',''),max(0,total-o['markTime']),total,1 if left else 3,37 if left else 1243,692,o['markSize'],color(o['markColor']))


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

def movie(p,d,references=False):
    shots=p['shots']
    # Restore saved display options separately from the generated media keys.
    project=d/'project.json'
    if project.exists():
        saved=json.loads(project.read_text())
        for key in ('title','author','showTitle','showAuthor','showWatermark','watermark','showFooter','footer1','footer2','thumbnailCut','finish'):
            if key in saved:p[key]=saved[key]
    (d/'render-input.json').write_text(json.dumps(p,ensure_ascii=False))
    o=options(p)
    hd=p.get('quality')=='anime1080'
    W,H=(1920,1080) if hd else (1280,720)
    if hd and (not p.get("sceneCuts") or any(not cut and not s.get("pvCard") for s,cut in zip(shots,p["sceneCuts"]))):
        from upscale import weights
        weights()
    music='' if references else p.get('music','').strip()
    muse=p.get('videoProvider')=='muse'
    refs=[None]*len(shots)
    external=music and p.get('soundtrack')
    effects=imported_track(p['effectsTrack']) if not references and p.get('effectsTrack') and p.get('seEnabled',True) else None
    if external:
        bgm=imported_track(external)
    elif music and p.get('musicEngine')=='yue2':
        import yue
        bgm=yue.score(CACHE.resolve(),music,o,shots[0].get('musicKey'),report)
    elif music and p.get('musicEngine')=='flash':
        import flash
        bgm=flash.score(CACHE.resolve(),music,o,shots[0].get('musicKey'),report)
    elif music:
        report(stage='ACE-Step • BGM')
        values=(o['musicLength'],o['musicSeed'],o['bpm'])
        default=values==(32,13579,118)
        k=digest('music-v1',music) if default else digest('music-v2',music,*values)
        if default and music==DEFAULT_MUSIC and (CACHE/'score-test.job').exists(): k='score-test'
        scale=shots[0].get('musicKey')
        if scale:
            if not re.fullmatch(r'[A-G](?:#|b)? (?:minor|major)',scale):raise ValueError('調を確認してください')
            k=digest('music-v3',music,*values,scale)
        g=score(music,k,*values)
        if scale:g['2']['inputs']['keyscale']=scale
        bgm=render(k,g)
    parts=[];warnings=[];sources=[]
    preview=any(s.get('pvCard') or s.get('pvOverlay') for s in shots)
    for i,s in enumerate(shots):
        report(stage=('Muse' if muse else 'H3')+f' • カット {i+1} / {len(shots)}',job='')
        wav=CACHE/(s['audio']+'.wav') if s.get('audio') else None
        if wav and o['voiceRate']!=100:
            new_id=digest('tempo',s['audio'],o['voiceRate'])
            changed=CACHE/(new_id+'.wav')
            if not changed.is_file():
                tmp=d/(new_id+'.wav')
                ff('-i',wav,'-af','atempo='+str(o['voiceRate']/100),tmp)
                tmp.replace(changed)
            wav=changed
            s={**s,'audio':new_id}
        voice=duration(wav) if wav else 0
        frames,offset=timing(s,voice)
        t=frames/24
        if s.get('pvCard'):
            sources.append((s,wav,voice,t,None,offset))
            continue
        accepted=(p.get('sceneCuts') or [None]*len(shots))[i]
        if accepted:
            if accepted["frames"] != frames:
                raise ValueError(f"カット{i+1}の3D映像と台詞確定後の尺が違います（{accepted['frames']} / {frames}フレーム）")
            restored=[]
            for key in ("runId","cutId"):
                value=accepted[key]
                if str(uuid.UUID(value))!=value:
                    raise ValueError("承認された3Dカットの識別子を確認してください")
                restored.append(value)
            base=ROOT/"data"/"scene-runs"
            moviefile=base.joinpath(*restored,"cut.mp4")
            if not moviefile.resolve().is_relative_to(base.resolve()):
                raise ValueError("3Dカットが描画領域の外にあります")
            with moviefile.open("rb") as file:
                scene_digest=hashlib.sha256()
                for block in iter(lambda:file.read(1024*1024),b""):
                    scene_digest.update(block)
            if scene_digest.hexdigest()!=accepted["sha256"]:
                raise ValueError("承認後に3Dカットの内容が変わっています")
            sources.append((s,wav,voice,t,moviefile,offset))
            continue
        if muse:
            if frames>720:raise ValueError(f'カット{i+1}の台詞が30秒を超えます。分けてください')
            if references:
                if s.get('keyframe'):
                    if not re.fullmatch('[0-9a-f]{64}',s['keyframe']):raise ValueError('原画IDを確認してください')
                    pic=(CACHE/'art'/(s['keyframe']+'.png')).read_bytes()
                else:pic=still(d/'page',s)
                (d/f'ref-{i}.png').write_bytes(pic)
                guide=bool(wav and s.get('speechMode','drive')=='drive')
                if guide:
                    ff('-i',wav,'-af',f'aresample=48000,adelay={round(offset*1000)}:all=1,apad','-t',t,
                       '-ac',1,'-c:a','pcm_s16le',d/f'ref-{i}.wav')
                refs[i]=dict(frames=frames,guide=guide,speaker=s['subject'],line=s['line'] if guide else '',
                             motion=(s.get('motionAction') or s['action'])+(' Keep mouths closed.' if not guide else ''))
            else:
                moviefile=d/f'muse-{i}.mp4'
                from continuity import validate_muse
                validate_muse(moviefile,frames,False)
                sources.append((s,wav,voice,t,moviefile,offset))
            continue
        sync=bool(wav and s.get('keyframe') and s.get('speechMode','drive')=='drive')
        action=not sync and s.get('animation')=='action' and s.get('keyframe')
        args=driven(s,wav,frames,offset) if sync else driven(s,None,frames,0) if action else prepare(d/'page',s,max(5,math.ceil(t)))
        moviefile=render(*args)
        reports=sorted((OUTPUT/'h3_long_video/FURU_Animation').glob(args[0]+'*/manifest.json'),key=lambda f:f.stat().st_mtime)
        try:verdict=json.loads(reports[-1].read_text()).get('status','unknown')
        except (OSError,IndexError,ValueError):verdict='unknown'
        if action:
            warnings.append(str(i+1)+'（動作・目視確認）')
            report(audit='人物と物の動きを再生して確認してください。')
        elif sync:
            warnings.append(str(i+1)+'（音声駆動・目視確認）')
            report(audit='音声駆動は口の動きと顔を再生して確認してください。')
        elif (CACHE/(args[0]+'.review.json')).is_file():
            warnings.append(str(i+1)+'（候補を選択）')
            report(audit='要確認 • H3 自動検査で合格を確認できないカット '+', '.join(warnings))
        elif verdict not in ('complete','completed','success'):
            warnings.append(str(i+1))
            report(audit='要確認 • H3 自動検査で合格を確認できないカット '+', '.join(warnings))
        sources.append((s,wav,voice,t,moviefile,offset))
    if references:
        report(refs=refs)
        return
    if preview:
        footage=[source[4] for source in sources if source[4] is not None]
        if not footage:raise ValueError('予告編に背景として使う動きのある映像が必要です')
        sources=[(s,wav,voice,t,moviefile or footage[min(1,len(footage)-1) if s.get('pvCard')=='bridge' else 0],offset)
                 for s,wav,voice,t,moviefile,offset in sources]
    total=sum(x[3] for x in sources)
    starts=[round(sum(x[3] for x in sources[:i]),5) for i in range(len(sources))]
    (d/'timeline.json').write_text(json.dumps([dict(shot=i+1,start=starts[i],seconds=t,voiceStart=offset,voiceLength=voice,source=moviefile.name) for i,(s,wav,voice,t,moviefile,offset) in enumerate(sources)],indent=2))
    for i,(s,wav,voice,t,moviefile,offset) in enumerate(sources):
        adopted=moviefile.is_relative_to(ROOT/"data"/"scene-runs")
        if not adopted and not s.get('pvCard') and p.get('stabilize',True):
            from continuity import repair
            moviefile=repair(moviefile,d/f'continuous-{i}.mp4',report)
        if hd and not adopted:moviefile=enhanced(moviefile,f'{i+1}/{len(shots)}')
        if p.get('stabilize',hd) and not adopted:moviefile=stabilized(moviefile,f'{i+1}/{len(shots)}')
        report(stage=f'合成 • {i+1}/{len(shots)}',job='')
        part=d/f'cut{i}.mp4'
        filt=f'setpts={max(1,t/duration(moviefile))}*PTS,fps=24,scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H},setsar=1'
        if s.get('pvCard')=='end' or s.get('pvOverlay',{}).get('role')=='end':
            filt+=',eq=brightness=-0.11:saturation=0.79,vignette=PI/4'
        ass=d/f'line{i}.ass'
        line=s['line'] if p.get('subtitles',True) else ''
        subtitle(ass,line,max(0,offset-o['captionLead']),min(t,voice+offset+o['captionTail']) if voice else t-.12,o,raised=p.get('captionRaised') is True)
        marks(ass,{**p,'showTitle':False,'showAuthor':False} if preview else p,starts[i],t,total)
        from credits import message,cover,preview_card
        if s.get('pvCard') or s.get('pvOverlay'):preview_card(ass,s,p,t,timestamp)
        else:message(ass,s,t,starts[i],timestamp)
        if i==min(len(shots),max(1,p.get('thumbnailCut',1)))-1:
            cover(d,p,moviefile,ff,subtitle,ROOT,W,H)
        if i==len(sources)-1 and s.get('endCard'):
            filt+=f',fade=t=out:st={max(0,t-1.22)}:d=0.45'
        volume,delay=o['voiceGain']/100,round(offset*1000)
        if s.get('events') or s.get('ambience') or s.get('fx') or s.get('voiceSpace','dry')!='dry':
            from sound import soundtrack
            mixfile=d/f'audio{i}.wav'
            fxshot={**s,'events':[],'ambience':'','fx':[]} if effects else s
            soundtrack({**fxshot,'seEnabled':p.get('seEnabled',True)},wav,t,offset,volume,mixfile)
            wav,volume,delay=mixfile,1,0
        filt+=',ass='+str(ass.relative_to(ROOT))
        aux=['-i',wav] if wav else ['-f','lavfi','-i','anullsrc=r=48000:cl=stereo']
        extra=[];layers=[];stream='scene';next_input=2
        if s.get('overlay') and s.get('keyframe'):
            extra+=['-i',CACHE/'art'/(s['keyframe']+'.overlay.png')]
            layers+=[f'[2:v]scale={W}:{H}[fg]','[scene][fg]overlay=0:0[occluded]'];stream='occluded'
            next_input+=1
        if preview:
            import base64
            graphics=[]
            if s.get('pvLogoImage') and p.get('showTitle',True):
                graphics.append(('logo',s['pvLogoImage'],f'scale={round(W*.86)}:-2','x=(W-w)/2:y=(H-h)/2+H*.09',.36))
            if s.get('pvLetteringImage'):
                graphics.append(('lettering',s['pvLetteringImage'],f'scale={W}:{H}','0:0',.17))
            for name,art,size,position,delay in graphics:
                if not isinstance(art,str) or len(art)>2_800_000 or not re.fullmatch(r'data:image/png;base64,[A-Za-z0-9+/=]+',art):
                    raise ValueError('予告編の文字素材は2 MB以内の透過PNGを指定してください')
                file=d/f'pv-{name}-{i}.png'
                file.write_bytes(base64.b64decode(art.split(',',1)[1],validate=True))
                extra+=['-loop',1,'-framerate',24,'-i',file]
                layers+=[f"[{next_input}:v]{size},format=rgba,fade=t=in:st={delay}:d=0.19:alpha=1[{name}art]",
                         f"[{stream}][{name}art]overlay={position}[{name}over]"]
                stream=name+'over'
                next_input+=1
        if i==0 and not preview and p.get('blender') and p.get('showTitle',True):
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
        ff('-i',moviefile,*aux,*video,'-af',f"aresample=48000,volume={volume},adelay={delay}:all=1,apad",'-ac',2,'-t',t,'-c:v','libx264','-threads',4,'-preset',o['preset'],'-crf',o['crf'],'-pix_fmt','yuv420p','-c:a','pcm_s16le','-f','matroska',part.with_suffix('.mkv'))
        parts.append(f"file 'cut{i}.mkv'\n")
    report(stage='音声ミックス・MP4書き出し',job='')
    (d/'parts').write_text(''.join(parts))
    ff('-f','concat','-safe','1','-i',d/'parts','-c','copy',d/'joined.mkv')
    length=duration(d/'joined.mkv')
    base=d/'joined.mkv'
    if effects:
        base=d/'effects.mkv'
        ff('-i',d/'joined.mkv','-f','wav','-i',effects,'-filter_complex','[0:a][1:a]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[m]','-map','0:v','-map','[m]','-c:v','copy','-c:a','pcm_s16le',base)
    extra=[*(['-f','wav'] if external else ['-stream_loop','-1']),'-i',bgm,'-filter_complex',mix(o,length,[(at,s.get('musicLevel',100)) for at,s in zip(starts,shots)]),'-map','0:v','-map','[m]'] if music else ['-map','0:v','-map','0:a']
    dest=OUTPUT/'FURU_Animation'/d.name/'anime.mp4'
    dest.parent.mkdir(parents=True,exist_ok=True)
    ff('-i',base,*extra,'-c:v','copy','-c:a','aac','-b:a',o['audioKbps']+'k','-movflags','+faststart',dest)
    if abs(duration(dest)-length)>.25:raise ValueError('書き出しの長さを確認できません')
    if cmd('ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',dest).strip()!=f'{W},{H}':raise ValueError('出力解像度を確認してください')
    shutil.copyfile(d/'thumbnail.png',dest.with_name('thumbnail.png'))
    shutil.copyfile(dest,d/'anime.mp4')
    for f in d.glob('*.mkv'): f.unlink()
    report(stage='書き出し完了'+(' • 要確認 '+','.join(warnings) if warnings else ''),file=str(dest),seconds=round(length,2))
if __name__=='__main__':
    try:
        p=json.load(sys.stdin)
        movie(p,ROOT/'data'/sys.argv[1],sys.argv[2:]==['references'])
    except Exception as e:
        report(error=str(e)[:340]);sys.exit(1)
