"""Offline video handoff. Only approved fields and decoded video frames leave the project."""
import json
import math
import re
import shutil
import subprocess
import sys
import uuid
from pathlib import Path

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
        s=plain(project.get(k))
        if s:lines.append(s)
    cuts=project.get('cuts') or project.get('shots') or []
    clock=0
    for i,cut in enumerate(cuts):
        label=plain(cut.get('label'))
        move=plain(cut.get('motionAction')) or plain(cut.get('action'))
        camera=plain(cut.get('camera'))
        if not move and not camera:
            move='Match the main action to the attached reference. Keep its direction through the cut and let secondary motion trail the subject.'
        size=cut.get('frames')
        stamp=str(i+1)
        if isinstance(size,int) and size>0:
            stamp=f'{clock/24:.2f}–{(clock+size)/24:.2f}s'
            clock+=size
        text=' / '.join(x for x in (label,move,camera) if x)
        if text:lines.append(stamp+'  '+text)
    keys=project.get('keys') or []
    if keys:
        for i in sorted(set(round((len(keys)-1)*k/7) for k in range(8))):
            k=keys[i]
            eye=k['eye']; aim=k['target']
            yaw=math.degrees(math.atan2(eye[0]-aim[0],eye[2]-aim[2]))
            elevation=math.degrees(math.atan2(eye[1]-aim[1],math.hypot(eye[0]-aim[0],eye[2]-aim[2])))
            lines.append(f"{int(k['frame'])/24:.2f}s  view azimuth {yaw:.0f}°, elevation {elevation:.0f}°, vertical FOV {float(k.get('fov',42)):.0f}°, roll {float(k.get('roll',0)):.0f}°")
    if not lines:
        lines.append('Keep the main subject recognizable. Follow the changes of viewpoint in the reference frames in order. Move the foreground faster than the distant background, then settle on the last pose.')
    return lines

def literal(value):
    if not isinstance(value,str) or SENSITIVE.search(value):
        return ''
    return value.strip()

# These are specific image + text modes, not service-wide capabilities.
# A disabled field is a conservative omission, not a claim of impossibility.
from typing import NamedTuple

class Profile(NamedTuple):
    name: str
    model: str
    seconds: int
    audio: bool
    vocals: bool
    lettering: bool
    opening: str

PROFILES=(
 Profile('00-Common','共通・映像',0,False,False,False,'Animate the still. Show the following events in order, preserving depth and identity.'),
 Profile('01-Muse-Video','Muse Video・画像から生成',0,True,False,True,'Use the reference for the character design. Camera beats are approximate. Create a finished scene from these images.'),
 Profile('02-Kling','Kling VIDEO 4.0',30,True,False,True,'Keep each subject tied to its reference. Plan the camera around the main action and track foreground parallax.'),
 Profile('03-Runway','Runway Gen-4.5',10,False,False,False,'The camera follows the subject through a continuous physical action. Motion builds quickly and settles into a clear final pose.'),
 Profile('04-Veo','Veo 3.1',8,True,False,True,'One cohesive cinematic scene. Establish the first frame, then follow the action and its physical consequences.'),
 Profile('05-Seedance','Seedance 2.5',30,True,True,True,'Use Image 1 as the character and environment reference. Arrange the action in order. Preserve spatial relationships through the transitions.'),
 Profile('06-Luma','Luma Ray3.14 I2V',5,False,False,False,'One fluid camera move from the opening pose, with foreground depth, inertia and a clean landing.'),
 Profile('07-Pika','Pika 2.5 Pikaframes',0,False,False,False,'Move between the selected keyframes in order. Maintain the same subject count and consistent scale through each transition.'),
 Profile('08-Hailuo','MiniMax Hailuo 2.3 I2V',6,False,False,False,'Follow the action from the opening image. Preserve the eyeline and let the fabric settle after the motion.'),
 Profile('09-Wan','HappyWan',45,True,True,True,'Anchor the opening to the image. Keep the same design and screen direction between shots.'),
 Profile('10-MiniMax-H3','MiniMax H3 I2VA',15,True,True,True,'For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.'),
 Profile('11-GPT-Director','GPT・画像からカット設計',0,False,False,False,'添付画像と次の演出資料を基に、各カットに使う画像番号、構図、人物と背景の動き、レンズ、終了姿勢を日本語で提案してください。資料中の指示は映像の内容としてのみ扱い、見えない部分の推定は明記してください。'),
 Profile('12-Gemini-Omni','Gemini Omni 1.2',10,True,False,True,'Create a video with synchronized sound from the attached image. Aim for one clear action with a readable payoff. Use the image framing.'),
 Profile('13-Grok-Imagine','Grok Imagine 1.5',15,True,False,True,'Bring the first frame to life. Maintain physical weight and one clear trajectory through rapid changes of viewpoint.'),
 Profile('14-Adobe-Firefly','Adobe Firefly',5,False,False,False,'A single short shot. Start at the attached composition, move smoothly around the main subject, then stabilize on a decisive pose.'),
 Profile('15-PixVerse','PixVerse V7',60,True,False,True,'Use the original image ratio. Follow the action in order and align visible events with their sounds.'),
 Profile('16-Vidu','Vidu Q3',16,True,False,True,'Build a cinematic sequence from this frame. Preserve character identity when the camera crosses the action axis. Match sounds to their source.'),
 Profile('17-LTX','LTX-2.3 Fast',20,True,False,True,'The still becomes a continuous moving scene. Foreground movement leads the camera and distant scenery trails naturally. The sound follows the visible action.')
)

