"""Stereo ambience, transient cues and dialogue perspective for short scenes."""
import subprocess
import wave
import numpy as np

RATE=48000

def soundtrack(s,wav,seconds,offset,gain,path):
    n=round(seconds*RATE)
    buf=np.zeros((n,2),dtype=np.float32)
    rng=np.random.default_rng(s.get('seed',0))
    if wav:
        raw=subprocess.check_output(['ffmpeg','-nostdin','-v','error','-i',str(wav),'-ar',str(RATE),'-ac','1','-f','f32le','-'])
        a=np.frombuffer(raw,dtype='<f4')*gain
        mode=s.get('voiceSpace','dry')
        def add(signal,delay,l,r):
            start=round((offset+delay)*RATE)
            m=min(n-start,len(signal))
            if m>0:buf[start:start+m]+=signal[:m,None]*np.array([l,r])
        if mode=='pa':
            thin=np.convolve(a,np.ones(9)/9,mode='same')-np.convolve(a,np.ones(95)/95,mode='same')
            thin=np.tanh(thin*2)*.78
            add(thin,0,.86,1);add(thin,.058,.23,.12);add(thin,.11,.09,.16)
        elif mode in ('drain','surround'):
            wet=np.convolve(a,np.ones(6)/6,mode='same')
            add(a,0,.9,.85)
            for j in range(12):
                level=.21*np.exp(-j/5)
                pan=(-1)**j*.72
                add(wet,.023+j*.014,level*(1+pan),level*(1-pan))
        else:add(a,0,1,1)
    def noise(m,span):
        a=rng.standard_normal(m+span-1)
        return np.convolve(a,np.ones(span)/np.sqrt(span),mode='valid')
    if s.get('seEnabled',True) and s.get('ambience')=='rain':
        dry=buf.copy()
        for c in range(2):
            buf[:,c]+=.006*noise(n,8)+.004*noise(n,37)+.002*noise(n,2)
            for start in rng.integers(0,n,max(1,int(seconds*21))):
                t=np.arange(min(n-start,3000))/RATE
                buf[start:start+len(t),c]+=.009*np.sin(6.283*(rng.uniform(850,4200)*t+2500*t*t))*np.exp(-t*84)
        # Apply ambient gain independently of dialogue.
        buf[:]=dry+(buf-dry)*(s.get("ambienceLevel",100)/100)
    from effects import foley
    buf+=foley(s,seconds,rng)
    fade=min(n//2,480)
    buf[:fade]*=np.linspace(0,1,fade)[:,None]
    buf[-fade:]*=np.linspace(1,0,fade)[:,None]
    with wave.open(str(path),'wb') as out:
        out.setparams((2,2,RATE,0,'NONE',''))
        out.writeframes((np.clip(buf,-.985,.985)*32767).astype('<i2').tobytes())
