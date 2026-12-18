"""Offline video handoff. Only approved fields and decoded video frames leave the project."""
import json
import math
import re
import shutil
import subprocess
import sys
import uuid
from pathlib import Path
from typing import NamedTuple

VIDEO = '01_動画'
PROMPTS = '02_プロンプト'
IMAGES = '03_参照画像'
SENSITIVE = re.compile(r'(?i)https?://|(?:api.?key|authorization|bearer|password|access.?token)\b|sk-[a-z0-9_-]{10,}|AIza[\w-]{12,}|gh[pousr]_|github_pat_|data:\w+/|[a-z]:[\\/]|/(?:home|users|mnt)/|\\\\')

def plain(text):
    if not isinstance(text,str) or SENSITIVE.search(text):
        return ''
    return ' '.join(text.split())[:480]

def info(movie):
    result=subprocess.run(['ffprobe','-v','error','-protocol_whitelist','file','-select_streams','v:0',
        '-show_entries','stream=width,height,duration,nb_frames,avg_frame_rate','-of','json',str(movie)],
        capture_output=True,check=True,timeout=45)
    v=json.loads(result.stdout)['streams'][0]
    n=int(v['nb_frames'])
    duration=float(v['duration'])
    if not 0 < duration <= 3600 or n<1 or not 0<v['width']*v['height']<=33554432:
        raise ValueError('unsupported movie')
    return v,n,duration

def scene_info(folder):
    for name in ('three.json','mv.json','project.json'):
        f=folder/name
        if f.is_file() and not f.is_symlink() and f.stat().st_size<16000000:
            project=json.loads(f.read_text('utf8'))
            timeline=folder/'timeline.json'
            if name=='project.json' and timeline.is_file() and not timeline.is_symlink():
                project['_clock']=json.loads(timeline.read_text('utf8'))
            if name=='mv.json' and re.fullmatch(r'[a-f0-9-]{36}',str(project.get('song'))):
                bank=folder.parent/'mv-assets'
                score=bank/(project['song']+'.score.json')
                if not bank.is_symlink() and score.is_file() and not score.is_symlink() and score.stat().st_size<50000:
                    project['_score']=json.loads(score.read_text('utf8'))
                offset=0
                for cut in project.get('cuts',[]):
                    asset=cut.get('asset')
                    end=offset+cut.get('frames',0)
                    if not bank.is_symlink() and re.fullmatch(r'[a-f0-9-]{36}',str(asset)):
                        sync=bank/(asset+'.singing.json')
                        if sync.is_file() and not sync.is_symlink() and sync.stat().st_size<50000:
                            data=json.loads(sync.read_text('utf8'))
                            if data.get('song')==project['song'] and plain(data.get('singer')):
                                project.setdefault('_singers',[]).append((offset/24,end/24,plain(data['singer'])))
                    offset=end
            return project
    return {}

