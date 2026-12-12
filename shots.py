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
    data=still(image,s)
    key=digest('ref1',hashlib.sha256(data).hexdigest(),s['subject'],s['action'],s['seed'],seconds)
    file='furu_'+key+'.png'
    graph=reference(file,s['subject'],s['action'],seconds,s['seed'],key)
    return key,graph,(file,data)
def launch(key,graph,pic=None):
    p=CACHE/(key+'.job')
    if p.exists():return p.read_text().strip()
    if pic:
        name,data=pic
        r=requests.post(COMFY+'/upload/image',files={'image':(name,data,'image/png')},data={'type':'input'},timeout=30)
        r.raise_for_status()
        graph['165']['inputs']['image']=r.json()['name']
    jid=submit(graph)
    p.write_text(jid);return jid


import os
OUTPUT=Path(os.environ.get('COMFY_HOME',Path.home()/'ComfyUI'))/'output'
def report(**fields):
    print(json.dumps(fields,ensure_ascii=False),flush=True)
def render(key,graph,pic=None):
    marker=CACHE/(key+'.done')
    if marker.exists():
        saved=OUTPUT/marker.read_text()
        if saved.is_file() and saved.resolve().is_relative_to(OUTPUT.resolve()):return saved
    job=launch(key,graph,pic)
    report(job=job)
    for i in range(3600):
        v=requests.get(COMFY+'/history/'+job,timeout=20).json().get(job)
        if v:
            if v['status']['status_str']!='success':
                (CACHE/(key+'.job')).rename(CACHE/(key+'.'+job+'.error'))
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
                (CACHE/(key+'.job')).rename(CACHE/(key+'.'+job+'.missing'))
                raise RuntimeError('ComfyUIにジョブが見つかりません。確認後再実行してください')
            report(elapsed=i*3,job=job)
        time.sleep(3)
    raise TimeoutError('ComfyUIの実行履歴を確認してください '+job)
