"""Build short transparent work-title overlays for Studio's 24 fps timelines."""
from functools import lru_cache
from math import ceil, floor
from pathlib import Path
import random
import subprocess
import unicodedata

from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageOps, UnidentifiedImageError


FPS = 24
PNG_MAX_BYTES = 8 * 1024 * 1024
PNG_MAX_PIXELS = 4 * 1024 * 1024
PNG_MAX_SIDE = 4096
TITLE_WHITE = (255, 254, 247, 255)
TEXT_EDGE = (31, 20, 34, 255)


def load_logo(path):
    """Only render a single PNG with visible artwork and actual transparency."""
    try:
        if path.is_symlink() or path.stat().st_size > PNG_MAX_BYTES:
            raise ValueError("題字ロゴは8 MiB以内の透過PNGを指定してください。")
        with Image.open(path) as source:
            if (source.format != "PNG" or source.mode != "RGBA" or source.n_frames != 1
                    or min(source.size) < 24 or max(source.size) > PNG_MAX_SIDE
                    or source.width*source.height > PNG_MAX_PIXELS):
                raise ValueError("題字ロゴは一辺4096px以内の透過RGBA PNGを指定してください。")
            alpha = source.getchannel("A")
            pixels=alpha.histogram()
            # Ignore near-invisible pixels at the edge when measuring usable artwork.
            bounds = alpha.point([255 if value >= 8 else 0 for value in range(256)]).getbbox()
            if (pixels[0] < source.width*source.height*.02 or sum(pixels[96:]) < 24
                    or bounds is None or bounds[2]-bounds[0] < 2 or bounds[3]-bounds[1] < 2):
                raise ValueError("文字が見える透明背景の題字ロゴを指定してください。")
            return source.crop(bounds)
    except (Image.DecompressionBombError, UnidentifiedImageError, OSError) as error:
        raise ValueError("登録した題字ロゴの透過PNGを開けません。") from error


def clean_text(text):
    """Match the timeline's existing plain-text title and credit policy."""
    return " ".join(str(text or "").translate(str.maketrans("", "", "\\{}")).split())


@lru_cache(maxsize=1)
def font_face():
    candidates = ["/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
                  "/mnt/c/Windows/Fonts/YuGothB.ttc"]
    for path in candidates:
        if Path(path).is_file():
            return path, 0
    try:
        probe = subprocess.run(
            ["fc-match", "-f", "%{file}\n%{index}\n", "Noto Sans CJK JP:style=Bold:lang=ja"],
            check=True, text=True, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=5,
        )
        path, index = probe.stdout.splitlines()[:2]
        return path, int(index)
    except (OSError, subprocess.SubprocessError, ValueError):

        raise ValueError("作品名を描画するための日本語フォントを確認できません。")


def face(size):
    path, index = font_face()
    return ImageFont.truetype(path, size=size, index=index)


def breaks(text):
    """Prefer word boundaries while allowing Japanese titles to wrap without spaces."""
    valid = [index for index in range(1, len(text))
             if not unicodedata.combining(text[index])
             and text[index] not in "、。！？）」』】〉》…ー"
             and text[index-1] not in "（「『【〈《"]
    word = [index for index in valid if text[index].isspace() or text[index-1].isspace()]
    if word:
        return word
    return valid


def split_lines(text, count):
    if count == 1 or len(text) < 2:
        return [text]
    possible = breaks(text)
    if not possible:
        return [text]
    first = min(possible, key=lambda index: abs(index-len(text)/count))
    return [text[:first].rstrip(), *split_lines(text[first:].lstrip(), count-1)]


