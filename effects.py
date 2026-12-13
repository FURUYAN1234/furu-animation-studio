"""Original stereo Foley synthesized locally, no sample downloads or service calls."""
import numpy as np
RATE=48000
KINDS=('steps','wheels','splash','gate','clang','cough','thud','switch','glass','grate','relay','rush','drop','heartbeat','paper','bell','door','wind','creak')
def cues(s,seconds):
    if s.get('seEnabled',True) is False:return []
    if 'events' in s:
        return s['events']
    out=[]
    for k in s.get('fx',[]):
        times={'steps':np.arange(.22,seconds,.41),'wheels':[.08],'gate':[seconds*.48],'cough':[.23]}.get(k,[.1 if k=='switch' else seconds*.36])
        for t in times:out.append(dict(kind=k,at=float(t)))
    return out

def foley(s,seconds,rng):
    n=round(seconds*RATE)
    buf=np.zeros((n,2),dtype=np.float32)
    for evt in cues(s,seconds):
        kind=evt['kind'];at=evt['at'] if 'at' in evt else evt['percent']*seconds/100;gain=evt.get('gain',100);pan=evt.get('pan',0)
        if kind not in KINDS or not 0<=at<seconds or not 0<=gain<=200 or not -100<=pan<=100:
            raise ValueError('効果音の種類、開始秒、音量、左右を確認してください')
        length=min(n-round(at*RATE),int(2.4*RATE))
        if length<1:continue
        x=np.zeros(length)
        def burst(pos,duration,amp,attack,decay,span=0,hz=0,bend=0):
            i=round(pos*RATE);m=min(round(duration*RATE),length-i)
            if m<=0:return
            t=np.arange(m)/RATE
            env=np.minimum(1,t/max(.0001,attack))*np.exp(-decay*t)
            if span:
                a=rng.standard_normal(m+span-1).cumsum()
                a[span:]-=a[:-span]
                a=a[span-1:]/np.sqrt(span)
            else:
                a=np.sin(2*np.pi*(hz*t+bend*t*t))
            x[i:i+m]+=amp*env*a*np.minimum(1,(m-np.arange(m))/240)
        def metal(pos,f,level,tail):
            burst(pos,.095,.072*level,.001,58,4)
            for ratio,power in [(1,1),(1.58,.71),(2.37,.62),(3.85,.47),(6.73,.28),(9.1,.17)]:
                burst(pos,1.6,.053*power*level,.001,tail+ratio*.55,hz=f*ratio)
        def water(pos,level):
            for j in range(20):
                p=pos+rng.uniform(0,.21)
                burst(p,.48,rng.uniform(.006,.023)*level,.006,rng.uniform(10,33),int(rng.integers(2,37)))
                burst(p,.14,.009*level,.003,33,hz=rng.uniform(420,2800),bend=rng.uniform(160,2400))
            burst(pos,.7,.052*level,.015,7,57)
            burst(pos+.025,.65,.036*level,.045,7,4)
        if kind in ('steps','thud','door','heartbeat','gate','glass'):
            for j in range(2):
                burst(j*(.18 if kind=='heartbeat' else .06),.45,(.18 if not j else .09),.003,17,hz=rng.uniform(77,106),bend=-68)
                if kind!='heartbeat':burst(j*.066,.28,.086/(1+j),.002,26,49)
            if kind=='steps':
                burst(.02,.28,.042,.003,18,7)
                if s.get('ambience')=='rain':water(.02,.68)
            if kind=='door':burst(.09,.55,.042,.01,10,80)
        if kind=='splash':water(0,1.6)
        if kind in ('clang','gate','grate','glass'):
            metal(0,368 if kind=='glass' else 146,1.3,4)
            if kind=='glass':
                metal(.033,738,.58,8);burst(.01,.6,.04,.004,8,hz=283)
            elif kind!='clang':
                for j in range(6):metal(.03+j*.071,168+6*j,.54/(1+.18*j),10)
                metal(.46,97,1,5)
                burst(.015,.44,.052,.065,4,13)
        elif kind=='wheels':
            burst(0,1.9,.047,.09,1.1,68)
            for j in range(15):
                pos=j*.083+.0018*j*j
                burst(pos,.108,.046,.002,37,21)
                metal(pos,247+rng.uniform(-14,14),.25,24)
            burst(.18,1.23,.022,.15,2,hz=772,bend=-121)
        elif kind in ('switch','relay'):
            metal(0,319,.92,60);metal(.055,235,.6,48)
            if kind=='relay':
                burst(.022,.27,.04,.001,15,3);burst(.066,.32,.022,.003,10,hz=980)
        elif kind=='drop':burst(0,.37,.052,.003,21,hz=740,bend=2900)
        elif kind=='bell':metal(0,881,.68,1.9)
        elif kind=='creak':
            for j in range(9):metal(j*.046,214+j*9,.35,19)
        elif kind in ('wind','rush','paper','cough'):
            for j in range(2):
                fast=kind in ('paper','cough')
                burst(j*(.19 if fast else .33),.58 if fast else 2,.075,.023 if fast else .24,9 if fast else 2,{'paper':3,'wind':140,'rush':37,'cough':17}[kind])
                if kind=='cough':burst(j*.19,.28,.072,.01,13,hz=146,bend=-84)
        angle=(pan+100)*np.pi/400
        dst=round(at*RATE)
        buf[dst:dst+length]+=x[:,None]*np.array([np.cos(angle),np.sin(angle)])*(gain/100)
    return buf