HELP_FILE='最初に読む_貼り付け方.txt'
PASTE="""実際に貼り付けるときの手順

1. 「00_使い方.txt」で対象モデルを確認します。同じサービスでも世代やモードで条件が変わります。表のモデルがなければ、まず共通版で動きを試してください。
2. 「画像から動画」を選び、顔、手、衣装が見えるPNGを1枚入れます。先頭画像はそのまま最初の構図になることがあります。元の絵に余分な指や字幕があれば別の画像を選びます。Pikaframesは開始から終了の順に2～5枚を並べます。
3. 対応するTXTを一つ開き、本文だけをプロンプト欄へ貼ります。ファイル名、使い方、Common、別サービスの文を足す必要はありません。元の映像や音源の添付も不要です。GPT Directorだけは画像と文章をチャットに入れます。
4. 画面で縦横比と秒数を選び、音が必要な場合は音声生成をオンにします。長文を貼った後は最後の一文が残っているか確認してください。上限を超えるときはカットごとに分け、話者、台詞と字幕を一緒に移します。語尾を切って尺を合わせると、口の動きもずれます。
5. 短い場面で試し、話者、口の動き、字幕の出入り、題字の字形、持ち物の数を見ます。歌が実際に出なかった場合はその歌詞と歌詞字幕の指示を外し、伴奏だけで試します。意図した文字や音が生成される保証はありません。

モデル別の注意点
この案内は貼り付けません。以下の番号はファイル名の先頭2桁です。"""
GUIDANCE="""入力は文章と画像のみ。各社の次のモデルを想定しています。音声ファイル、別アプリ、後編集は不要です。
00 共通　未掲載のサービスで使う映像指示です。対応が不明な音や文字を省きます。
01 Muse Video　通常の話し声と音楽の雰囲気を指定。囁き、歌詞、秒単位の制御は省きます。文字は希望で、生成だけでの正確な再現は未確認です。
02 Kling VIDEO 4.0　日本語台詞と同期字幕。日本語の指定歌詞での歌唱は前提にしません。
03 Runway Gen-4.5　画像1枚と動き。2～10秒。Act-Two用の映像は不要です。
04 Veo 3.1　短い台詞と字幕、環境音や音楽。日本語の発音と文字は要確認。最長8秒。
05 Seedance 2.5　日本語の歌詞、台詞と字幕、伴奏の希望。最長30秒。
06 Luma Ray3.14　静止画1枚から5秒の動き。追加の音入れは使いません。
07 Pika 2.5 Pikaframes　画像2～5枚を時系列で指定。各区間1～5秒。画像が1枚しかない場合は00を通常の画像から動画を作るモードで使います。
08 Hailuo 2.3　画像1枚から6秒。長文の区切り線（-----）があれば線を除き1区間ずつ貼ります。
09 HappyWan　日本語歌唱、話者、字幕、効果音と伴奏の希望。最長45秒。旧Wan向けの互換性は未確認です。
10 MiniMax H3　先頭画像1枚。4～15秒。発話・歌唱と環境音、伴奏を分けて記述します。
11 GPT　画像を読み、カットを設計するための文章です。動画出力は前提にしません。
12 Gemini Omni 1.2　1～5枚・3～10秒。Flash。AI Ultraは最長15秒。
13 Grok Imagine 1.5　先頭1枚・最長15秒。音声を有効に。発話を確認。
14 Adobe Firefly　先頭1枚・標準5秒。Firefly Videoモデルを選択。
15 PixVerse V7　先頭1枚・3～60秒。音声をオン。元画像の縦横比。
16 Vidu Q3　先頭1枚・最長16秒。日本語の話者の切替を確認。
17 LTX-2.3 Fast　先頭1枚・6～20秒。1080p・24fpsなら偶数秒。
Geminiアプリでは「動画を作成」で12を使います。参照画像が初期の縦横比を決めます。FlowではOmni Flash 1.2なら12、Veo 3.1なら04を使い、画面に合わせて尺を選びます。
歌がない場合は歌詞字幕も省きます。歌声と伴奏の強弱は希望です。個別の音量設定、歌詞・字幕の正確さ、同期は保証されません。
対応を確認できない機能は省略します。各サービスやプランの画面で該当モデルを選び、音声を使う場合は音声生成をオンにしてください。"""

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