def text_picture(text, area, preferred, rows, edge):
    """Fit actual glyph ink, protecting both very long and mixed-width titles."""
    if not text:
        raise ValueError("画面に表示する作品名を入力してください。")
    blank = Image.new("RGBA", (1, 1))
    brush = ImageDraw.Draw(blank)
    best = None
    for row_count in range(1, rows + 1):
        line = "\n".join(split_lines(text, row_count))
        lo, hi = 5, preferred
        while lo <= hi:
            size = (lo+hi)//2
            font = face(size)
            stroke = max(1, min(edge, size//16))
            spacing = max(2, size//8)
            box = brush.multiline_textbbox((0,0), line, font=font, stroke_width=stroke,
                                          spacing=spacing, align="center")
            box = (floor(box[0]),floor(box[1]),ceil(box[2]),ceil(box[3]))
            w, h = box[2]-box[0], box[3]-box[1]
            if w <= area[0] and h <= area[1]:
                if best is None or size > best[0]:
                    best = (size,line,font,stroke,spacing,box)
                lo = size+1
            else:
                hi = size-1
    if best is None:
        raise ValueError("収まるように作品名または作者名の長さを調整してください。")
    _, line, font, stroke, spacing, box = best
    picture = Image.new("RGBA", (box[2]-box[0],box[3]-box[1]))
    ImageDraw.Draw(picture).multiline_text((-box[0],-box[1]),line,font=font,fill=TITLE_WHITE,
                                           stroke_width=stroke,stroke_fill=TEXT_EDGE,
                                           spacing=spacing,align="center")
    return picture


def logo_colours(logo):
    """Sample the displayed art, excluding transparent and nearly black outline pixels."""
    sample=logo.copy()
    sample.thumbnail((144,96),Image.Resampling.LANCZOS)
    pixels=[(r,g,b) for r,g,b,a in sample.getdata()
            if a>=180 and max(r,g,b)>=86 and (max(r,g,b)-min(r,g,b)>=35)]
    if not pixels:
        return TITLE_WHITE,(222,220,213,255)
    swatches=Image.new("RGB",(len(pixels),1))
    swatches.putdata(pixels)
    quantized=swatches.quantize(colors=8)
    palette=quantized.getpalette()
    tones=[(count,tuple(palette[3*index:3*index+3])) for count,index in quantized.getcolors()]
    def luminance(tone):
        r,g,b=tone
        return .2126*r+.7152*g+.0722*b
    accent=max(tones,key=lambda item:item[0]**.5 * (
        max(item[1])-min(item[1])+.3*luminance(item[1])
    ))[1]
    highlight=max(tones,key=lambda item:luminance(item[1]))[1]
    ink=tuple(round(.62*a+.38*b) for a,b in zip(TITLE_WHITE[:3],highlight))
    return (*ink,255),(*accent,255)


def signature_picture(name, logo, width, height, limit):
    """Set a short byline with tracked glyphs and mirrored ink-rule accents."""
    vertical=height>width
    size=max(13,round(height*(.032 if vertical else .045)))
    label=face(size)
    measure=ImageDraw.Draw(Image.new("RGBA",(1,1)))
    # Leave complex scripts and long credits on the full, shaped text fitting path.
    short=len(name)<=16 and all(
        ch.isascii() or unicodedata.east_asian_width(ch) in {"W","F"} for ch in name
    )
    stroke=max(2,round(size*.064))
    stroke_width=max(2,round(size*.07))
    details=round(size*1.17)
    gap=round(size*.37)
    tracking=size*.11
    letter_width=sum(measure.textlength(char,font=label) for char in name)+tracking*max(0,len(name)-1)
    if not short or letter_width+2*(details+gap+stroke)>limit:
        return text_picture(name,(limit,round(height*.064)),max(12,round(height*(.023 if vertical else .032))),1,
                            max(2,round(height*.0025)))
    ink,accent=logo_colours(logo)
    bounds=measure.textbbox((0,0),name,font=label,stroke_width=stroke)
    content=ceil(letter_width)+stroke*2
    pic=Image.new("RGBA",(content+2*(details+gap+stroke_width),ceil(bounds[3]-bounds[1])+stroke))
    brush=ImageDraw.Draw(pic)
    x=(pic.width-content)/2+stroke
    y=stroke/2-bounds[1]
    for char in name:
        brush.text((x,y),char,font=label,fill=ink,stroke_width=stroke,stroke_fill=TEXT_EDGE)
        x+=brush.textlength(char,font=label)+tracking
    cy=round(pic.height*.53)
    for right in (False,True):
        def mirror(u):
            return pic.width-1-u if right else u
        rule=[(mirror(stroke_width),cy),(mirror(details//3),cy-stroke_width),
              (mirror(details),cy-stroke_width),(mirror(details-stroke_width),cy+stroke_width),
              (mirror(details//4),cy+stroke_width)]
        brush.polygon(rule,fill=accent,outline=TEXT_EDGE,width=max(1,stroke_width//2))
    return pic


def title_pictures(size, title, author, logo=None):
    """Choose an upper-middle screen zone, clear of the lyric and end mark zones."""
    width, height = size
    vertical = height > width
    max_w = round(width * (.84 if vertical else .79))
    max_h = round(height * (.23 if vertical else .40))
    if logo is None:
        max_type = round(height * (.052 if vertical else .115))
        title = text_picture(clean_text(title), (max_w,max_h), max_type, 3 if vertical else 2,
                             max(2,round(height*.004)))
    else:
        title = ImageOps.contain(logo, (max_w,max_h), Image.Resampling.LANCZOS)
    label = clean_text(author)
    limit=min(max_w,round(width*.70))
    author=None
    if label:
        if logo is not None:
            author=signature_picture(label,title,width,height,limit)
        else:
            author=text_picture(label,(limit,round(height*.064)),max(12,round(height*(.023 if vertical else .032))),1,
                                max(2,round(height*.0025)))
    spacing = round(height * .013) if author is not None else 0
    group_height = title.height + spacing + (author.height if author else 0)
    centre = height*(.25 if vertical else .292)
    title_y = round(centre-group_height/2)
    # A cropped canvas keeps the alpha stream small while giving fragments room to move.
    margin = max(12,round(height*.065))
    left = max(0,((width-max(title.width,author.width if author else 0))//2-margin)//2*2)
    top = max(0,(title_y-margin)//2*2)
    right = width-left
    bottom = min(height,((title_y+group_height+margin+1)//2)*2)
    canvas = (right-left,bottom-top)
    anchor = ((width-title.width)//2-left,title_y-top)
    byline = ((width-author.width)//2-left,title_y+title.height+spacing-top) if author else None
    return title, author, canvas, anchor, byline, (left,top)


def fragments(picture):
    """Partition the original pixels into deterministic irregular shards."""
    randomizer = random.Random(309)
    width,height = picture.size
    columns = min(13,max(4,round((width/height)**.5*5)))
    rows = min(7,max(3,round(columns*height/width)))
    xs = [round(width*i/columns) for i in range(columns+1)]
    ys = [round(height*i/rows) for i in range(rows+1)]
    for row in range(rows):
        for column in range(columns):
            x,y = xs[column],ys[row]
            w,h = xs[column+1]-x,ys[row+1]-y
            if w<1 or h<1:
                continue
            region = picture.crop((x,y,x+w,y+h))
            if region.getbbox() is None:
                continue
            corners = [(0,0),(w-1,0),(w-1,h-1),(0,h-1)]
            if (row+column)%2:
                corners = corners[1:]+corners[:1]
            for indices in ((0,1,2),(0,2,3)):
                mask = Image.new("L", (w,h))
                ImageDraw.Draw(mask).polygon([corners[i] for i in indices], fill=255)
                shard = region.copy()
                shard.putalpha(ImageChops.multiply(mask, region.getchannel("A")))
                if shard.getbbox() is None:
                    continue
                center = (x+w/2,y+h/2)
                dx = (center[0]/width-.5)*width*.20 + randomizer.uniform(-w,w)*.7
                dy = (center[1]/height-.5)*height*.48 + randomizer.uniform(-h,h)*1.12
                yield shard, center, (dx,dy), randomizer.uniform(-40,40), randomizer.uniform(0,.20)


def opacity(picture, alpha):
    filtered = picture.copy()
    filtered.putalpha(picture.getchannel("A").point([round(i*alpha) for i in range(256)]))
    return filtered


def entering(title, author, size, position, byline, effect, count):
    """Return cropped RGBA frames with an exactly reconstructed final still."""
    still = Image.new("RGBA",size)
    still.alpha_composite(title,position)
    if author:
        still.alpha_composite(author,byline)
    limit = 15 if effect=="assemble" else 6
    transition = min(limit,max(1,count//2))
    leave=min(6,max(0,(count-transition)//3)) if effect=="fade" else 0
    pieces = tuple(fragments(title)) if effect=="assemble" and transition>1 else ()
    for i in range(count):
        if effect=="none" or (i>=transition-1 and i<count-leave):
            yield still
            continue
        if effect=="fade":
            gain=min(1,(i+1)/transition,(count-i)/(leave+1) if leave else 1)
            yield opacity(still,gain)
            continue
        progress=i/max(1,transition-1)
        result=Image.new("RGBA",size)
        for shard,center,travel,spin,delay in pieces:
            phase=max(0,(progress-delay)/(1-delay))
            remaining=(1-phase)**2
            scale=1-.51*remaining
            scaled=shard.resize((max(1,round(shard.width*scale)),max(1,round(shard.height*scale))),
                                Image.Resampling.BICUBIC)
            rotated=scaled.rotate(spin*remaining,resample=Image.Resampling.BICUBIC,expand=True)
            x=round(position[0]+center[0]+travel[0]*remaining-rotated.width/2)
            y=round(position[1]+center[1]+travel[1]*remaining-rotated.height/2)
            result.alpha_composite(rotated,(x,y))
        if author and progress>.50:
            result.alpha_composite(opacity(author,min(1,(progress-.50)*2.6)),byline)
        yield result


def write_overlay(path, pictures, effect, frames):
    title, author, size, position, byline, _ = pictures
    tokens = ["ffmpeg","-nostdin","-loglevel","error","-n","-f","rawvideo","-pixel_format","rgba",
              "-video_size",f"{size[0]}x{size[1]}","-framerate",str(FPS),"-i","pipe:0",
              "-an","-c:v","qtrle","-pix_fmt","argb","-threads","1",str(path)]
    with subprocess.Popen(tokens,stdin=subprocess.PIPE,stderr=subprocess.PIPE) as encoder:
        try:
            for frame in entering(title,author,size,position,byline,effect,frames):
                encoder.stdin.write(frame.tobytes())
        except BrokenPipeError:
            pass
        finally:
            try:
                encoder.stdin.close()
            except BrokenPipeError:
                pass
        errors = encoder.stderr.read()
        if encoder.wait():
            diagnostic = errors.decode("utf-8",errors="replace").strip()
            raise ValueError("作品名の透過合成を準備できませんでした。 "+diagnostic[:120])


def overlay_filters(directory, cues, size, title, author, logo, effect, first_input):
    """Shift alpha footage to each half-open cue without extending the main movie."""
    if effect not in {"assemble","fade","none"}:
        raise ValueError("題字の表示演出を確認してください。")
    pictures=title_pictures(size,title,author,logo)
    x,y=pictures[-1]
    files, inputs = {}, []
    graph = [f"[0:v]setpts=N/({FPS}*TB)[base]"]
    before="base"
    for index,cue in enumerate(cues):
        start,end=cue["start"],cue["end"]
        if type(start) is not int or type(end) is not int or not 0 <= start < end:
            raise ValueError("作品名を表示するフレーム範囲を確認してください。")
        span=end-start
        if span not in files:
            path=directory/f"title-{span}.mov"
            write_overlay(path,pictures,effect,span)
            files[span]=path
        inputs.extend(("-i",files[span]))
        graph.append(f"[{first_input+index}:v]setpts=PTS-STARTPTS+{start}/{FPS}/TB[title{index}]")
        after=f"mix{index}"
        graph.append(f"[{before}][title{index}]overlay=x={x}:y={y}:eof_action=repeat:repeatlast=1:"
                     f"enable='gte(t,({start}-.5)/{FPS})*lt(t,({end}-.5)/{FPS})'[{after}]")
        before=after
    return inputs,graph,before
