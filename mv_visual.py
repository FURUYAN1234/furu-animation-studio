"""Reusable diagonal split and cast montage for the Studio's OP/MV timeline."""

import subprocess

import cv2
import numpy as np

from worker import subtitle, timestamp

WIDTH, HEIGHT = 1920, 1080


def title_card(path, text, length, root):
    subtitle(path, '', 0, 0)
    text = text.replace('\\','').replace('{','').replace('}','')
    size = max(30,min(112,1120//max(1,len(text))))
    layout = rf'{{\an5\pos(640,540)\fs{size}\b1\bord6\shad2\3c&H25243B&\fad(165,150)}}'
    with path.open('a',encoding='utf8') as stream:
        stream.write(f'Dialogue: 1,0:00:00.00,{timestamp(length)},Dialogue,,0,0,0,,{layout}{text}\n')
    return f'ass={path.relative_to(root)}'


def fit_center(frame, width):
    """Compose each panel around the video's centre while preserving its proportions."""
    h,w=frame.shape[:2]
    ratio=max(HEIGHT/h,width/w)
    resized=cv2.resize(frame,(round(w*ratio),round(h*ratio)),interpolation=cv2.INTER_LINEAR)
    top=(resized.shape[0]-HEIGHT)//2
    left=(resized.shape[1]-width)//2
    return resized[top:top+HEIGHT,left:left+width]


def cast_geometry():
    for index in range(5):
        enter=index*WIDTH//5
        leave=(index+1)*WIDTH//5
        start=0 if index==0 else enter-75
        stop=WIDTH if index==4 else leave+75
        head_left=0 if index==0 else enter+75-start
        tail_left=0 if index==0 else enter-75-start
        head_right=stop-start-1 if index==4 else leave+75-start-1
        tail_right=stop-start-1 if index==4 else leave-75-start-1
        points=np.array([(head_left,0),(head_right,0),(tail_right,HEIGHT-1),(tail_left,HEIGHT-1)],np.int32)
        mask=np.zeros((HEIGHT,stop-start),np.uint8)
        cv2.fillConvexPoly(mask,points,255)
        yield start,stop,points,mask


def compose(main, extra, out, count, title_filter=None):
    cv2.setNumThreads(2)
    captures=[cv2.VideoCapture(str(path)) for path in [main,*extra]]
    command=['ffmpeg','-nostdin','-loglevel','error','-y','-f','rawvideo','-pix_fmt','bgr24',
             '-s','1920x1080','-r','24','-i','pipe:0','-an']
    if title_filter:
        command+=['-vf',title_filter]
    command+=['-c:v','libx264','-threads','3','-preset','fast','-crf','17','-pix_fmt','yuv420p',str(out)]
    geometry=list(cast_geometry()) if len(captures)==5 else []
    try:
        with subprocess.Popen(command,stdin=subprocess.PIPE) as encoder:
            try:
                for index in range(count):
                    inputs=[]
                    for cap in captures:
                        ok,frame=cap.read()
                        if not ok:
                            raise ValueError('分割画面に使う映像がカットの終了前に途切れました。')
                        inputs.append(frame)
                    frame=inputs[0].copy()
                    if geometry:
                        for i,((start,stop,points,mask),source) in enumerate(zip(geometry,inputs)):
                            visible=max(0,min(HEIGHT,round((index-i)*HEIGHT/6)))
                            if not visible:
                                continue
                            area=frame[:,start:stop]
                            panel=fit_center(source,stop-start)
                            cv2.copyTo(panel[:visible],mask[:visible],area[:visible])
                            if i:
                                x=int(round(points[0,0]+(points[3,0]-points[0,0])*visible/HEIGHT))
                                cv2.line(area,tuple(points[0]),(x,visible-1),(35,22,39),9,cv2.LINE_AA)
                    else:
                        edge=min(WIDTH*2//3,round(index*WIDTH/14))
                        points=np.array([(0,0),(edge+120,0),(max(0,edge-120),HEIGHT-1),(0,HEIGHT-1)],np.int32)
                        mask=np.zeros((HEIGHT,WIDTH),np.uint8)
                        cv2.fillConvexPoly(mask,points,255)
                        cv2.copyTo(inputs[1],mask,frame)
                        cv2.line(frame,tuple(points[1]),tuple(points[2]),(246,247,248),10,cv2.LINE_AA)
                    encoder.stdin.write(frame.tobytes())
            finally:
                encoder.stdin.close()
            if encoder.wait():
                raise ValueError('分割画面を書き出せませんでした。')
    finally:
        for capture in captures:
            capture.release()