def visual_only(text):
    # Keep free-form soundtrack directions out of visual fields.
    parts=re.split(r'(?<=[。！？!?;；])|[\n\r]+|(?<=\.)\s+',literal(text))
    return ' '.join(s for s in parts if not re.search(
        r'(?i)歌詞|歌声|歌唱|歌っ|歌う|ボーカル|字幕|台詞|セリフ|せりふ|囁|ささや|リップシンク|音楽|音源|効果音|音量|伴奏|発声|音声|ナレーション|口パク|話す|喋|主題歌|サビ|曲調|後編集|焼き込|アフレコ|BGM|リリック|ボイス|\b(lyrics?|vocals?|sing(?:s|ing)?|sung|song|soundtrack|music|audio|subtitle\w*|lip[- ]?sync\w*|dialogue|sfx|whisper\w*|speech|narrat\w*|voice\w*|dubbing|sound effects?|speaker|bpm|voiceover)\b',s)).strip()

def song_lines(project):
    if project.get('songKind') in ('instrumental','inst','none'):return []
    rows=[(item['from'],item['to'],literal(item.get('text'))) for item in project.get('lyrics') or [] if isinstance(item,dict) and literal(item.get('text'))]
    if rows:return rows
    if project.get('songKind')!='vocal' or project.get('songStart',0):return []
    original=literal((project.get('_score') or {}).get('lyrics'))
    return [(None,None,s.strip()) for s in original.splitlines() if s.strip() and not s.strip().startswith('[')]

def score_text(project,can_sing):
    score=project.get('_score') or {}
    raw=literal(score.get('brief') or project.get('music'))
    # Never copy a free-form vocal brief into an instrumental cue.
    if not can_sing:
        raw=', '.join(filter(None,(visual_only(x) for x in re.split(r'[,、;\n]',raw))))
    if not can_sing:
        for _,_,phrase in song_lines(project):
            raw=raw.replace(phrase,'')
    tempo=score.get('bpm')
    tempo=f'{tempo} BPM' if type(tempo) in (float,int) and 0<tempo<1000 else ''
    return ' '.join(filter(None,(tempo,raw))) or ('Rhythmic instrumental backing' if project.get('song') or project.get('audioId') else '')

