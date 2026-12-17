"""Render settings. Fields are validated by Studio before generation."""
import re
DEFAULTS={"voiceGain":100,"voiceRate":100,"musicGain":64,"fadeIn":0,"fadeOut":1.4,"bpm":118,"musicSeed":13579,"musicLength":32,"captionSize":43,"captionColor":"#ffffff","captionBorder":3,"captionMargin":36,"captionPosition":"bottom","captionChars":24,"captionLead":0.07,"captionTail":0.13,"titleSize":60,"titleColor":"#fffbe7","creditSide":"left","creditTime":3.7,"authorSize":36,"authorColor":"#ffde83","markSize":25,"markTime":2.15,"markColor":"#ffffff","markSide":"right","crf":17,"audioKbps":"192","preset":"fast"}
def options(p):
    return {**DEFAULTS,**p.get('finish',{})}
def color(rgb):
    if not re.fullmatch(r'#[a-fA-F0-9]{6}',rgb):raise ValueError('色の指定を確認してください')
    return (rgb[5:7]+rgb[3:5]+rgb[1:3]).upper()
def mix(o,length,cues=()):
    filt='volume='+str(o['musicGain']/100)
    if cues:
        levels=[]
        for start,value in cues:
            if not 0<=float(value)<=100:raise ValueError('カット別の劇伴音量を確認してください')
            if not levels or levels[-1][1]!=value:levels.append((float(start),float(value)))
        gain=str(levels[-1][1]/100)
        for (_,level),(end,_) in reversed(list(zip(levels,levels[1:]))):
            gain=f'if(lt(t,{end}),{level/100},{gain})'
        filt+=f",volume='{gain}':eval=frame"
    a,b=min(length,o['fadeIn']),min(length,o['fadeOut'])
    if a:filt+=f',afade=t=in:st=0:d={a}'
    if b:filt+=f',afade=t=out:st={max(0,length-b)}:d={b}'
    return '[1:a]'+filt+'[b];[0:a][b]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[m]'