def direction(project,seconds):
    lines=[]
    for k in ('actorMotion','worldMotion','cameraWork'):
        s=literal(project.get(k))
        if s:lines.append(s)
    cuts=project.get('cuts') or project.get('shots') or []
    clock=0
    for i,cut in enumerate(cuts):
        label=literal(cut.get('label'))
        subject=literal(cut.get('actor')) or literal(cut.get('subject'))
        move=literal(cut.get('motionAction')) or literal(cut.get('action'))
        camera=literal(cut.get('camera'))
        if not move and not camera:
            move='Match the main action to the attached reference. Keep its direction through the cut and let secondary motion trail the subject.'
        size=cut.get('frames')
        timing=project.get('_clock') or []
        if isinstance(size,int) and size>0:
            stamp=f'{clock/24:.2f}–{(clock+size)/24:.2f}s'
            clock+=size
        elif i<len(timing):
            start=timing[i]['start']
            stamp=f"{start:.2f}–{start+timing[i]['seconds']:.2f}s"
        else:
            stamp=''
        for value in (move,subject,label,camera):
            if value:
                lines.append(f'{stamp}  {value}'.strip())
    keys=project.get('keys') or []
    if keys:
        for i in sorted(set(round((len(keys)-1)*k/7) for k in range(8))):
            k=keys[i]
            eye=k['eye']; aim=k['target']
            yaw=math.degrees(math.atan2(eye[0]-aim[0],eye[2]-aim[2]))
            elevation=math.degrees(math.atan2(eye[1]-aim[1],math.hypot(eye[0]-aim[0],eye[2]-aim[2])))
            lines.append(f"{int(k['frame'])/24:.2f}s  view azimuth {yaw:.0f}°, elevation {elevation:.0f}°, vertical FOV {float(k.get('fov',42)):.0f}°, roll {float(k.get('roll',0)):.0f}°")
    if not lines:
        lines.append('Keep the main subject recognizable. Build on the opening pose with a natural change of gaze and posture. Let nearby objects shift faster than the distant background as the camera moves.')
    return lines

def literal(value):
    if not isinstance(value,str) or SENSITIVE.search(value):
        return ''
    return value.strip()

class Profile(NamedTuple):
    name: str
    seconds: int
    opening: str
    audio: bool = False
    music: bool = False
    lyrics: bool = False
    lettering: bool = False
    limit: int = 0
    output: str = 'video'

# Features apply to the image-and-text modes named in the usage guide.
PROFILES=(
 Profile('00-Common',8,'Animate the attached image. Keep the subject and setting recognizable as the action unfolds.'),
 Profile('01-Muse-Video',30,'Animate @Image1 as the opening frame. Keep the character design and setting consistent through the action.',audio=True,music=True,lyrics=True,lettering=True),
 Profile('02-Kling',30,'Animate the attached image. Keep the physical action and the depth between foreground and background readable.',audio=True,music=True,lettering=True),
 Profile('03-Runway',10,'The subject and environment retain the appearance of the input image as the action develops.',limit=1000),
 Profile('04-Veo',8,'Begin with the attached frame. Follow the action and its visible physical consequences in one cohesive scene.',audio=True),
 Profile('05-Seedance',30,'Animate the person and environment in Image 1. Preserve their positions and scale as the action develops.',audio=True,music=True,lyrics=True),
 Profile('06-Luma',5,'The opening image comes to life in a fluid shot. Foreground and background keep their spatial relationships.'),
 Profile('07-Pika',10,'Animate between the selected start and end frames in order. Keep the same subjects, scale, and screen direction between frames.'),
 Profile('08-Hailuo',6,'Start from the opening image. Preserve the subject and follow the action into a readable final pose.',limit=2000),
 Profile('09-Wan',45,'Animate the attached frame. Keep the subject design, setting, and screen direction stable through the action.',audio=True,music=True,lyrics=True),
 Profile('10-MiniMax-H3',15,'For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.',audio=True,music=True,lyrics=True,lettering=True),
 Profile('12-Gemini-Omni',10,'Create a video that begins with the attached image. Follow the subject through the action and hold the final pose briefly.',audio=True),
 Profile('13-Grok-Imagine',15,'Animate from the attached image. Follow one physical action with natural weight and follow-through.',audio=True),
 Profile('14-Adobe-Firefly',5,'Start in the attached composition. Animate the subject with smooth motion into a readable final pose.'),
 Profile('15-PixVerse',60,'Start in the attached composition. Follow the action in order while preserving the subject and the setting.',audio=True),
 Profile('16-Vidu',16,'Animate from this frame. Preserve the subject and spatial relationships as the viewpoint changes.',audio=True,music=True),
 Profile('17-LTX',20,'The attached image becomes a continuous moving scene. Foreground motion and depth remain coherent throughout the action.',audio=True,music=True)
)

