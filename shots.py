import io,re,sys,time,shutil,subprocess
from PIL import Image,ImageOps
from graphs import *
CACHE=ROOT/'data/cache'
CACHE.mkdir(parents=True,exist_ok=True)
def digest(*xs):
    return hashlib.sha256(json.dumps(xs,ensure_ascii=False,sort_keys=True).encode()).hexdigest()[:24]
def still(image,s):
    a=ImageOps.exif_transpose(Image.open(image)).convert('RGB')
    x,y,r,b=map(round,s['box'])
    if not(0<=x<r<=a.width and 0<=y<b<=a.height and min(r-x,b-y)>=40): raise ValueError('カット範囲をページ内で40px以上にしてください')
    im=a.crop((x,y,r,b));im.thumbnail((1280,1280))
    buf=io.BytesIO();im.save(buf,format='PNG');return buf.getvalue()
def prepare(image,s,seconds):
    if (s.get('motionAction') or '').strip():s={**s,'action':s['motionAction'].strip()}
    art=s.get('keyframe')
    if art:
        if not re.fullmatch('[0-9a-f]{64}',art):raise ValueError('原画の識別子が不正です')
        data=(CACHE/'art'/(art+'.png')).read_bytes()
        direct=('Locked camera. Keep the framing perfectly still and move only the actor. ' if s.get('overlay') else '')+s['action']
        key=digest('art1',hashlib.sha256(data).hexdigest(),direct,s['seed'],seconds)
        name='furu_'+key+'.png'
        graph=animate(name,direct,seconds,s['seed'],key)
        graph['150']['inputs']['audio_refine_steps']=0
        return key,graph,(name,data)
    data=still(image,s)
    args=(hashlib.sha256(data).hexdigest(),s['subject'],s['action'],s['seed'],seconds)
    old=digest('ref1',*args)
    key=old if any((CACHE/(old+ext)).exists() for ext in ('.job','.done')) else digest('time2',*args)
    file='furu_'+key+'.png'
    graph=reference(file,s['subject'],s['action'],seconds,s['seed'],key)
    graph['150']['inputs']['audio_refine_steps']=0
    return key,graph,(file,data)
def archive_job(key,job,suffix):
    with (CACHE/(key+'.lock')).open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        p=CACHE/(key+'.job')
        if p.is_file() and p.read_text().strip()==job:
            p.rename(CACHE/(key+'.'+job+'.'+suffix))
def launch(key,graph,pic=None):
    with (CACHE/(key+'.lock')).open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        return _submit_once(key,graph,pic)
def _submit_once(key,graph,pic=None):
    p=CACHE/(key+'.job')
    if p.exists():
        job=p.read_text().strip()
        hist=requests.get(COMFY+'/history/'+job,timeout=15).json()
        if job in hist:return job
        queue=requests.get(COMFY+'/queue',timeout=15).json()
        if any(x[1]==job for entries in queue.values() for x in entries):return job
        if job in requests.get(COMFY+'/history/'+job,timeout=15).json():return job
        p.rename(CACHE/(key+'.'+job+'.missing'))
        raise RuntimeError('前回の実行が履歴にありません。重複防止のため停止しました。履歴と出力を確認してから再実行してください。')
    if pic:
        name,data=pic
        r=requests.post(COMFY+'/upload/image',files={'image':(name,data,'image/png')},data={'type':'input'},timeout=30)
        r.raise_for_status()
        graph['165']['inputs']['image']=r.json()['name']
    jid=submit(graph)
    p.write_text(jid);return jid


import os,fcntl
OUTPUT=Path(os.environ.get('COMFY_HOME',Path.home()/'ComfyUI'))/'output'
def report(**fields):
    print(json.dumps(fields,ensure_ascii=False),flush=True)
def reviewed(key):
    # Local-only review records, never paths or decisions from a project or MCP.
    rec=CACHE/(key+'.review.json')
    if not rec.is_file():return None
    r=json.loads(rec.read_text())
    take=r.get('take')
    if (not re.fullmatch('[a-f0-9]{24}',key) or r.get('key')!=key or type(take)!=int or not 1<=take<=9 or not str(r.get('reason','')).strip()):
        raise ValueError('映像の確認記録が正しくありません')
    src=OUTPUT/'FURU_Animation/cuts'/f'{key}-review-{take}.mp4'
    if src.is_symlink() or not src.resolve().is_relative_to(OUTPUT.resolve()) or not src.is_file() or hashlib.sha256(src.read_bytes()).hexdigest()!=r.get('sha256'):
        raise ValueError('確認した候補のファイルが変わりました')
    return src
def render(key,graph,pic=None):
    selection=reviewed(key)
    if selection:return selection
    marker=CACHE/(key+'.done')
    if marker.exists():
        saved=OUTPUT/marker.read_text()
        if saved.is_file() and saved.resolve().is_relative_to(OUTPUT.resolve()):return saved
    job=launch(key,graph,pic)
    start=time.monotonic()
    report(job=job)
    for i in range(3600):
        v=requests.get(COMFY+'/history/'+job,timeout=20).json().get(job)
        if v:
            if v['status']['status_str']!='success':
                archive_job(key,job,'error')
                raise RuntimeError('ComfyUI 生成失敗。履歴で確認してください '+job)
            for idx,kind in [('92','images'),('150','images'),('8','audio')]:
                for x in v['outputs'].get(idx,{}).get(kind,[]):
                    f=Path(x['subfolder'])/x['filename']
                    if f.suffix.lower() in ['.mp4','.mp3','.wav'] and (OUTPUT/f).resolve().is_relative_to(OUTPUT.resolve()) and (OUTPUT/f).is_file():
                        marker.write_text(str(f));return OUTPUT/f
            raise RuntimeError('ComfyUIの出力フォルダーを確認してください')
        if i%5==4:
            q=requests.get(COMFY+'/queue',timeout=15).json()
            if not any(j[1]==job for items in q.values() for j in items):
                if requests.get(COMFY+'/history/'+job,timeout=15).json().get(job):continue
                archive_job(key,job,'missing')
                raise RuntimeError('ComfyUIにジョブが見つかりません。確認後再実行してください')
            seconds=int(time.monotonic()-start)
            status='ComfyUI 処理中'
            reports=sorted((OUTPUT/'h3_long_video/FURU_Animation').glob(key+'*/manifest.json'),key=lambda f:f.stat().st_mtime)
            if reports:
                try:
                    phase=json.loads(reports[-1].read_text()).get('status')
                    status={'conditioning':'原稿と指示の読み込み','segment_auditing':'映像チェック','generating':'映像生成','sampling':'映像生成','decoding':'映像の復元'}.get(phase,'映像処理')
                except (ValueError,OSError):pass
            report(elapsed=seconds,job=job,phase=status)
        time.sleep(3)
    raise TimeoutError('ComfyUIの実行履歴を確認してください '+job)