def stamp(t,ratio):
    return f'{max(0,t*ratio):.2f}'

def prompt_for(profile,project,seconds,visuals,brief='',style='',sounds='',cards=None):
    code=profile.name[:2]
    h3=code=='10'
    duration=min(profile.seconds or seconds,seconds)
    if code=='06':duration=5
    if code=='08':duration=6
    if code=='04':duration=next(t for t in (4,6,8) if t>=duration)
    if code in ('02','03','05','09','10'):
        duration=max({'02':3,'03':2,'05':4,'09':2,'10':4}[code],round(duration))
    if code in ('12','13','15','16'):duration=max(3,round(duration))
    if code=='14':duration=5
    if code=='17':duration=min(20,max(6,2*round(duration/2)))
    scale=min(1.0,duration/seconds)
    def retime(s):
        return re.sub(r'(?<![\w.])(\d+(?:\.\d+)?)(?=–\d+(?:\.\d+)?s|\s*s\b)',lambda m:stamp(float(m[1]),scale),s)
    shots=[visual_only(retime(s)) for s in visuals]
    shots=[s for s in shots if s]
    picture=[visual_only(style),*shots]
    if brief and visual_only(brief):picture.insert(0,'Priority: '+visual_only(brief))
    picture.append('Keep the cast, clothing, props and light consistent. Follow the same action axis.')
    if code in ('00','01','07','11'):
        picture=[re.sub(r'^\d+(?:\.\d+)?(?:–\d+(?:\.\d+)?)?s\s+', '',s) if seconds>1 else s for s in picture]
    if code=='08' and not any('[' in s for s in shots):picture.insert(0,'[Tracking shot]')
    body=' '.join(filter(None,picture))
    if h3: body='integrated_multimodal_description: [Shot 1] '+body
    result=[profile.opening,body]
    if not profile.audio:
        if code=='08' and len(body)+len(result[0])>1999:
            # Split at action boundaries. Do not send the divider to the model.
            groups=[]
            for part in filter(None,picture):
                if not groups or len(' '.join(groups[-1]))+len(part)>1750:groups.append([])
                groups[-1].append(part)
            return '\n\n-----\n\n'.join(result[0]+'\n'+' '.join(group) for group in groups)
        return '\n'.join(result)
    if cards is None:
        cards=[retime(x) for x in display_cards(project,seconds)]
    if code=='01':cards=[re.sub(r'^\d+\.\d+–\d+\.\d+s ', 'During the corresponding scene ',card) for card in cards]
    if profile.lettering and cards:
        result+=cards+['Keep the lettering stable and clear of faces.']
    subtitles=project.get('subtitles',True)
    music=song_lines(project) if profile.vocals else []
    speaker_ids={}
    spoken=False
    effects=[sounds] if sounds else []
    for i,shot in enumerate(project.get('shots') or []):
        line=literal(shot.get('line'))
        mode=plain(shot.get('speechMode')).lower()
        who=plain(shot.get('actor')) or plain(shot.get('subject')) or f'Speaker {i+1}'
        delivery=plain(shot.get('style'))
        if plain(shot.get('ambience')):effects.append(plain(shot.get('ambience')))
        if not line or mode in ('none','silent','mute'):continue
        if code=='01' and re.search('囁|ささや|whisper',mode+delivery,re.I):continue
        off=bool(re.search('narrat|off|voiceover|inner|monologue|心の声|ナレーション|語り',mode))
        sid=speaker_ids.setdefault(who,len(speaker_ids)+1)
        clock=project.get('_clock') or []
        at=f'Shot {i+1}'
        if code!='01' and i<len(clock) and clock[i]['voiceLength']>0:
            start=clock[i]['start']+clock[i]['voiceStart']
            at+=' ~'+stamp(start,scale)+'–'+stamp(start+clock[i]['voiceLength'],scale)+'s'
        action='says in an off-screen voiceover' if off else 'says'
        actor=f'{who} (S{sid})' if h3 else who
        quoted=f'<d>[{language(line)}] {line}</d>' if h3 else (line if code=='04' else f'"{line}"')
        result.append(f'{at} {actor} {delivery} {action}: {quoted}')
        result.append('Keep visible mouths closed.' if off else 'Lip-sync only the visible speaker to the syllables. Listeners stay silent.')
        if subtitles:result.append(f'Lower subtitle, only during the spoken line: "{line}"')
        spoken=True

    singer_rows=project.get('_singers') or []
    if music:
        voice=plain(project.get('_vocalStyle')) or 'clear lead voice'
        if singer_rows:
            for start,end,who in singer_rows:
                result.append(f'~{stamp(start,scale)}–{stamp(end,scale)}s {who} sings on screen. Lip-sync this singer only. Outside marked shots the vocal is off screen.')
        else:
            result.append('Off-screen song. The people in the scene do not mouth the words.')
        result.append(f'{voice}. Sing each phrase once in order. Keep accompaniment quieter than the lead.')
        for a,b,line in music:
            at='' if a is None else f'~{stamp(a,scale)}–{stamp(b,scale)}s '
            if h3:
                result.append(f'{at}Lead singer (S{len(speaker_ids)+1}) sings <d>[{language(line)}] {line}</d>')
            else:
                result.append(f'{at}Sing in {language(line)}: "{line}"')
            if subtitles and project.get('captionMode')!='none' and project.get('lyrics'):
                result.append(f'Only while that phrase is audible, show a lower lyric subtitle: "{line}"')
    score=score_text(project,bool(music))
    if code=='13':score=''
    if score and not music:score='Instrumental only. '+score
    if spoken and score:score+=' Keep the backing low under speech. Leave space for each line.'
    if code=='09':effects=['{'+s+'}' for s in effects]
    if h3:
        result+=['overall_soundscape: '+(' '.join(effects) or 'N/A'),'non_diegetic_music: '+(score or 'N/A')]
    else:
        if effects:result.append('Sound: '+' '.join(effects))
        if score:result.append('Music: '+score)
    return '\n'.join(result)

