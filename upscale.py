"""Enhance native H3 frames before compositing text. Run with the ComfyUI venv."""
from pathlib import Path
import json,sys,time,hashlib,subprocess,os,uuid
from installer import CAT,target,inspect,emit
def weights():
    spec=next(x for x in CAT if x['group']=='AnimeSharpV2')
    f=target(spec)/spec['path']
    if inspect(spec)['status']!='配置済み' or hashlib.sha256(f.read_bytes()).hexdigest()!=spec['sha256']:
        raise ValueError('環境・API設定でAnimeSharpV2を取得・検証してください')
    return f
def enhance(src,out,label):
    import torch,spandrel
    torch.set_num_threads(3)
    f=weights()
    if not torch.cuda.is_available():raise ValueError('AnimeSharpV2にはCUDA版PyTorchが必要です')
    model=spandrel.ModelLoader().load_from_state_dict(torch.load(f,map_location='cpu',weights_only=True))
    if model.scale!=2:raise ValueError('2倍モデルを確認してください')
    torch.cuda.set_per_process_memory_fraction(0.36)
    dtype=torch.bfloat16 if model.supports_bfloat16 and torch.cuda.is_bf16_supported() else torch.float32
    model=model.eval().to(device='cuda',dtype=dtype)
    info=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_streams','-of','json',str(src)]))['streams'][0]
    w,h=info['width'],info['height'];fps=info['r_frame_rate']
    total=int(info.get('nb_frames',0));n=0
    # H3 uses multiples of 32. Remove the 8 extra pixels per edge before 2x inference.
    crop=[]
    if (w,h)==(1280,736):
        h=720
        crop=['-vf','crop=1280:720:0:8']
    if w*h>1280*720:raise ValueError('H3の元動画サイズを確認してください')
    opts=['ffmpeg','-nostdin','-v','error','-xerror','-threads','3']
    temp=out.with_name(str(uuid.uuid4())+'.mp4')
    start=time.monotonic()
    try:
        with subprocess.Popen(opts+['-i',str(src),*crop,'-an','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],stdout=subprocess.PIPE) as inp, subprocess.Popen(opts+['-f','rawvideo','-pix_fmt','rgb24','-s',f'{w*2}x{h*2}','-framerate',fps,'-i','pipe:0','-an','-c:v','libx264','-threads','4','-crf','12','-preset','veryfast','-pix_fmt','yuv420p',str(temp)],stdin=subprocess.PIPE) as enc:
            try:
                with torch.inference_mode():
                    while True:
                        frame=inp.stdout.read(w*h*3)
                        if not frame:break
                        x=torch.frombuffer(bytearray(frame),dtype=torch.uint8).view(h,w,3).permute(2,0,1).unsqueeze(0).to('cuda',dtype=dtype)/255
                        y=model(x).float().clamp_(0,1).mul_(255).round_().byte()
                        enc.stdin.write(y[0].permute(1,2,0).contiguous().cpu().numpy().tobytes())
                        n+=1
                        if n==1 or n%10==0 or n==total:
                            emit(stage=f'AnimeSharpV2 • {label}　{n} / {total or "?"} フレーム',processed=n,frames=total,elapsed=round(time.monotonic()-start,2))
            finally:
                inp.stdout.close();enc.stdin.close()
            if inp.wait() or enc.wait() or not n or total and n!=total:raise ValueError('高画質化したフレーム数を確認してください')
        os.replace(temp,out)
    finally:
        if temp.exists():temp.unlink()
if __name__=='__main__':
    try:
        if sys.argv[1]=='check':
            weights()
            import torch,spandrel
            if not torch.cuda.is_available():raise ValueError('CUDAが必要です')
            emit(ready=True)
        else:enhance(Path(sys.argv[1]),Path(sys.argv[2]),sys.argv[3])
    except Exception as e:emit(error=str(e)[:240]);sys.exit(1)
