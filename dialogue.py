"""Shot timing and dialogue-driven H3. Timing is in output frames, not sampler blocks."""
import math
from shots import *
def timing(s,voice):
    fixed=s.get('timing')=='manual' or not voice
    lead=float(s.get('cue',.18) if fixed else s.get('lead',.18)) if voice else 0
    tail=float(s.get('tail',.24)) if voice else 0
    if not (0<=lead<=11 and 0<=tail<=11):raise ValueError('台詞前後の間を確認してください')
    frames=math.ceil(max(float(s['seconds']) if fixed else 0,voice+lead+tail)*24)
    if frames<1 or frames>3600:raise ValueError('カットの長さを確認してください')
    return frames,lead
def driven(s,wav,frames,offset):
    length=max(22,5+17*math.ceil((frames-5)/17))
    if length>3580:raise ValueError('台詞を分けてください')
    art=s['keyframe']
    if not re.fullmatch('[0-9a-f]{64}',art):raise ValueError('原画IDが不正です')
    data=(CACHE/'art'/(art+'.png')).read_bytes()
    motion=(s.get('motionAction') or '').strip() or s['action']
    action=wav is None
    key=digest('action2',hashlib.sha256(data).hexdigest(),motion,s['subject'],s['seed'],frames,bool(s.get('detail'))) if action else digest('talkHD2' if s.get('detail') else 'talk1',hashlib.sha256(data).hexdigest(),motion,s['subject'],s['line'],s['seed'],s['audio'],offset,frames)
    width,height=(1280,736) if s.get('detail') else (1024,576)
    if s.get('singing'):
        key=digest(key,'singing1')
    if s.get('vertical'):
        width,height=height,width
        key=digest(key,'vertical',width,height)
    pic='furu_'+key+'.png'
    sound='furu_'+key+'.wav'
    dst=OUTPUT.parent/'input'/sound
    if not action and not dst.is_file():
        tmp=dst.with_suffix('.part.wav')
        subprocess.run(['ffmpeg','-nostdin','-loglevel','error','-y','-i',str(wav),'-af',f'aresample=48000,adelay={round(offset*1000)}:all=1,apad','-t',str(length/24+.25),'-ac','2',str(tmp)],check=True)
        tmp.replace(dst)
    speaker=s['subject'].split('|')[0][:280]
    prompt=('For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.\n\n'
       'integrated_multimodal_description: [Shot 1]\n00:00.000-00:'+format(length/24,'06.3f')+'\n'
       'A continuous Japanese cel anime shot, acting immediately. '+motion+
       ' The sole speaker is '+speaker+'. Precise Japanese lip movements driven by the provided voice. Lips meet in the pauses and stay closed after the last syllable. Other faces are listening silently. Natural small acting gestures. Both pupils aligned, consistent line weight, hair and eye color. Preserve the original framing. No text, no cuts.\n'
       'overall_soundscape: One clean Japanese voice says 「'+s['line']+'」.\nnon_diegetic_music: None.')
    if s.get('singing'):
        prompt=(prompt.split(' The sole speaker is ')[0]+' The sole singer is '+speaker+
                '. Perform the melody in the supplied audio. Match the lip closures, sustained vowels, breath and rests. '
                'Keep the singer’s mouth visible. Other characters do not sing. Preserve the hand-drawn face, expression, styling and framing. '
                'One continuous shot. No captions or cuts.\noverall_soundscape: The supplied singing conveys the performance.')
    if action:
        prompt=prompt.split(' The sole speaker is ')[0]+' Continuous physical motion from frame one, with full body weight and follow-through. Faces stay on model. No spoken lines, no lip syncing, no typography, no cuts.\noverall_soundscape: Ambient only.\nnon_diegetic_music: None.'
    base=json.loads((ROOT/'h3.json').read_text())
    g={i:base[i] for i in ['127','128','119','120','123','124','161','92','165']}
    g['165']['inputs']['image']=pic
    g['92']['inputs'].update(filename_prefix='FURU_Animation/cuts/'+key,video=['14',0])
    g.update({
     '6':node('MiniMaxH3ImageToVideo',clip=['128',0],vae=['119',0],prompt=prompt,width=width,height=height,length=length,first_frame=['165',0]),
     '7':node('BasicGuider',model=['161',0],conditioning=['6',0]),
     '8':node('RandomNoise',noise_seed=s['seed']),
     '11':node('SamplerCustomAdvanced',noise=['8',0],guider=['7',0],sampler=['123',0],sigmas=['124',0],latent_image=['17',0]),
     '12':node('VAEDecode',samples=['11',0],vae=['119',0]),
     '14':node('CreateVideo',images=['12',0],fps=24,audio=['17',1]),
     '16':node('LoadAudio',audio=sound),
     '17':node('VRGDG_MiniMaxH3AudioDrive',av_latent=['6',1],source_audio=['16',0],audio_vae=['120',0])})
    if action:
        g['11']['inputs']['latent_image']=['6',1]
        del g['14']['inputs']['audio'],g['16'],g['17'],g['120']
    return key,g,(pic,data)
