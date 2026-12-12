"""Verified, resumable model installation into a local ComfyUI."""
import os,time,hashlib,json,sys,shutil,fcntl
from pathlib import Path
from urllib.parse import urlparse,urljoin
import requests
ROOT=Path(__file__).resolve().parent
HOME=Path(os.environ.get('COMFY_HOME',Path.home()/'ComfyUI')).resolve()
BASE=HOME/'models'
CAT=json.loads((ROOT/'models.json').read_text())
TOOLS=ROOT/'data/tools'
BLENDER=TOOLS/'blender-5.2.5-linux-x64/blender'
def blender():
    return str(BLENDER) if BLENDER.is_file() else shutil.which('blender')
def target(m):
    return TOOLS if m['group']=='Blender' else BASE
STOP=ROOT/'data/pause'
def emit(**info):
    print(json.dumps(info,ensure_ascii=False),flush=True)
def check():
    if STOP.exists():raise InterruptedError('一時停止しました。途中から再開できます。')
def inspect(m):
    f=target(m)/m['path']
    if not f.resolve().is_relative_to(target(m).resolve()) or f.is_symlink():raise ValueError('モデルの配置先を確認してください')
    part=f.with_suffix('.part')
    if part.is_symlink():raise ValueError('一時ファイルのリンクは使用できません')
    status='配置済み' if f.is_file() and f.stat().st_size==m['size'] else 'サイズ不一致' if f.exists() else '未導入'
    if m['group']=='Blender' and blender():status='配置済み'
    return dict(m,status=status,partial=part.stat().st_size if part.exists() else 0)
def inventory():
    nodes=set()
    try:
        r=requests.get('http://127.0.0.1:8188/object_info',timeout=8,allow_redirects=False)
        if r.ok:nodes=set(r.json())
    except (ValueError,requests.RequestException):pass
    required={n['class_type'] for n in json.loads((ROOT/'h3.json').read_text()).values()}
    required.update(['VRGDG_MiniMaxH3AudioDrive','LoadAudio','MiniMaxH3ImageToVideo','BasicGuider','RandomNoise','SamplerCustomAdvanced','VAEDecode','CreateVideo','TextEncodeAceStepAudio1.5','EmptyAceStep1.5LatentAudio','SaveAudioMP3','ModelSamplingAuraFlow'])
    return dict(items=list(map(inspect,CAT)),folder=str(BASE),free=shutil.disk_usage(BASE).free if BASE.is_dir() else 0,online=bool(nodes),missing=sorted(required-nodes),tools=[x for x in ['ffmpeg','ffprobe'] if not shutil.which(x)])
def source(url,start):
    for _ in range(8):
        u=urlparse(url)
        if u.scheme!='https' or u.username or u.port not in (None,443) or not (u.hostname in ('github.com','release-assets.githubusercontent.com','objects.githubusercontent.com') or any(u.hostname==d or u.hostname.endswith('.'+d) for d in ['download.blender.org','huggingface.co','hf.co','xethub.hf.co'])):raise ValueError('未許可の取得先です')
        with requests.Session() as s:
            s.trust_env=False
            r=s.get(url,headers={'Range':f'bytes={start}-','Accept-Encoding':'identity'},timeout=(15,25),stream=True,allow_redirects=False)
            if not r.is_redirect:
                if r.status_code not in (200,206):r.close();raise ValueError('取得先 HTTP '+str(r.status_code))
                return r
            url=urljoin(url,r.headers['Location']);r.close()
    raise ValueError('転送先を確認できません')
