"""Install the Studio runtime without replacing a user's ComfyUI checkout or nodes."""
import fcntl, hashlib, os, shutil, subprocess, sys, tarfile, tempfile, time, zipfile
from pathlib import Path
import requests

ROOT=Path(__file__).resolve().parent
REV='a277b5bf213e8a44fa34817b7770b54f86ef4cea'
ARCHIVE='https://codeload.github.com/Comfy-Org/ComfyUI/tar.gz/'+REV
SHA='adc831a3215d6181a8b3f6e801222a710f3baa8056101b9afdca1a05ed4973a3'
PACK='7387e40dfc2aa47c0b1ebff144fc19b3eb93543bb222ab694463e676fff84884'
MARK='.furu-studio-runtime'
NODES={
 'qwen_rapid_jp':('H3VideoJapanesePromptLMStudio',),
 'ComfyUI-MiniMax-H3-Long-Video':('TimestampedSaveVideo','MiniMaxH3LongReferenceSampler'),
 'comfyui-h3-standard-prompt':('H3StandardPrompt',),
 'ComfyUI-H3-SLA-Attention':('H3SLAAttention',),
 'FURU-H3-AudioDrive':('VRGDG_MiniMaxH3AudioDrive',)
}
ALIASES={'ComfyUI-H3-SLA-Attention':'ComfyUI-PlagueKind-Nodes','FURU-H3-AudioDrive':'comfyui-vrgamedevgirl'}
EXTRA=['torchaudio','lmstudio>=1.5,<2','jsonschema>=4,<5','filelock>=3,<4','opencv-python-headless>=4.11,<5','pip>=24']
def disk(home):
    while not home.is_dir() and home!=home.parent:home=home.parent
    return shutil.disk_usage(home).free

def status(home,live=()):
    core=all((home/f).is_file() for f in ('main.py','requirements.txt','nodes.py'))
    marker=home/MARK
    managed=marker.is_file() and not marker.is_symlink() and marker.read_text().strip()==REV
    absent=[]
    for name,types in NODES.items():
        if all(n in live for n in types):continue
        if not any((home/'custom_nodes'/d/'__init__.py').is_file() for d in {name,ALIASES.get(name,name)}):
            absent.append(name)
    ready=core and (home/'.venv/bin/python').is_file() and (not managed or (home/(MARK+'.ready')).is_file())
    blocked=home.exists() and not core and any(home.iterdir())
    return dict(core=core,managed=managed,ready=ready,blocked=blocked,absent=absent,
                reserve=0 if ready else 25*10**9)

def extract(blob,dest,check):
    if hashlib.sha256(blob.read_bytes()).hexdigest()!=SHA:raise ValueError('ComfyUI 本体のSHA-256が一致しません')
    with tarfile.open(blob,'r:gz') as tf:
        size=0
        for member in tf:
            check()
            parts=Path(member.name).parts
            size+=member.size
            if (not parts or parts[0]!='ComfyUI-'+REV or '..' in parts or '\\' in member.name or
                not (member.isfile() or member.isdir()) or size>512*1024**2):
                raise ValueError('不正なComfyUIアーカイブです')
            path=dest.joinpath(*parts[1:])
            if member.isdir():path.mkdir(parents=True,exist_ok=True)
            else:
                path.parent.mkdir(parents=True,exist_ok=True)
                with path.open('xb') as w:shutil.copyfileobj(tf.extractfile(member),w)
    if not status(dest)['core']:raise ValueError('本体が不完全です')
    (dest/MARK).write_text(REV)

def core(home,emit,check):
    with tempfile.TemporaryDirectory(dir=home.parent) as temp:
        root=Path(temp); blob=root/'core.tgz'; src=root/'app'
        emit(stage='1/4　ComfyUI 取得中')
        with requests.Session() as s:
            s.trust_env=False
            with s.get(ARCHIVE,stream=True,allow_redirects=False,timeout=(12,35)) as r:
                if r.status_code!=200:raise ValueError('ComfyUI 取得失敗 HTTP '+str(r.status_code))
                with blob.open('xb') as out:
                    for chunk in r.iter_content(1024**2):
                        check();out.write(chunk)
                        if out.tell()>32*1024**2:raise ValueError('ComfyUI 取得サイズ超過')
                        emit(stage=f'1/4　ComfyUI 取得中 {out.tell()/1e6:.1f} MB')
        emit(stage='1/4　ComfyUI SHA-256検証・展開')
        extract(blob,src,check)
        check()
        if home.is_symlink() or (home.exists() and any(home.iterdir())):raise ValueError('既存フォルダーを保持しました')
        src.rename(home)

