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
    """Render editorial typography in the same frame space as the subtitles."""
    role = shot['pvCard']
    accent = {'hook': 'F4D181', 'bridge': 'D0DEBC', 'end': '9BEFFF'}[role]
    rect, _ = layout(path, timestamp(0), timestamp(length))
    rect(0, 0, 1280, 720, '211910')
    rect(42, 37, 1196, 2, '554338')
    rect(42, 681, 1196, 2, '554338')
    rect(77, 232, 7, 244, accent)
    rect(97, 80, 112, 4, accent)

    def row(line, y, base_size, color, start=0.0):
        line = clean(line)
        if not line or start >= length:
            return
        units = sum(1 if unicodedata.east_asian_width(c) in 'WFA' else .63 for c in line)
        size = min(base_size, 1040/max(units, 1))
        tags = rf'\an7\move(80,{y},110,{y},0,320)\fad(150,140)\fs{size:.2f}\b1\bord0\shad0\1c&H{color}&'
        with path.open('a', encoding='utf8') as output:
            output.write(f'Dialogue: 3,{timestamp(start)},{timestamp(length)},Dialogue,,0,0,0,,{{{tags}}}{line}\n')

    if role == 'end':
        row('次回', 179, 36, accent)
        if project.get('showTitle', True):
            row(project.get('title'), 262, 83, 'FFF9ED', .13)
        if project.get('showAuthor', True):
            row(project.get('author'), 401, 36, accent, .25)
    else:
        row('予告編' if role == 'hook' else '作品PV', 179, 30, accent)
        row(shot.get('screenText'), 270, 72, 'FFF9ED', .14)


def cover(d, p, movie, ff, subtitle, root, w, h):
    ass = d/'cover.ass'
    subtitle(ass, '', 0, 1)
    rect, text = layout(ass, '0:00:00.00', '0:00:02.00')
    title = clean(p.get('title')) if p.get('showTitle', True) else ''
    author = clean(p.get('author')) if p.get('showAuthor', True) else ''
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