def install(m,tick,fetch=source):
    f=target(m)/m['path'];size=m['size'];inspect(m)
    f.parent.mkdir(parents=True,exist_ok=True)
    part=f.with_suffix('.part')
    if f.exists() and f.stat().st_size!=size:raise ValueError('既存ファイルのサイズが違います。上書きせず停止しました。')
    for attempt in range(4):
        check()
        start=part.stat().st_size if part.exists() else 0
        if f.exists() or start==size:break
        if start>size:raise ValueError('一時ファイルのサイズが不正です')
        tick('接続中',start,0)
        try:
            with fetch(m['url'],start) as r:
                if r.status_code==206:
                    if r.headers.get('Content-Range')!=f'bytes {start}-{size-1}/{size}':raise ValueError('再開位置が一致しません')
                elif r.status_code==200:start=0
                else:raise ValueError('配布元の応答を確認してください')
                if int(r.headers.get('Content-Length',size-start))!=size-start:raise ValueError('配布サイズが一致しません')
                t=last=time.monotonic();count=start
                with part.open('ab' if start else 'wb') as w:
                    for buf in r.iter_content(1024*1024):
                        check()
                        if count+len(buf)>size:raise ValueError('転送サイズ超過')
                        w.write(buf);count+=len(buf);now=time.monotonic()
                        if now-last>.35 or count==size:
                            tick('ダウンロード中',count,(count-start)/max(.001,now-t));last=now
                    w.flush();os.fsync(w.fileno())
                if count==size:break
        except requests.RequestException:pass
        if attempt==3:raise ValueError('通信が途切れました。途中から再開できます。')
        tick('通信待ち・再接続 '+str(attempt+1)+'/3',part.stat().st_size if part.exists() else 0,0);time.sleep(2**attempt)
    existing=f.exists()
    h=hashlib.sha256();last=0
    with (f if existing else part).open('rb') as src:
        while chunk:=src.read(4*1024*1024):
            check();h.update(chunk)
            if time.monotonic()-last>.4:tick('SHA-256 検証中',src.tell(),0);last=time.monotonic()
    if h.hexdigest()!=m['sha256']:
        if not existing:part.rename(f.with_suffix('.bad-'+str(time.time_ns())))
        raise ValueError('SHA-256 不一致。既存モデルは保持しました。取得失敗分は隔離します。')
    check()
    if not existing:
        tick('配置中',size,0);os.link(part,f);part.unlink()
    tick('検証済み',size,0)
def run(group):
    global BASE
    if group=='Blender':
        if blender():
            import subprocess
            subprocess.run([blender(),'--version'],check=True,capture_output=True)
            emit(stage='Blender 起動確認済み');return
        TOOLS.mkdir(parents=True,exist_ok=True)
        BASE=TOOLS
    if not BASE.is_dir():raise ValueError('ComfyUI の models フォルダーが見つかりません')
    with (BASE/'.furu-install.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        items=[inspect(m) for m in CAT if m['group']==group]
        if not items:raise ValueError('対象がありません')
        need=sum(max(0,m['size']-m['partial']) for m in items if m['status']=='未導入')
        if shutil.disk_usage(BASE).free<need+(3 if group=="Blender" else 1)*1024**3:raise ValueError('空き容量が不足しています。余裕を1GB以上確保してください')
        total=sum(m['size'] for m in items);done=0
        for i,m in enumerate(items):
            def tick(stage,n,speed):
                emit(stage=stage,name=m['path'],index=i+1,count=len(items),bytes=n,size=m['size'],speed=round(speed),eta=round((m['size']-n)/speed) if speed else None,done=done,total=total)
            install(m,tick);done+=m['size']
        if group=='Blender':
            import tempfile,subprocess
            emit(stage='展開中',speed=0,eta=None)
            with tempfile.TemporaryDirectory(dir=TOOLS) as tmp:
                subprocess.run(['/usr/bin/python3','unpack.py',str(TOOLS/items[0]['path']),tmp],check=True)
                check()
                folder=Path(tmp)/BLENDER.parent.name
                subprocess.run([folder/'blender','--version'],check=True,capture_output=True)
                if BLENDER.parent.exists():raise ValueError('既存のBlenderフォルダーを確認してください')
                folder.rename(BLENDER.parent)
        emit(stage='導入完了',done=done,total=total,speed=0,eta=None)
if __name__=='__main__':
    try:
        if sys.argv[1]=='inspect':emit(**inventory())
        else:run(sys.argv[1])
    except InterruptedError as e:emit(stage=str(e),paused=True)
    except Exception as e:emit(error=str(e)[:220]);sys.exit(1)
