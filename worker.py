import math, tempfile, textwrap, uuid
from shots import *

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
def movie(p,d):
    shots=p['shots']
    music=p.get('music','').strip()
    if music:
        report(stage='ACE-Step • BGM')
        k=digest('music-v1',music)
        if music==DEFAULT_MUSIC and (CACHE/'score-test.job').exists(): k='score-test'
        bgm=render(k,score(music,k))
    parts=[]
    for i,s in enumerate(shots):
        report(stage=f'H3 • カット {i+1} / {len(shots)}',job='')
        wav=CACHE/(s['audio']+'.wav') if s.get('audio') else None
        voice=duration(wav) if wav else 0
        t=math.ceil(max(s['seconds'],voice+0.65)*24)/24
        if t>12:raise ValueError(f'カット{i+1} は台詞を分けてください（音声 {voice:.1f} 秒）')
        moviefile=render(*prepare(d/'page',s,max(5,math.ceil(t))))
        part=d/f'cut{i}.mp4'
        filt=f'setpts={max(1,t/duration(moviefile))}*PTS,fps=24,scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,setsar=1'
        if p.get('subtitles',True) and s['line']:
            ass=d/f'line{i}.ass'
            subtitle(ass,s['line'],.16,voice+.36 if voice else t-.12)
            filt+=',ass='+str(ass.relative_to(ROOT))
        aux=['-i',wav] if wav else ['-f','lavfi','-i','anullsrc=r=48000:cl=stereo']
        ff('-i',moviefile,*aux,'-map','0:v','-map','1:a','-vf',filt,'-af','aresample=48000,adelay=230:all=1,apad','-ac',2,'-t',t,'-c:v','libx264','-threads',4,'-preset','fast','-crf',17,'-pix_fmt','yuv420p','-c:a','pcm_s16le','-f','matroska',part.with_suffix('.mkv'))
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
    shutil.copyfile(dest,d/'anime.mp4')
    for f in d.glob('*.mkv'): f.unlink()
    report(stage='完成',file=str(dest),seconds=round(length,2))
if __name__=='__main__':
    try:
        p=json.load(sys.stdin)
        movie(p,ROOT/'data'/sys.argv[1])
    except Exception as e:
        report(error=str(e)[:340]);sys.exit(1)
