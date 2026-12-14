"""Video graphics in the same 1280 x 720 ASS coordinate space as dialogue."""
import re
import unicodedata


def clean(value):
    return ' '.join(re.sub(r'[\\{}]+', '', value or '').split())


def layout(path, start, end):
    def event(layer, style, content):
        with path.open('a', encoding='utf8') as fp:
            fp.write(f'Dialogue: {layer},{start},{end},Dialogue,,0,0,0,,{{{style}}}{content}\n')

    def rect(x, y, w, h, color, alpha='00'):
        style = rf'\an7\pos({x},{y})\p1\bord0\shad0\1c&H{color}&\1a&H{alpha}&'
        event(2, style, f'm 0 0 l {w} 0 {w} {h} 0 {h} 0 0')

    def text(value, x, y, size, width, color, stroke=0):
        value = clean(value)
        if not value:
            return
        units = sum(1 if unicodedata.east_asian_width(c) in 'WFA' else .74 for c in value)
        size = min(size, width/max(units, 1))
        style = rf'\an7\pos({x},{y})\fs{size:.2f}\bord{stroke}\shad0\1c&H{color}&\3c&H271812&'
        event(3, style, value)
    return rect, text


def message(ass, shot, length, at, timestamp):
    lines = [clean(x) for x in shot.get('screenText', '').splitlines() if clean(x)][:2]
    if not lines:
        return
    top = 158 if at < 3.7 else 62
    start = 0 if len(lines) == 1 else min(length*.2, .42)
    rect, text = layout(ass, timestamp(start), timestamp(length))
    if len(lines) == 1:
        # Single captions have no heading. Keep short Japanese time/place labels
        # vertical, and preserve horizontal writing for Latin text and punctuation.
        value = lines[0]
        vertical = len(value) <= 8 and bool(re.fullmatch(r'[一-鿿々〇ぁ-ゖァ-ヺ]+', value))
        count = len(value) if vertical else 1
        step = 51 if count <= 4 else 43
        units = sum(1 if unicodedata.east_asian_width(c) in 'WFA' else .74 for c in value)
        size = step+5 if vertical else min(45, 860/max(1, units))
        width = 88 if vertical else max(86, round(units*size)+40)
        height = count*step+38 if vertical else 80
        left = 46
        rect(left, top, width, height, '241D19')
        rect(left+2, top+2, width-4, height-4, 'ECF7FF')
        rows = list(value) if vertical else [value]
        with ass.open('a', encoding='utf8') as fp:
            for i, row in enumerate(rows):
                y = top+height/2+(i-(count-1)/2)*step
                style = rf'{{\an5\pos({left+width/2:.1f},{y:.1f})\fnNoto Serif CJK JP\fs{size:.2f}\bord0\shad0\1c&H201913&}}'
                fp.write(f'Dialogue: 3,{timestamp(0)},{timestamp(length)},Dialogue,,0,0,0,,{style}{row}\n')
        return
    rect(43, top+6, 443, 123, '241610', '68')
    rect(38, top, 443, 123, 'FFFFFF')
    rect(38, top, 443, 46, '78491C')
    rect(38, top, 8, 46, '56D8FD')
    if len(lines) > 1:
        text(lines[0], 61, top+6, 31, 398, 'FFFFFF')
    text(lines[-1], 59, top+56, 43, 403, '3F2416')


def preview_card(path, shot, project, length, timestamp):
    """Draw a trailer's lettering directly over its footage."""
    overlay=shot.get('pvOverlay') or {}
    end=shot.get('pvCard')=='end' or overlay.get('role')=='end'
    treatment=overlay.get('treatment','quiet')
    palette={
        'noir':('Noto Serif CJK JP','EBF5F8','BDE6EB','1A0B06','4C2BDA'),
        'kinetic':('Noto Sans CJK JP','EDF9FF','6AE9FF','331427','B506FA'),
        'quiet':('Noto Serif CJK JP','F2F4F8','B8DCD9','28221C','CEE1BF'),
    }
    face,white,accent,edge,glow=palette[treatment]
    position=overlay.get('position','left')
    x,align=(1195,3) if position=='right' else (85,1)
    y=185 if position=='upper' else 630
    if end:x,y,align=640,380,5
    tilt=-3 if treatment=='kinetic' else 0

    def row(value,x,y,size,color,start,finish,tracking=1):
        line=clean(value)
        if not line or start>=finish:return
        units=sum(1 if unicodedata.east_asian_width(c) in 'WFA' else .66 for c in line)
        size=min(size,1120/max(1,units))
        slide=24 if align==3 else -24
        coords=rf'\move({x+slide},{y+11},{x},{y},0,310)'
        common=rf'\an{align}{coords}\fn{face}\fscx102\b1\fs{size:.1f}\fsp{tracking}\frz{tilt}\fad(210,160)'
        shadow=common+rf'\bord7\shad0\blur5\1a&HFF&\3a&H75&\3c&H{glow}&'
        lettering=common+rf'\bord2.2\shad1.5\blur.25\1c&H{color}&\3c&H{edge}&'
        with path.open('a',encoding='utf8') as output:
            for layer,tags in [(3,shadow),(4,lettering)]:
                output.write(f'Dialogue: {layer},{timestamp(start)},{timestamp(finish)},Dialogue,,0,0,0,,{{{tags}}}{line}\n')

    if end:
        headline=shot.get('screenText')
        if not shot.get('pvLetteringImage'):
            row(headline,640,231,43,accent,.12,length,2)
        if project.get('showTitle',True) and not shot.get('pvLogoImage'):
            row(project.get('title'),640,378,99,white,.38,length,1.5)
        if project.get('showAuthor') is True:
            row(project.get('author'),640,539 if shot.get('pvLogoImage') else 485,29,accent,.66,length,1)
    elif not shot.get('pvLetteringImage'):
        row(shot.get('screenText'),x,y,69,white,min(.32,length*.11),max(.5,length-.23),2.25)


def cover(d, p, movie, ff, subtitle, root, w, h):
    ass = d/'cover.ass'
    subtitle(ass, '', 0, 1)
    rect, text = layout(ass, '0:00:00.00', '0:00:02.00')
    title = clean(p.get('title')) if p.get('showTitle', True) else ''
    author = clean(p.get('author')) if p.get('showAuthor') is True else ''
    if title:
        text(title, 38, 27, 76, 810, 'F3FCFF', 5)
    if author:
        text(author, 43, 112 if title else 30, 43, 780, '6BE2FF', 3)
    if p.get('showFooter', True):
        rows = [clean(p.get(k)) for k in ['footer1', 'footer2']]
        rows = [line for line in rows if line]
        if rows:
            y = 720 - 24 - 36*len(rows)
            rect(0, y, 1280, 720-y, 'FFFFFF')
            rect(0, y, 1280, 4, '78491C')
            for i, line in enumerate(rows):
                text(line, 38, y+10+i*36, 30, 1200, '302118' if not i else '78491C')
    chain = f'scale={w}:{h}:force_original_aspect_ratio=increase:flags=lanczos,crop={w}:{h},setsar=1,ass={ass.relative_to(root)}'
    ff('-i', movie, '-vf', chain, '-frames:v', 1, '-threads', 2, d/'thumbnail.png')