def add_nodes(home,names,emit,check):
    if not names:return
    pack=ROOT/'studio-nodes.zip'
    if hashlib.sha256(pack.read_bytes()).hexdigest()!=PACK:raise ValueError('追加ノードのSHA-256が一致しません')
    dest=home/'custom_nodes'
    if dest.is_symlink():raise ValueError('custom_nodes がリンクのため保留しました')
    dest.mkdir(exist_ok=True)
    for n in names:
        if n not in NODES or os.path.lexists(dest/n):raise ValueError('同名ノードを保持しました。内容を確認してください '+n)
    with zipfile.ZipFile(pack) as z,tempfile.TemporaryDirectory(dir=dest) as tmp:
        for i,n in enumerate(names,1):
            check();emit(stage=f'3/4　追加ノード {i}/{len(names)}　{n}')
            for entry in z.namelist():
                if entry.startswith(n+'/'):
                    if '..' in Path(entry).parts or '\\' in entry:raise ValueError('ノードの格納先が不正です')
                    z.extract(entry,tmp)
            if not (Path(tmp)/n/'__init__.py').is_file():raise ValueError('ノードが不完全です')
        check()
        for n in names:(Path(tmp)/n).rename(dest/n)

def step(cmd,emit,check,timeout=5400):
    import selectors
    with subprocess.Popen(cmd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,start_new_session=True,stdin=subprocess.DEVNULL) as p,selectors.DefaultSelector() as sel:
        sel.register(p.stdout,selectors.EVENT_READ);start=last=time.monotonic()
        last_line='';tail=b''
        try:
            while True:
                check();now=time.monotonic()
                if now-start>timeout:raise ValueError('依存パッケージの準備がタイムアウトしました')
                if sel.select(.35):
                    data=os.read(p.stdout.fileno(),4096)
                    if not data:break
                    lines=(tail+data).split(b'\n');tail=lines.pop()[-1024:]
                    for line in lines:
                        name=line.decode('utf8','replace').strip()
                        if name.startswith(('Collecting ','Downloading ','Using cached ','Installing collected','Requirement already satisfied')):
                            if '://' not in name:last_line=name[:90]
                if now-last>=2:
                    emit(stage=f'2/4　Python環境 {int(now-start)}秒　{last_line}');last=now
            if p.wait(timeout=30)!=0:raise ValueError('Python環境の準備に失敗。空き容量、PyPI接続、Python・GPUドライバーの対応を確認してください。'+last_line[:55])
        finally:
            if p.poll() is None:
                import signal
                os.killpg(p.pid,signal.SIGTERM)
                try:p.wait(timeout=5)
                except subprocess.TimeoutExpired:os.killpg(p.pid,signal.SIGKILL)

def dependencies(home,emit,check,upgrade=False):
    py=home/'.venv/bin/python'
    emit(stage='2/4　専用Python環境を作成中')
    if not py.is_file():
        step(['/usr/bin/python3','-m','venv','--without-pip',str(home/'.venv')],emit,check,120)
    # pip --python targets the managed venv only. Never change the caller's environment.
    step([sys.executable,'-m','pip','--isolated','--python',str(py),'install',*(['--upgrade'] if upgrade else []),'--disable-pip-version-check',
          '--only-binary=:all:','--index-url','https://pypi.org/simple','-r',str(home/'requirements.txt'),*EXTRA],emit,check)
    step([str(py),'-c','import torch,torchvision,torchaudio,spandrel,cv2,av,lmstudio,jsonschema,triton'],emit,check,180)
    (home/(MARK+'.ready')).write_text(REV)

