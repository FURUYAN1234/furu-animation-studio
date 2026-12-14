"""Local comparison strips and soundtrack checks for the exported movie."""
import json, re, subprocess, sys, uuid
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageOps
from shots import digest
from finish import options
from frame_audit import scan_movie

ROOT = Path(__file__).resolve().parent / 'data'
RATE = 8000

def audio(path):
    b = subprocess.check_output(['ffmpeg','-nostdin','-v','error','-i',str(path),
        '-vn','-ac','1','-ar',str(RATE),'-f','f32le','-'], timeout=35)
    return np.frombuffer(b, dtype='<f4')

def matches(x, y):
    if len(y)<RATE//10 or len(x)<len(y) or np.max(np.abs(y))<.0001:
        return []
    # Local peaks, not loudness: tolerate music, effects and final normalization.
    c = cv2.matchTemplate(x.reshape(1,-1),y.reshape(1,-1),cv2.TM_CCORR_NORMED)[0]
    peaks=[]
    for _ in range(2):
        i=int(c.argmax())
        if c[i]<.23: break
        peaks.append(i/RATE)
        c[max(0,i-int(.85*len(y))):i+len(y)]=0
    return sorted(peaks)

def check_audio(d,s,t,track,checks,o,subs):
    keys=[k for k in ('voice','dialogue','captions') if checks.get(k)]
    if not s['line'].strip():return dict.fromkeys(keys,'na')
    out=dict.fromkeys(keys,'unknown')
    if not subs and 'captions' in out:out['captions']='na'
    key=s.get('audio','')
    if not re.fullmatch('[0-9a-f]{64}',key):return out
    if o['voiceRate']!=100:key=digest('tempo',key,o['voiceRate'])
    f=ROOT/'cache'/(key+'.wav')
    if not f.exists() or track is None:return out
    y=audio(f)
    start=round(t['start']*RATE)
    x=track[start:start+round(t['seconds']*RATE)]
    # Pad the small rounding difference at the end of a cut.
    hits=matches(np.pad(x,(0,400)),y)
    if not hits:
        if 'dialogue' in out and len(x) and np.max(np.abs(x))<.0001:out['dialogue']='issue'
        return out
    at=min(hits,key=lambda x:abs(x-t['voiceStart']))
    if 'voice' in out:out['voice']='match'
    if 'dialogue' in out:
        out['dialogue']='issue' if len(hits)>1 or abs(at-t['voiceStart'])>.32 or at+len(y)/RATE>t['seconds']+.1 else 'match'
    ass=d/('line%d.ass'%(t['shot']-1))
    if 'captions' in out and subs and ass.exists():
        lines=[z.split(',',9) for z in ass.read_text().splitlines() if z.startswith('Dialogue: 0,')]
        def sec(txt):
            h,m,v=map(float,txt.split(':'));return h*3600+m*60+v
        actual=''.join(z[9] for z in lines).replace(r'\N','')
        equal=''.join(actual.split())==''.join(re.sub(r'[\\{}]+','',s['line']).split())
        ok=lines and equal and sec(lines[0][1])<at+.28 and sec(lines[-1][2])>at+len(y)/RATE-.28
        out['captions']='match' if ok else 'issue'
    return out

def strip(page,video,s,t,d):
    def region(box):
        a,b,c,e=box
        if not 0<=a<c<=page.width or not 0<=b<e<=page.height:raise ValueError()
        return page.crop((a,b,c,e))
    ref=region(s['box'])
    if s.get('panelBox') and s['panelBox']!=s['box']:
        ref2=region(s['panelBox'])
        pair=Image.new('RGB',(480,270))
        for i,im in enumerate([ref,ref2]):
            pair.paste(ImageOps.pad(im,(240,270)),(240*i,0))
        ref=pair
    grid=Image.new('RGB',(964,544))
    grid.paste(ImageOps.pad(ref,(480,270)))
    ref.thumbnail((896,896))
    ref.save(d/f"eye-{t['shot']}-0.jpg",quality=94)
    times=[]
    for j,f in enumerate((.15,.5,.85),1):
        frame=round(24*t['start'])+int(24*t['seconds']*f)
        video.set(cv2.CAP_PROP_POS_FRAMES,frame)
        ok,im=video.read()
        if not ok or abs(video.get(cv2.CAP_PROP_POS_FRAMES)-1-frame)>1:raise ValueError()
        if s.get('eyeCheck',False):
            cv2.imwrite(str(d/f"eye-{t['shot']}-{j}.jpg"),cv2.resize(im,(896,504),interpolation=cv2.INTER_AREA))
        im=cv2.resize(im,(480,270),interpolation=cv2.INTER_AREA)
        grid.paste(Image.fromarray(im[:,:,::-1]),(484*(j%2),274*(j//2)))
        times.append(round(frame/24,3))
    grid.save(d/('compare-%d.jpg'%t['shot']),quality=93)
    return times

def inspect(d,checks):
    p=json.loads((d/'render-input.json').read_bytes())
    timeline=json.loads((d/'timeline.json').read_bytes())
    if len(timeline)!=len(p['shots']):raise ValueError()
    o=options(p)
    track=page=video=None
    if any(checks.get(k) for k in ('voice','dialogue','captions')):
        try:track=audio(d/'anime.mp4')
        except (OSError,subprocess.SubprocessError):pass
    only=checks.pop('only',0)
    if any(v and k not in ('voice','dialogue','captions') for k,v in checks.items()):
        page=ImageOps.exif_transpose(Image.open(d/'page')).convert('RGB')
        video=cv2.VideoCapture(str(d/'anime.mp4'))
    rows=[]
    for n,(s,t) in enumerate(zip(p['shots'],timeline),1):
        if t['shot']!=n:raise ValueError()
        if only and n!=only:continue
        row=dict(cut=n,start=t['start'],times=[],results={})
        if video is not None:
            try:row['times']=strip(page,video,dict(s,eyeCheck=checks.get('glasses')),t,d)
            except (OSError,cv2.error,ValueError):pass
        try:row['results']=check_audio(d,s,t,track,checks,o,p.get('subtitles',True))
        except (OSError,subprocess.SubprocessError,ValueError,IndexError,cv2.error):pass
        rows.append(row)
    if video is not None:video.release()
    boundaries=[round(t['start']*24) for t in timeline]
    boundaries.append(round((timeline[-1]['start']+timeline[-1]['seconds'])*24))
    try:
        events=scan_movie(d/'anime.mp4',boundaries)
        if only:events=[event for event in events if event['cut']==only]
        frames='review' if events else 'checked'
    except (OSError,ValueError,subprocess.SubprocessError):
        events,frames=[],'unknown'
    return dict(rows=rows,events=events,frames=frames)

if __name__=='__main__':
    print(json.dumps(inspect(ROOT/str(uuid.UUID(sys.argv[1])),json.load(sys.stdin))))