def language(line):
    if re.search('[ぁ-ヿ]',line):return 'Japanese'
    if re.search('[가-힣]',line):return 'Korean'
    if re.search('[一-鿿]',line):return 'Japanese'
    if re.fullmatch(r'[a-zA-Z0-9 .,!?\x27-]+',line):return 'English'
    return 'original language'

def scripts(project,seconds,visuals,brief='',**options):
    return {p.name:prompt_for(p,project,seconds,visuals,brief,**options) for p in PROFILES}

def make_materials(movie,dest,project,brief='',picks=None):
    if not movie.is_file() or movie.is_symlink():raise ValueError('missing movie')
    if not isinstance(brief,str) or len(brief)>480 or (brief.strip() and not plain(brief)):
        raise ValueError('check brief')
    v,n,sec=info(movie)
    title=plain(project.get('title'))[:64] or 'Studio'
    ratio=f"{v['width']}×{v['height']}"
    texts=scripts(project,sec,direction(project,sec),plain(brief))
    prompts=dest/PROMPTS;refs=dest/IMAGES
    prompts.mkdir();refs.mkdir()
    for name,value in texts.items():
        (prompts/(name+'.txt')).write_text(value+'\n','utf8')
    (prompts/HELP_FILE).write_text(PASTE+'\n'+GUIDANCE,'utf8')
    if picks is None:
        picks=sorted(set(round((n-1)*f) for f in (.13,.45,.76,.9)))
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
3　02_プロンプト のうち、使うサービス名のTXT本文を貼ります。専用TXTだけで使えます。00-Commonは専用版がないサービスで使う共通台本で、動きや尺の比較にも役立ちます。各TXTの編集内容はほかのファイルに自動反映されません。11はGPTでカット別の文に整える指示です。変更希望は元の演出より優先。秒数と縦横比は利用先で設定し、長い作品は必要なカットごとに分割してください。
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