HELP_FILE='最初に読む_貼り付け方.txt'
PASTE="""実際に貼り付けるときの手順

1. 下の一覧で対象のモデルと生成モードを確認します。同じサービスでも、世代・プラン・モードによって条件が変わります。
2. 対応する「画像から動画」を選びます。普通は冒頭のPNGを1枚添付します。文字や遮りが目立つときはその場面が分かる画像を選び直します。Pikaframesでは開始から終了の順に画像を並べます。
3. 対応するTXTを一つ開き、本文だけをプロンプト欄へ貼ります。元の動画や音源は添付しません。
4. 秒数と縦横比は生成先の画面で設定します。音の指示があるときは対応するモデルで音声生成を有効にします。長い作品は冒頭のクリップ用の文になります。続きは対応する場面の画像を選び、同じ書き方でカットごとに作ります。台詞と歌詞は最後まで発声できる秒数を選びます。
5. まず短いクリップで、人物、衣装、持ち物、カメラの動き、発声や文字の有無を再生して確認します。

モデル別の注意点
以下の番号はファイル名の先頭2桁です。案内文は貼り付けません。"""
GUIDANCE="""出力は動画生成サービス16本と共通1本です。入力は文章と参照画像です。
00 共通　一覧にない動画ツールの「画像から動画」で使う映像指示。
01 Meta AI Muse Video 2　開始画像を@Image1として使います。4～30秒のうち画面で選べる尺を設定します。元の歌唱言語・曲調・歌い手を示します。歌い手が映る場面や歌詞字幕付きの作品では、歌詞を歌い方の参考として添えます。日本語の歌詞が一字一句再現されるかは出力を確認してください。
02 Kling VIDEO 4.0　画像から動画、音声や字幕の指定は対応するモードを選択。
03 Runway Gen-4.5　画像1枚、2～10秒。動きの指示を1000文字以内に収めています。
04 Veo 3.1　最初の画像、4・6・8秒。対応するモードでは台詞と環境音を指定。
05 Seedance 2.5　画像から動画。対応モードでは台詞・環境音と曲の希望を指定。
06 Luma Ray3.14　画像1枚から5秒の映像。
07 Pika 2.5 Pikaframes　画像2～5枚を時系列で指定。5枚は720p。画像が1枚なら通常の画像から動画で00を使用。
08 Hailuo 2.3　画像1枚から6秒の映像。冒頭の演出を2000文字以内に収めています。
09 HappyWan　画像から動画。対応モードでは台詞・環境音と曲の希望を指定。
10 MiniMax H3　I2VAの先頭画像1枚、4～15秒。発話や歌唱は画像と文章から生成する指定です。
11 欠番。
12 Gemini Omni 1.2　Geminiでは「動画を作成」、FlowではOmni Flash 1.2を選択。尺は画面の選択肢を使用。
13 Grok Imagine 1.5　先頭画像1枚。音が必要なら対応モデルを選択。
14 Adobe Firefly　Firefly Videoモデルで先頭画像1枚、5秒。
15 PixVerse V7　先頭画像1枚。音が必要なら対応モードを選択。
16 Vidu Q3　先頭画像1枚。音が必要なら対応モードを選択。
17 LTX-2.3 Fast　先頭画像1枚。尺は解像度・fpsに対応する選択肢を使用。
台詞や環境音は01・02・04・05・09・10・12・13・15・16・17の対応モードで指定します。曲調は01・02・05・09・10・16・17、歌詞は01・05・09・10で指定します。字幕・題字は01・02・10、歌詞字幕は10で、対象機能を有効にした作品に限ります。使う文に音・字幕の指示がなければ、その生成モード、作品設定、またはクリップの尺では省いた項目です。背景の歌は曲調、声、旋律の雰囲気を指定します。歌い手が映る場面や歌詞字幕付きの作品では、尺に収まる歌詞を使います。発声、表記、同期は出力を再生して確認してください。"""