def prepare(home,emit,check,view,with_nodes=True,model_bytes=0):
    home.parent.mkdir(exist_ok=True,parents=True)
    with (home.parent/('.'+home.name+'.studio-install.lock')).open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        check()
        cfg=status(home,view.get('live',()))
        if cfg['blocked']:raise ValueError('指定先に別のデータがあります。空の保存先か既存のComfyUIを指定してください。')
        if not cfg['core'] and view['online']:raise ValueError('別のComfyUIが応答中です。保存先と接続先を確認してください。')
        if disk(home)<cfg['reserve']+model_bytes+10**9:raise ValueError('空き容量不足。新規の本体・Python環境は25GB、モデル容量と予備1GBも必要です。')
        if not cfg['core']:core(home,emit,check)
        cfg=status(home,view.get('live',()))
        if cfg['managed'] and not cfg['ready']:dependencies(home,emit,check)
        if with_nodes and cfg['absent']:
            if not cfg['managed']:
                py=home/'.venv/bin/python'
                if not py.is_file():raise ValueError('既存ComfyUIの .venv が見つかりません。既存環境は変更していません。')
                step([str(py),'-c','import torch,torchaudio,triton,av,jsonschema,filelock,lmstudio'],emit,check,180)
            add_nodes(home,cfg['absent'],emit,check)
        (home/'models').mkdir(exist_ok=True)
        emit(stage='4/4　ComfyUI 配置済み'+('・追加ノードを確認しました' if with_nodes else '・ACE-Step用'))

def live_nodes(port=8188,timeout=4):
    try:
        with requests.Session() as session:
            session.trust_env=False
            response=session.get(f'http://127.0.0.1:{port}/object_info',allow_redirects=False,timeout=timeout)
            if response.status_code==200:
                nodes=response.json()
                if isinstance(nodes,dict) and {'LoadImage','SaveImage'}<=nodes.keys():return set(nodes)
    except (ValueError,requests.RequestException):pass
    return set()


def start(home,required,emit,check,port=8188,automatic=False):
    import socket
    def connected(nodes,stage):
        missing=required-nodes
        if missing:stage+='。不足ノード '+', '.join(sorted(missing))
        emit(stage=stage,size=0,count=0)

    nodes=live_nodes(port)
    if nodes:
        return connected(nodes,'ComfyUI 接続済み')
    if not status(home)['ready']:
        message='ComfyUI を起動できる環境がありません。環境・API設定で導入状況を確認してください。'
        if automatic:return emit(stage=message,size=0,count=0)
        raise ValueError(message)

    # Both launchers and the settings panel share the same lock and recheck the listener.
    with (Path.home()/f'.comfyui-{port}.studio-start.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        check()
        nodes=live_nodes(port)
        if nodes:
            return connected(nodes,'ComfyUI 接続済み')
        with socket.socket() as sock:
            sock.settimeout(2)
            if sock.connect_ex(('127.0.0.1',port))==0:
                raise ValueError(f'{port} 番は使用中です。現在の処理を維持しました。')
        with (home/'studio-start.log').open('ab') as log:
            proc=subprocess.Popen([str(home/'.venv/bin/python'),'main.py','--listen','127.0.0.1',
                                   '--port',str(port),'--disable-auto-launch'],cwd=home,
                                  stdin=subprocess.DEVNULL,stdout=log,stderr=log,start_new_session=True)
        began=time.monotonic()
        next_progress=0
        while (elapsed:=time.monotonic()-began)<180:
            check()
            if proc.poll() is not None:break
            if elapsed>=next_progress:
                emit(stage=f'ComfyUI 起動確認中 {int(elapsed)}秒',size=0,count=0)
                next_progress=elapsed+3
            nodes=live_nodes(port)
            if nodes:
                return connected(nodes,'ComfyUI 起動・接続済み')
            time.sleep(1)
        raise ValueError('起動を確認できません。ComfyUI の studio-start.log を確認してください')

def maintain(home,emit,check):
    """Refresh only the pinned, owned runtime. Preserve external installations."""
    with (home.parent/('.'+home.name+'.studio-install.lock')).open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        state=status(home)
        if not state['managed'] or not state['core']:
            raise ValueError('外部管理のComfyUIは更新しません')
        check()
        dependencies(home,emit,check,upgrade=True)
        add_nodes(home,state['absent'],emit,check)
        emit(stage='固定版の依存ライブラリを更新し、不足ノードを追加しました。既存ノードは保持しました。')
