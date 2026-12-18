import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from prompt_kit import (
    IMAGES, PROFILES, PROMPTS, Profile, direction, display_cards,
    make_materials, plain, prompt_for, scripts,
)


class Kit(unittest.TestCase):
    def test_handoff(self):
        with tempfile.TemporaryDirectory() as directory:
            dest=Path(directory)
            movie=dest/'anime.mp4'
            subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=s=160x90:r=24',
                            '-frames:v','24','-threads','1',str(movie)],check=True)
            project=dict(title='雨',cuts=[dict(label='踏切',frames=24,reviewNote='private')])
            result=make_materials(movie,dest,project,'雨を強く')
            self.assertEqual((result['texts'],result['images']),(17,4))
            guide=(dest/PROMPTS/'最初に読む_貼り付け方.txt').read_text('utf8')
            for name in ('Gemini','Veo','本文だけ','Pikaframes','16本と共通1本'):
                self.assertIn(name,guide)
            for text_file in (dest/PROMPTS).glob('[0-9]*.txt'):
                text=text_file.read_text('utf8')
                self.assertIn('雨を強く',text)
                self.assertIn('踏切',text)
                self.assertNotIn('private',text)
            self.assertEqual(sorted(x.name[:2] for x in (dest/PROMPTS).glob('[0-9]*.txt')),
                             [f'{i:02d}' for i in (*range(11),*range(12,18))])
            self.assertNotIn('GPT',(dest/'00_使い方.txt').read_text('utf8'))
            images=sorted((dest/IMAGES).glob('*.png'))
            self.assertEqual(images[0].name,'01-frame-00000.png')
            for image in images:
                self.assertEqual(image.read_bytes()[1:4],b'PNG')
            with self.assertRaises(ValueError):
                make_materials(movie,dest,{},'https://example.invalid/private')

    def test_private(self):
        for value in ('Bearer credentials','password: test','C:/Users/Example',
                      '/home/address','https://example.invalid'):
            self.assertFalse(plain(value))

    def test_routes(self):
        project=dict(
            title='雨',showTitle=True,showAuthor=True,author='Aさん',
            showWatermark=True,watermark='Studio ABC',_score=dict(bpm=160,brief='guitar, female vocals'),
            shots=[dict(actor='灯',speechMode='drive',line='雨だね。',style='静かに',
                        ambience='Rain hits the roof',screenText='六月')],
            _clock=[dict(start=1,seconds=3,voiceStart=.2,voiceLength=2)])
        result=scripts(project,5,['庭を走る。'],'雨を強く。歌詞は秘密の歌。')
        self.assertEqual(len(result),17)
        for route,text in result.items():
            code=int(route[:2])
            with self.subTest(route=route):
                self.assertIn('雨を強く',text)
                self.assertIn('庭を走る',text)
                self.assertNotIn('秘密の歌',text)
                self.assertNotIn('female vocals',text)
                for word in ('雨だね。','灯','moves their lips','静かに','Rain hits the roof'):
                    self.assertEqual(word in text,code in (1,2,4,5,9,10,12,13,15,16,17),word)
                for word in ('guitar','160 BPM'):
                    self.assertEqual(word in text,code in (1,2,5,9,10,16,17),word)
                for word in ('Aさん','Studio ABC','六月','subtitle'):
                    self.assertEqual(word in text,code in (1,2,10),word)
        self.assertIn('1.20–3.20s',result['02-Kling'])
        self.assertIn('<d>[Japanese] 雨だね。</d>',result['10-MiniMax-H3'])
        for provider in ('01-Muse-Video','02-Kling','10-MiniMax-H3'):
            self.assertEqual(result[provider].count('雨だね。'),1)
        project.update(showTitle=False,showAuthor=False,showWatermark=False,subtitles=False)
        for text in scripts(project,5,[]).values():
            for word in ('display title','display author','display closing credit','subtitle'):
                self.assertNotIn(word,text)

    def test_offscreen_and_whisper(self):
        project=dict(shots=[dict(actor='母',speechMode='off',line='見て。')])
        for text in scripts(project,5,[]).values():
            if '見て。' in text:
                self.assertIn('heard off screen',text)
                self.assertNotIn('moves their lips',text)
        for style in ('囁き','Whisper softly'):
            project['shots'][0]['style']=style
            self.assertNotIn('見て。',scripts(project,5,[])['01-Muse-Video'])

    def test_lyrics_respect_modes_and_stay_out_of_visuals(self):
        timed={'text':'夜明けの秘密','from':1.2,'to':2.4}
        project=dict(songKind='vocal',lyrics=[timed],captionMode='simple',
                     _score=dict(brief='guitar, 夜 明けの秘密',lyrics='[Verse]\n孤独な河'),
                     actorMotion='振り返る。\n夜 明けの秘密！',
                     cuts=[dict(frames=192,label='孤独な河',action='地面の水を蹴る。')])
        for name,text in scripts(project,8,direction(project,8),'息を吸う。夜明けの秘密！').items():
            code=int(name[:2])
            self.assertIn('息を吸う',text)
            self.assertIn('振り返る',text)
            self.assertIn('地面の水を蹴る',text)
            self.assertNotIn('孤独な河',text)
            self.assertNotIn('夜 明け',text)
            self.assertEqual('夜明けの秘密' in text,code in (1,5,9,10))
            self.assertEqual('lyric subtitle' in text,code==10)
        project['songKind']='instrumental'
        for text in scripts(project,8,direction(project,8)).values():
            self.assertNotIn('夜明けの秘密',text)
            self.assertNotIn('lyric subtitle',text)

    def test_freeform_visual_only_and_missing_lyrics(self):
        project=dict(songKind='vocal',captionMode='none', _score=dict(lyrics='[Verse]\n光れ！'))
        result=scripts(project,8,['窓を開く。','彼女が歌う。'],brief='瞬きする。\n音楽を流す。')
        for name,text in result.items():
            self.assertNotIn('光れ！',text)
            self.assertEqual('sings in Japanese' in text,int(name[:2]) in (1,5,9,10))
            self.assertNotIn('subtitle',text)
            self.assertNotIn('音楽',text)
            self.assertNotIn('歌う',text)
            self.assertIn('瞬きする',text)
            self.assertIn('窓を開く',text)

    def test_muse_singing_lead_guide_and_single_dialogue_quote(self):
        route='01-Muse-Video'
        project=dict(songKind='vocal',lyrics=[dict(text='深い空に光が差す',**{'from':15.2,'to':17.15})],
                     _score=dict(brief='bright female vocals, piano'),_singers=[(0,17.3,'灯')])
        text=scripts(project,17.375,[])[route]
        self.assertIn('@Image1',text)
        self.assertIn('灯 sings in Japanese with a bright, female lead voice',text)
        self.assertIn('piano',text)
        self.assertIn('guide to the singing: "深い空に光が差す"',text)
        self.assertNotIn('subtitle',text)
        self.assertNotIn('speaks',text)
        text=scripts({**project,'_singers':[]},52,[])[route]
        self.assertIn('off-screen singer sings',text)
        self.assertIn('深い空に光が差す',text)
        text=scripts({**project,'_singers':[],'captionMode':'none'},52,[])[route]
        self.assertIn('off-screen singer sings in Japanese',text)
        self.assertIn('piano',text)
        self.assertNotIn('深い空に光が差す',text)
        no_caps=scripts({**project,'_singers':[],'captionMode':'none'},52,[])
        for provider in ('05-Seedance','09-Wan','10-MiniMax-H3'):
            self.assertIn('off-screen singer sings in Japanese',no_caps[provider])
            self.assertNotIn('深い空に光が差す',no_caps[provider])
            self.assertNotIn('Instrumental backing',no_caps[provider])
        project['lyrics'][0]['to']=40
        text=scripts(project,52,[])[route]
        self.assertIn('灯 sings in Japanese',text)
        self.assertNotIn('深い空に光が差す',text)
        text=scripts({**project,'songKind':'instrumental'},52,[])[route]
        self.assertIn('Instrumental backing',text)
        self.assertNotIn('sings',text)
        project.update(shots=[dict(actor='灯',line='月が見える。',speechMode='drive')])
        text=scripts(project,17.375,[])[route]
        self.assertEqual(text.count('月が見える。'),1)
        self.assertIn('same spoken line',text)
        self.assertNotIn('sings',text)

    def test_credit_timing(self):
        project=dict(titleCues=[dict(start=24,end=48)],title='夏至',durationFrames=96,
                     showWatermark=True,watermark='END')
        text=' '.join(display_cards(project,4))
        self.assertIn('1.000–2.000s display title',text)
        self.assertIn('2.667–4.000s display closing credit',text)

    def test_one_paste_text_respects_long_input_limits(self):
        visuals=[f'{index} 朝の空🌠'*60 for index in range(40)]
        result=scripts({},90,visuals,brief='冒頭で窓へ振り向く。')
        for name,limit in [('03-Runway',1000),('08-Hailuo',2000)]:
            text=result[name]
            self.assertIn('冒頭で窓へ振り向く',text)
            self.assertIn('0 朝の空',text)
            self.assertNotIn('-----',text)
            self.assertLessEqual(len((text+'\n').encode('utf-16-le'))//2,limit)

    def test_long_input_keeps_short_action_and_subject(self):
        project=dict(shots=[dict(subject='赤いコートの灯',
                                 action='大きな動き🌠'*400+'。雨に向かって駆け出す。')])
        huge_style='絵の長い説明🌫️'*650
        for name,limit in [('03-Runway',1000),('08-Hailuo',2000)]:
            result=scripts(project,5,direction(project,5),style=huge_style)[name]
            self.assertIn('赤いコートの灯',result)
            self.assertIn('雨に向かって駆け出す',result)
            self.assertNotIn('大きな動き',result)
            self.assertNotIn('絵の長い説明',result)
            self.assertLessEqual(len((result+'\n').encode('utf-16-le'))//2,limit)

    def test_keep_complete_in_scope_events_without_speeding_dialogue(self):
        project=dict(shots=[
            dict(actor='灯',speechMode='drive',line='台風が来た。',action='窓を開く。'),
            dict(actor='母',speechMode='drive',line='忘れ物を取りに戻るね。',action='廊下を走る。'),
            dict(actor='父',speechMode='drive',line='ドアを閉めるね。',action='庭へ出る。')],
            _clock=[dict(start=0,seconds=5,voiceStart=1,voiceLength=2),
                    dict(start=5,seconds=6,voiceStart=1,voiceLength=4),
                    dict(start=11,seconds=4,voiceStart=0,voiceLength=2)])
        result=scripts(project,30,direction(project,30))
        veo=result['04-Veo']
        self.assertIn('窓を開く',veo)
        self.assertIn('廊下を走る',veo)
        self.assertIn('At 1.00–3.00s',veo)
        self.assertIn('台風が来た。',veo)
        self.assertNotIn('忘れ物',veo)
        self.assertNotIn('庭へ出る',veo)
        self.assertNotIn('ドアを閉めるね。',veo)

    def test_vocal_source_keeps_instrumental_arrangement_on_music_only_profiles(self):
        project=dict(songKind='vocal',_score=dict(
            brief='Melodic J-rock. Twin distorted guitars, double kick, sharp snare, '
                  'strings and electronic bass. Resolve with a ringing final chord. Powerful female vocal.'))
        result=scripts(project,8,[])
        for provider in ('02-Kling','16-Vidu','17-LTX'):
            text=result[provider]
            for phrase in ('Instrumental backing','Melodic J-rock','Twin distorted guitars',
                           'strings and electronic bass','ringing final chord'):
                self.assertIn(phrase,text)
            self.assertNotIn('female vocal',text)
            self.assertNotIn('sings',text)
        project['shots']=[dict(actor='灯',speechMode='drive',line='見て。')]
        self.assertIn('Keep it below the dialogue.',scripts(project,8,[])['02-Kling'])

    def test_silence_and_dialogue_without_bgm(self):
        text=scripts(dict(songKind='none',_score=dict(brief='piano')),8,[])
        for route in ('01-Muse-Video','04-Veo','10-MiniMax-H3','17-LTX'):
            self.assertIn('Keep the scene silent.',text[route])
            self.assertNotIn('piano',text[route])
        project=dict(music='',shots=[dict(actor='灯',line='まだ早い。',speechMode='drive')])
        text=scripts(project,8,[])['02-Kling']
        self.assertIn('まだ早い。',text)
        self.assertIn('free of background music',text)
        self.assertNotIn('Keep the scene silent',text)

    def test_nonvideo_profile_cannot_be_exported(self):
        profile=Profile('11-GPT-Director',0,'Describe a shot list.',output='planning')
        with self.assertRaises(ValueError):
            prompt_for(profile,{},5,[])
        with patch('prompt_kit.PROFILES',PROFILES[:11]+(profile,)+PROFILES[11:]):
            with self.assertRaises(ValueError):
                scripts({},5,[])
