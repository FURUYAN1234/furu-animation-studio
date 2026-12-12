"""Motion-compensated, shot-local smoothing with disocclusion rejection."""
import cv2 as cv,numpy as np
from pathlib import Path
import subprocess,os,uuid,time
cv.setNumThreads(3)
class Align:
    def __init__(self,w,h):
        self.w,self.h=w,h
        self.scale=max(1,round(w/620))
        self.grid=np.dstack(np.meshgrid(np.arange(w,dtype=np.float32),np.arange(h,dtype=np.float32)))
        self.flow=cv.DISOpticalFlow_create(cv.DISOPTICAL_FLOW_PRESET_FAST)
    def small(self,im):
        return cv.resize(cv.cvtColor(im,cv.COLOR_BGR2GRAY),(self.w//self.scale,self.h//self.scale),interpolation=cv.INTER_AREA)
    def blend(self,cur,neighbors):
        a=self.small(cur)
        # Keep the current frame wherever corresponding ink or shading disappears.
        y=cur.astype(np.float32)
        for other in neighbors:
            b=self.small(other)
            if cv.mean(cv.absdiff(a,b))[0]>34:continue
            f=self.flow.calc(a,b,None)
            f=cv.resize(f,(self.w,self.h))*self.scale
            near=cv.remap(other,self.grid+f,None,cv.INTER_LINEAR,borderMode=cv.BORDER_REPLICATE)
            diff=cv.absdiff(near,cur)
            db,dg,dr=cv.split(diff)
            err=cv.max(db,cv.max(dg,dr)).astype(np.float32)
            gate=np.clip(1.-np.maximum(err,cv.blur(err,(5,5))*1.7)/40,0,1)
            # The current cel contributes at least 40%. No history is fed back.
            y+=((near.astype(np.float32)-cur)*(.30*gate[:,:,None]))
        return (y+0.5).astype(np.uint8)
def stabilize(src,target,label,report):
    cap=cv.VideoCapture(str(src))
    w,h,count=(int(cap.get(k)) for k in (3,4,7));fps=cap.get(5)
    if not (cap.isOpened() and count and 0<fps<=120 and w*h<=1920*1080):raise ValueError('フレーム情報を確認できません')
    al=Align(w,h);temp=target.with_name(uuid.uuid4().hex+'.mp4')
    args=['ffmpeg','-nostdin','-loglevel','error','-f','rawvideo','-pixel_format','bgr24','-video_size',f'{w}x{h}','-framerate',str(fps),'-i','pipe:0','-an','-c:v','libx264','-threads','4','-crf','12','-preset','veryfast','-pix_fmt','yuv420p',str(temp)]
    n=0;start=time.monotonic()
    try:
        with subprocess.Popen(args,stdin=subprocess.PIPE) as proc:
            prev=None;_,cur=cap.read()
            while cur is not None:
                _,nxt=cap.read()
                frame=al.blend(cur,[i for i in [prev,nxt] if i is not None])
                proc.stdin.write(frame.tobytes());n+=1
                if n%12==0 or n==1 or n==count:report(stage=f'線と色の安定化 • {label}　{n} / {count}',elapsed=round(time.monotonic()-start,2))
                prev,cur=cur,nxt
            proc.stdin.close()
            if proc.wait() or n!=count:raise ValueError('線と色の補正フレームが不足しています')
        os.replace(temp,target)
    finally:
        cap.release()
        if temp.exists():temp.unlink()
