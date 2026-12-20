"""Detect a single damaged cel within a shot. Never process across edit points."""
import json
import subprocess
from collections import deque
import cv2 as cv
import numpy as np


def validate_muse(path, frames, vertical):
    streams = json.loads(subprocess.check_output([
        'ffprobe','-v','error','-show_streams','-of','json',str(path)]))['streams']
    v = next((s for s in streams if s.get('codec_type') == 'video'), {})
    size = (720, 1280) if vertical else (1280, 720)
    if (v.get('width'), v.get('height')) != size or v.get('avg_frame_rate') != '24/1':
        raise ValueError('Museの入力映像は720p・24fpsである必要があります')
    if int(v.get('nb_frames',0)) < frames:
        raise ValueError('Museから届いた映像の尺が不足しています')


def delta(a,b):
    return cv.mean(cv.absdiff(a,b))[0]


def broken(cels):
    a,b,c,d,e = cels
    l,r = delta(a,b),delta(d,e)
    before,after,bridge = delta(b,c),delta(c,d),delta(b,d)
    # A repeat followed by a double step in a steady pan. Retain animation
    # on twos, sustained holds, cuts and changes in direction or speed.
    if min(l,r)>1 and min(before,after)<.45 and 1.3*max(l,r)<bridge<min(22,2.7*min(l,r)):
        def displacement(x,y):
            return np.array(cv.phaseCorrelate(x.astype(np.float32),y.astype(np.float32))[0])
        u,v,w=displacement(a,b),displacement(b,d),displacement(d,e)
        speed=np.linalg.norm((u+w)/2)
        if .65<speed<6 and np.linalg.norm(u-w)<.38*speed and np.linalg.norm(v-u-w)<.52*speed:
            return True
    # A full scene change has no matching background across the gap.
    # Do not erase a flash of light or an intentional stop on a held drawing.
    if bridge > 18 or max(l,r) > 16 or min(before,after) < 9:
        return False
    if abs(float(c.mean()) - .5*(b.mean()+d.mean())) > 28 and c.mean() > 15:
        return False
    return min(before,after) > max(3*max(l,r),2.5*bridge+3)


def midpoint(a,b):
    # Warp both sides half a frame. Avoid a double outline where they disagree.
    h,w=a.shape[:2]
    size=(min(w,480),min(h,270))
    def grey(x):
        return cv.resize(cv.cvtColor(x,cv.COLOR_BGR2GRAY),size,interpolation=cv.INTER_AREA)
    x,y=grey(a),grey(b)
    grid=np.dstack(np.meshgrid(np.arange(w,dtype=np.float32),np.arange(h,dtype=np.float32)))
    def warp(im,s,t):
        flow=cv.calcOpticalFlowFarneback(s,t,None,.5,3,17,3,5,1.2,0)
        flow=cv.resize(flow,(w,h))*np.array([.5*w/size[0],.5*h/size[1]],np.float32)
        return cv.remap(im,grid-flow,None,cv.INTER_LINEAR,borderMode=cv.BORDER_REPLICATE)
    l,r=warp(a,x,y),warp(b,y,x)
    return np.where(cv.absdiff(l,r).max(axis=2,keepdims=True)<34,cv.addWeighted(l,.5,r,.5,0),l)


def repair(src,out,report):
    cap=cv.VideoCapture(str(src))
    w,h,count=(int(cap.get(k)) for k in (3,4,7))
    fps=cap.get(5)
    if not cap.isOpened() or not count or abs(fps-24)>.001:
        cap.release()
        return src
    window=deque(maxlen=5)
    bad=set()
    try:
        for n in range(count):
            ok,frame=cap.read()
            if not ok:raise ValueError('カットの途中でフレームが不足しました')
            window.append(cv.cvtColor(cv.resize(frame,(160,90),interpolation=cv.INTER_AREA),cv.COLOR_BGR2GRAY))
            if len(window)==5 and broken(window):bad.add(n-2)
    finally:cap.release()
    if not bad:return src
    cap=cv.VideoCapture(str(src))
    args=['ffmpeg','-v','error','-nostdin','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{w}x{h}',
          '-framerate','24','-i','pipe:0','-an','-c:v','libx264','-threads','3','-crf','13','-pix_fmt','yuv420p',str(out)]
    try:
        with subprocess.Popen(args,stdin=subprocess.PIPE) as enc:
            prev=None
            _,cur=cap.read()
            for n in range(count):
                _,nxt=cap.read()
                if cur is None:raise ValueError('フレームを再取得できません')
                enc.stdin.write((midpoint(prev,nxt) if n in bad else cur).tobytes())
                prev,cur=cur,nxt
            enc.stdin.close()
            if enc.wait():raise ValueError('瞬間的な映像飛びの補正に失敗しました')
    finally:cap.release()
    report(stage='カット内の瞬間的な映像飛びを補正',repairedFrames=sorted(bad))
    return out