def display_cards(project,seconds):
    notes=[]
    def cue(when,what,value):
        value=literal(value)
        if value:
            notes.append(f'{when} {what} — "{value}"')
    def span(a,b):
        return f'{a:.3f}–{b:.3f}s'
    three=bool(project.get('keys'))
    mv='titleCues' in project
    if three:
        frames=project['frames']
        opening=span(0,min(frames*.42,58)/24)
        closing=span(seconds-min(frames*.4,56)/24,seconds)
    elif mv:
        hold=min(48,max(1,project['durationFrames']//3))/24
        opening=span(0,hold)
        closing=span(seconds-hold,seconds)
    else:
        opening='Opening'
        closing='Ending'
    if mv:
        for title in project['titleCues']:
            cue(span(title['start']/24,title['end']/24),'display title',project.get('title'))
    elif three or project.get('showTitle',True):
        cue(opening,'display title',project.get('title'))
    if three or project.get('showAuthor'):
        cue(opening,'display author',project.get('author'))
    if three or project.get('showWatermark'):
        cue(closing,'display closing credit',project.get('credit' if three else 'watermark'))
    if project.get('showFooter'):
        for key in ('footer1','footer2'):
            cue('Footer','display',project.get(key))
    for i,shot in enumerate(project.get('shots',[])):
        cue(f'Shot {i+1}','display on-screen text',shot.get('screenText'))
        cue(f'Shot {i+1}','display end card',shot.get('endCard'))
    clock=0
    for cut in project.get('cuts',[]):
        end=clock+cut.get('frames',0)
        cue(span(clock/24,end/24),'display cut caption',cut.get('title'))
        clock=end
    return notes

NON_VISUAL = re.compile(
    r'(?i)歌(?:詞|声|唱|っ|う|わ)|ボーカル|字幕|台詞|セリフ|せりふ|囁|ささや|リップシンク|'
    r'音楽|音源|効果音|音量|伴奏|発声|音声|ナレーション|口パク|話す|喋|主題歌|サビ|曲調|'
    r'後編集|焼き込|アフレコ|BGM|リリック|ボイス|題字|文字を|クレジット|テロップ|'
    r'(?<![a-z])(?:lyrics?|vocals?|sing(?:s|ing)?|sung|songs?|soundtrack|music|audio|subtitle\w*|'
    r'lip[- ]?sync\w*|dialogue|sfx|whisper\w*|speech|narrat\w*|voice\w*|dubbing|'
    r'sound effects?|speaker|bpm|lettering|typography|captions?|credits?|watermark|display text|'
    r'overlay text|show the title)(?![a-z])'
)
VOCAL = re.compile(r'(?i)歌|ボーカル|声|台詞|ナレーション|lyrics?|vocals?|sing(?:s|ing)?|singer|'
                   r'voice\w*|dialogue|speech|narrat\w*')
TIMING = re.compile(r'^(\d+(?:\.\d+)?)(?:–(\d+(?:\.\d+)?))?s\s+')
CLAUSE = re.compile(r'(?<=[。！？!?;；])|[\n\r]+|(?<=\.)\s+')

def lyric_rows(project):
    rows=[]
    for item in project.get('lyrics') or []:
        phrase=literal(item.get('text'))
        if phrase:
            rows.append((item['from'],item['to'],phrase))
    return rows

def score_lyrics(project):
    original=literal((project.get('_score') or {}).get('lyrics'))
    return [line.strip() for line in original.splitlines() if line.strip() and not line.strip().startswith('[')]

def spoken_text_key(text):
    return re.sub(r'[\W_]+','',text.casefold())

def visual_only(text, spoken_text=()):
    # Reject a whole clause when it contains a known utterance, even with changed
    # spacing or punctuation. This also protects visual-only provider profiles.
    clean=[]
    for part in CLAUSE.split(literal(text)):
        part=part.strip()
        if part and not NON_VISUAL.search(part) and not contains_utterance(part,spoken_text):
            clean.append(part)
    return ' '.join(clean)

def contains_utterance(value, utterances):
    key=spoken_text_key(value)
    return any(key==line or (len(line)>1 and line in key) for line in utterances)

def score_text(project, lyric_keys):
    score=project.get('_score') or {}
    raw=literal(score.get('brief') or project.get('music'))
    phrases=[piece for clause in CLAUSE.split(raw) for piece in re.split(r'[,、]',clause)]
    parts=[part.strip().rstrip('.。;；') for part in phrases
           if not VOCAL.search(part) and not contains_utterance(part,lyric_keys)]
    tempo=score.get('bpm')
    if type(tempo) in (float,int) and 0<tempo<1000:
        parts.insert(0,f'{tempo} BPM')
    return ', '.join(filter(None,parts))

def clip_seconds(profile,seconds):
    code=profile.name[:2]
    duration=min(profile.seconds or seconds,seconds)
    if code=='04':
        return next(t for t in (4,6,8) if t>=duration)
    if code in ('06','08','14'):
        return profile.seconds
    if code=='17':
        return min(20,max(6,2*math.ceil(duration/2)))
    minimum={'01':4,'02':3,'03':2,'05':4,'09':2,'10':4,'12':3,'13':3,'15':3,'16':3}.get(code)
    return max(minimum,math.ceil(duration)) if minimum else duration

def prefix_within_limit(parts, limit):
    kept=[]
    used=1
    for part in filter(None,parts):
        units=len(part.encode('utf-16-le'))//2+bool(kept)
        if limit and used+units>limit:
            continue
        kept.append(part)
        used+=units
    return '\n'.join(kept)

def audio_directions(profile,project,duration,seconds,timed_lyrics,untimed_lyrics,lyric_keys,sounds):
    code=profile.name[:2]
    h3=code=='10'
    spoken=[]
    effects=[]
    speaker_ids={}
    subtitles=project.get('subtitles',True)
    clock=project.get('_clock') or []

    def sound_effect(value):
        value=literal(value)
        if value and not VOCAL.search(value) and not contains_utterance(value,lyric_keys):
            effects.append(value)

    sound_effect(sounds)
    for i,shot in enumerate(project.get('shots') or []):
        timing=clock[i] if i<len(clock) else None
        if timing and timing['start']>=duration:
            break
        if not timing and i>0 and duration<seconds:
            break
        if not timing or timing['start']+timing['seconds']<=duration:
            sound_effect(shot.get('ambience'))
        line=literal(shot.get('line'))
        if contains_utterance(line,lyric_keys):
            continue
        mode=plain(shot.get('speechMode')).lower()
        delivery=plain(shot.get('style'))
        if contains_utterance(delivery,lyric_keys):
            delivery=''
        if not line or mode in ('none','silent','mute'):
            continue
        if code=='01' and re.search('囁|ささや|whisper',mode+delivery,re.I):
            continue
        at=''
        if timing and timing['voiceLength']>0:
            start=timing['start']+timing['voiceStart']
            end=start+timing['voiceLength']
            if end>duration:
                continue
            if code!='01':
                at=f'At {start:.2f}–{end:.2f}s, '
        elif timing and timing['seconds']+timing['start']>duration:
            continue
        who=visual_only(shot.get('actor'),lyric_keys) or visual_only(shot.get('subject'),lyric_keys) or f'Speaker {i+1}'
        off=bool(re.search('narrat|off|voiceover|inner|monologue|心の声|ナレーション|語り',mode))
        actor=f'{who} (S{speaker_ids.setdefault(who,len(speaker_ids)+1)})' if h3 else who
        quoted=f'<d>[{language(line)}] {line}</d>' if h3 else (line if code=='04' else f'"{line}"')
        delivery=f' ({delivery})' if delivery else ''
        voice='is heard off screen' if off else 'speaks on screen'
        spoken.append(f'{at}{actor}{delivery} {voice}: {quoted}')
        if off:
            spoken.append('The on-screen characters listen without mouthing the narration.')
        else:
            spoken.append('Only the current speaker moves their lips.')
        if profile.lettering and subtitles:
            spoken.append('Show the same spoken line as a lower subtitle only while it is audible.')

    song_kind=project.get('songKind')
    original_song=profile.lyrics and not spoken and (
        song_kind=='vocal' or (timed_lyrics and song_kind not in ('instrumental','inst','none'))
    )
    vocal=[]
    if original_song:
        singers=[(left,right,visual_only(singer,lyric_keys)) for left,right,singer in project.get('_singers',[])
                 if left<duration and right>0]
        onscreen=next((singer for _,_,singer in singers if singer),'')
        lyric_captions=bool(timed_lyrics and subtitles and project.get('captionMode')!='none')
        lyrics=[row for row in timed_lyrics if row[1]<=duration] if onscreen or lyric_captions else []
        if onscreen and not timed_lyrics and not project.get('songStart') and seconds<=duration:
            lyrics=[(None,None,line) for line in untimed_lyrics]
        source_words=[line for _,_,line in timed_lyrics] or untimed_lyrics
        lang=next((language(line) for line in source_words if language(line)!='original language'),None)
        sung_language=f'in {lang}' if lang else ('using the supplied words' if lyrics else 'a wordless melody')
        voice=literal((project.get('_score') or {}).get('brief'))
        style=re.findall(r'(?i)\b(?:warm|airy|husky|tender|energetic|bright|gentle|powerful|'
                         r'breathy|soft|clear|female|male|expressive)\b',voice)
        mood=', '.join(dict.fromkeys(word.lower() for word in style))
        tone=f'a {mood} lead voice' if mood else 'an expressive lead voice'
        if code=='01' or not lyrics:
            performer=onscreen or 'An off-screen singer'
            vocal.append(f'{performer} sings {sung_language} with {tone}.')
            if onscreen:
                vocal.append(f'Sync {onscreen}’s mouth during their visible performance. The others listen.')
            else:
                vocal.append('The people in the image do not mouth the off-screen singing.')
        if code=='01' and lyrics:
            phrases=' / '.join(f'"{line}"' for _,_,line in lyrics)
            vocal.append('Use these phrases as a guide to the singing: '+phrases)
        if code!='01':
            for start,end,line in lyrics:
                who=next((singer for left,right,singer in singers
                          if singer and (start is None or (left<=start and end<=right))),'')
                at='' if start is None else f'At {start:.2f}–{end:.2f}s, '
                actor=who or 'the off-screen lead singer'
                if h3:
                    actor+=f' (S{speaker_ids.setdefault(actor,len(speaker_ids)+1)})'
                quoted=f'<d>[{language(line)}] {line}</d>' if h3 else f'"{line}"'
                vocal.append(f'{at}{actor} sings {sung_language} with {tone}: {quoted}')
                if who:
                    vocal.append(f'Sync only {who}’s mouth to that phrase.')
                else:
                    vocal.append('The people in the image do not mouth this off-screen phrase.')
                if h3 and lyric_captions:
                    vocal.append('Show the same phrase as a lower lyric subtitle only while it is audible.')
    no_score=(song_kind=='none' or
              ('song' in project and not project['song']) or
              ('music' in project and not project['music'] and not project.get('song')))
    music=score_text(project,lyric_keys) if profile.music and not no_score else ''
    if profile.music and not no_score and not music and song_kind=='instrumental' and project.get('song'):
        music='A quiet instrumental bed in the scene’s mood.'
    if vocal:
        music='Keep the accompaniment below the lead singer.' + (' '+music if music else '')
        if h3 and not onscreen:
            music=f'Off-screen song {sung_language}, with {tone}. '+music
    elif music:
        music='Instrumental backing: '+music+('. Keep it below the dialogue.' if spoken else '')
    if no_score and not music:
        music='N/A' if h3 else 'Keep the soundtrack free of background music.'
        if not spoken and not effects:
            effects.append('Keep the scene silent.')
    return spoken+vocal,' '.join(dict.fromkeys(effects)),music

def prompt_for(profile,project,seconds,visuals,brief='',style='',sounds='',cards=None):
    if profile.output!='video':
        raise ValueError('prompt kit profiles must generate video')
    code=profile.name[:2]
    duration=clip_seconds(profile,seconds)
    timed_lyrics=lyric_rows(project)
    untimed_lyrics=score_lyrics(project)
    lyric_keys={spoken_text_key(text) for _,_,text in timed_lyrics} | {spoken_text_key(text) for text in untimed_lyrics}
    lyric_keys.discard('')
    spoken_text=lyric_keys | {spoken_text_key(literal(shot.get('line'))) for shot in project.get('shots') or []}
    spoken_text.discard('')

    picture=[visual_only(brief,spoken_text)]
    for visual in visuals:
        timing=TIMING.match(visual)
        if timing and float(timing[1])>=duration:
            continue
        text=visual_only(visual[timing.end():] if timing else visual,spoken_text)
        if text:
            picture.extend(part.strip() for part in CLAUSE.split(text) if part.strip())
    picture.append(visual_only(style,spoken_text))
    if not any(picture):
        picture.append('Show a readable change of gaze and posture as the scene comes to life.')
    if not profile.audio:
        body=prefix_within_limit([profile.opening,*picture],profile.limit)
        if body==profile.opening:
            body+='\nShow a readable change of gaze and posture as the scene comes to life.'
        return body

    lines,effects,music=audio_directions(profile,project,duration,seconds,timed_lyrics,untimed_lyrics,lyric_keys,sounds)
    if profile.lettering:
        first_card=len(picture)
        for card in display_cards(project,seconds) if cards is None else cards:
            if contains_utterance(card,spoken_text):
                continue
            timing=TIMING.match(card)
            if timing and float(timing[2] or timing[1])>duration:
                continue
            if not timing and duration<seconds and ('ending' in card.lower() or 'closing' in card.lower()):
                continue
            if code=='01':
                if timing:
                    card='During the corresponding scene '+card[timing.end():]
            picture.append(card)
        if code=='01' and len(picture)>first_card:
            picture.append('Place the lettering on a clear surface away from faces.')
    if code=='10':
        picture.insert(0,f'integrated_multimodal_description: [Shot 1]\n00:00.000-00:{duration:06.3f}')
        return '\n'.join([profile.opening,*picture,*lines,
                          'overall_soundscape: '+(effects or 'N/A'),
                          'non_diegetic_music: '+(music or 'N/A')])
    result=[profile.opening,*picture,*lines]
    if effects:
        result.append('Sound: '+effects)
    if music:
        result.append('Music: '+music)
    return prefix_within_limit(result,profile.limit)

def language(line):
    if re.search('[ぁ-ヿ]',line):return 'Japanese'
    if re.search('[가-힣]',line):return 'Korean'
    if re.fullmatch(r'[a-zA-Z0-9 .,!?\x27-]+',line):return 'English'
    return 'original language'

def scripts(project,seconds,visuals,brief='',**options):
    expected=(*range(11),*range(12,18))
    if tuple(int(p.name[:2]) for p in PROFILES)!=expected:
        raise ValueError('unexpected prompt kit profile IDs')
    return {p.name:prompt_for(p,project,seconds,visuals,brief,**options) for p in PROFILES}

def make_materials(movie,dest,project,brief='',picks=None):
    if not movie.is_file() or movie.is_symlink():raise ValueError('missing movie')
    if not isinstance(brief,str) or len(brief)>480 or (brief.strip() and not plain(brief)):
        raise ValueError('check brief')
    v,n,sec=info(movie)
    title=plain(project.get('title'))[:64] or 'Studio'
    ratio=f"{v['width']}×{v['height']}"
    texts=scripts(project,sec,direction(project,sec),brief)
    prompts=dest/PROMPTS;refs=dest/IMAGES
    prompts.mkdir();refs.mkdir()
    for name,value in texts.items():
        (prompts/(name+'.txt')).write_text(value+'\n','utf8')
    (prompts/HELP_FILE).write_text(PASTE+'\n'+GUIDANCE,'utf8')
    if picks is None:
        picks=sorted(set(round((n-1)*f) for f in (0,.34,.67,.9)))
    if not 1<=len(picks)<=8 or any(type(i)!=int or not 0<=i<n for i in picks):
        raise ValueError('bad reference index')
    order=[]
    for pos,i in enumerate(picks,1):
        file=refs/f'{pos:02d}-frame-{i:05d}.png'
        subprocess.run(['ffmpeg','-v','error','-nostdin','-n','-protocol_whitelist','file',
          '-ss',f'{i*sec/n:.7f}','-i',str(movie),'-map','0:v:0','-frames:v','1','-threads','2',str(file)],
          capture_output=True,timeout=60,check=True)
        if not file.is_file() or file.stat().st_size<60:raise ValueError('missing frame')
        order.append(f'{file.name}   {i*sec/n:.2f} 秒')
    guide=f'''{title}　他の動画ツールで作り直す
{ratio} ／ {sec:.3f} 秒

1　01_動画 で元の映像を確認。動きや構図を変えたい箇所を選びます。
2　03_参照画像 から顔と衣装が分かる画像を選びます。1枚なら主役がはっきり写るものを、複数なら意図した時間順に添付。開始画像は生成の起点になるため、文字・崩れ・遮りのある絵は避けてください。
3　02_プロンプト のうち、使うサービス名のTXT本文を貼ります。専用TXTだけで使えます。00-Commonは専用版がないサービスで使う共通台本で、動きや尺の比較にも役立ちます。各TXTの編集内容はほかのファイルに自動反映されません。変更希望は映像指示の冒頭に入ります。秒数と縦横比は利用先で設定し、長い作品は場面ごとに作ってください。
4　短く試し、人物・持ち物の数、視線、背景の動き、画面の端を確認。直す箇所だけを次の指示に加えます。

参照候補（完成動画から抽出。フレームは0始まり）
{chr(10).join(order)}

{PASTE}
{GUIDANCE}
動きの変更希望は映像の内容だけを書きます。歌・台詞などの指示を混ぜるとその文を省くことがあります。長い作品では台詞を切らずにカット別に使ってください。素材は自動送信されません。共有前に画像、本文、権利を確認してください。
'''
    (dest/'00_使い方.txt').write_text(guide,'utf8')
    return dict(title=title,images=len(order),texts=len(texts))

def prepare(job,nonce,brief):
    if str(uuid.UUID(job))!=job or str(uuid.UUID(nonce))!=nonce:raise ValueError('bad id')
    root=Path(__file__).resolve().parent/'data'
    folder=root/job
    if folder.is_symlink() or folder.resolve().parent!=root.resolve():raise ValueError('bad folder')
    temp=folder/('kit-'+nonce)
    temp.mkdir()
    try:
        return make_materials(folder/'anime.mp4',temp,scene_info(folder),brief)
    except Exception:
        shutil.rmtree(temp,ignore_errors=True)
        raise

if __name__=='__main__':
    try:
        p=json.load(sys.stdin)
        print(json.dumps(prepare(sys.argv[1],sys.argv[2],p.get('brief',''))))
    except Exception:
        print(json.dumps(dict(error='資料を作成できません。動画、変更希望の内容、空き容量を確認してください。')))
        sys.exit(1)
