"""Prepare image references and composite optional pass outputs."""
import sys,base64,math,json
from io import BytesIO
from PIL import Image,ImageOps,ImageFilter,ImageEnhance
from shots import still,report
def decode(s):
    im=Image.open(BytesIO(base64.b64decode(s.split(',')[-1],validate=True)))
    if im.width*im.height>36000000:raise ValueError('画像が大きすぎます')
    im.load();return im
def encode(im):
    b=BytesIO();im.save(b,format='PNG')
    return 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
def project(src,yaw):
    # Rectilinear 90 degree view of a 2:1 equirectangular environment.
    if not 1.9<=src.width/src.height<=2.1:raise ValueError('パノラマが2:1の比率ではありません')
    w,h=1152,648;cx,cy=src.width,src.height
    triple=Image.new('RGB',(cx*3,cy))
    for i in range(3):triple.paste(src,(i*cx,0))
    def uv(x,y):
        xx=(x-w/2)/(w/2);yy=(y-h/2)/(w/2)
        return ((1.5+yaw/360+math.atan(xx)/(math.pi*2))*cx,(.5+math.atan2(yy,math.sqrt(1+xx**2))/math.pi)*cy)
    mesh=[]
    for i in range(0,w,24):
        for j in range(0,h,24):
            mesh.append(((i,j,i+24,j+24),uv(i,j)+uv(i,j+24)+uv(i+24,j+24)+uv(i+24,j)))
    return triple.transform((w,h),Image.Transform.MESH,mesh,Image.Resampling.BICUBIC)
def process(p):
    if p['mode']=='context':
        im=decode(p['image'])
        page=p.get('page')
        if page:
            w,h,y=(page[k] for k in ('width','height','y'))
            if not (all(type(v) is int for v in (w,h,y)) and 0<w<=im.width and 0<h<=im.height and 0<=y<=im.height-h):
                raise ValueError('原稿のページ範囲が不正です')
            im=im.crop((0,y,w,y+h))
        im.thumbnail((2048,2048),Image.Resampling.LANCZOS)
        return {'image':encode(im)}
    if p['mode']=='crop':
        b=BytesIO(base64.b64decode(p['image'].split(',')[1]))
        return {'image':'data:image/png;base64,'+base64.b64encode(still(b,p)).decode()}
    layers=list(map(decode,p['images']));a=layers[0].convert('RGB')
    if p['mode']=='panorama':a=project(a,max(-180,min(180,int(p.get('yaw',0)))))
    if p['mode']=='depth':
        mask=layers[1].convert('L').resize(a.size)
        if mask.getextrema()[1]-mask.getextrema()[0]<35:raise ValueError('奥行きの差が不足しています')
        a=Image.composite(a,a.filter(ImageFilter.GaussianBlur(5)),ImageOps.autocontrast(mask))
    if p['mode'] in ('layers','stage'):
        def transparent(im):
            return 'A' in im.getbands() and im.getchannel('A').getextrema()[0]<64
        back=[x for x in layers if not transparent(x)]
        front=[x for x in layers if transparent(x)]
        if len(back)!=1 or not front:raise ValueError('背景と透過レイヤーを取得できませんでした。別の原画モードを選択してください')
        if p['mode']=='stage':
            if len(front)!=1:raise ValueError('前景を1枚に分離できません。レイヤー合成をお試しください')
            fore=ImageOps.fit(front[0].convert('RGBA'),(1152,648))
            coverage=fore.getchannel('A').histogram()
            if not .01<sum(coverage[80:])/(1152*648)<.48:raise ValueError('前景の範囲を確認してください')
            return {'image':encode(ImageOps.fit(back[0].convert('RGB'),(1152,648))),'overlay':encode(fore)}
        a=back[0].convert('RGBA').filter(ImageFilter.GaussianBlur(2))
        for x in front:a.alpha_composite(x.convert('RGBA').resize(a.size))
        a=a.convert('RGB')
    if p['mode']=='grade':a=ImageEnhance.Color(a).enhance(max(.45,min(1.7,float(p.get('saturation',1.08)))))
    a=ImageOps.fit(a,(1536,864) if p.get('detail') and p['mode']=='grade' else (1152,648),method=Image.Resampling.LANCZOS)
    return {'image':encode(a)}
if __name__=='__main__':
    try:report(**process(json.load(sys.stdin)))
    except Exception as e:report(error=str(e)[:200]);sys.exit(1)
