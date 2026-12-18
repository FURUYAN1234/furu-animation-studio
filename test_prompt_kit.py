import unittest,tempfile,subprocess
from pathlib import Path
from prompt_kit import make_materials,plain,PROMPTS,IMAGES

class Kit(unittest.TestCase):
 def test_handoff(self):
    with tempfile.TemporaryDirectory() as d:
        dest=Path(d)
        f=dest/'anime.mp4'
        subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=s=160x90:r=24','-frames:v','24','-threads','1',str(f)],check=True)
        r=make_materials(f,dest,dict(title='雨',cuts=[dict(label='踏切',frames=24,reviewNote='private')]),'雨を強く')
        self.assertEqual((r['texts'],r['images']),(18,4))
        guide=dest/PROMPTS/'最初に読む_貼り付け方.txt'
        for name in ['Gemini','Veo','共通版','本文だけ','Pikaframes','歌詞字幕']:
            self.assertIn(name,guide.read_text('utf8'))
        for txt in (dest/PROMPTS).glob('[0-9]*.txt'):
            s=txt.read_text('utf8')
            for word in ['雨を強く','踏切','0.00–1.00s']:self.assertIn(word,s)
            self.assertNotIn('private',s)
        for img in (dest/IMAGES).glob('*.png'):self.assertEqual(img.read_bytes()[1:4],b'PNG')
        with self.assertRaises(ValueError):make_materials(f,dest,{},'https://example.invalid/private')
 def test_private(self):
    for s in ['Bearer credentials','password: test','C:/Users/Example','/home/address','https://example.invalid']:
        self.assertFalse(plain(s))

 def test_routes(self):
    from prompt_kit import scripts,PROFILES
    p=dict(title='雨',showTitle=True,showWatermark=True,watermark='Studio ABC',showAuthor=True,author='Aさん',shots=[dict(actor='灯',speechMode='drive',line='雨だね。',style='静かに',screenText='六月')],_clock=[dict(start=1,voiceStart=.2,voiceLength=2)],lyrics=[dict(text='はしれ',**{'from':.15,'to':.88})],_score=dict(bpm=160,brief='guitar, female vocals, はしれ'))
    r=scripts(p,5,['庭を走る。'],'雨を強く。歌詞は秘密の歌。')
    self.assertEqual(len(r),18)
    for route,value in r.items():
        code=int(route[:2])
        for word in ['雨を強く','庭を走る']:self.assertIn(word,value)
        self.assertNotIn('秘密の歌',value)
        for word in ['雨だね。','guitar','160 BPM','Aさん','Studio ABC','灯','Lip-sync','六月','subtitle','静かに']:
            self.assertEqual(word in value,(code in (1,2,4,5,9,10,12,13,15,16,17) and not (code==13 and word in ('guitar','160 BPM'))),(word,route))
        for word in ['はしれ','lyric subtitle','female vocals']:
            self.assertEqual(word in value,code in (5,9,10),(word,route))
    self.assertIn('1.20–3.20s',r['02-Kling'])
    self.assertIn('<d>[Japanese] 雨だね。</d>',r['10-MiniMax-H3'])
    self.assertIn('0.15–0.88s',r['09-Wan'])
    p.update(showTitle=False,showAuthor=False,showWatermark=False,subtitles=False)
    for text in scripts(p,5,[]).values():
        for word in ('display title','display author','display closing credit','subtitle'):self.assertNotIn(word,text)

 def test_offscreen(self):
    from prompt_kit import scripts
    p=dict(shots=[dict(actor='母',speechMode='off',line='見て。')])
    for name,s in scripts(p,5,[]).items():
        if '見て。' in s:
            self.assertIn('closed',s)
            self.assertNotIn('Lip-sync',s)
    p['shots'][0]['style']='囁き'
    self.assertNotIn('見て。',scripts(p,5,[])['01-Muse-Video'])

 def test_song(self):
    from prompt_kit import scripts
    p=dict(songKind='vocal',captionMode='none',_score=dict(lyrics='[Verse]\n光れ！'))
    for name,s in scripts(p,8,[]).items():
        self.assertEqual('光れ！' in s,int(name[:2]) in (5,9,10))
        self.assertNotIn('subtitle',s)
    p['songKind']='instrumental'
    for s in scripts(p,8,[]).values():self.assertNotIn('光れ！',s)
 def test_credit_timing(self):
    from prompt_kit import display_cards
    p=dict(titleCues=[dict(start=24,end=48)],title='夏至',durationFrames=96,showWatermark=True,watermark='END')
    body=' '.join(display_cards(p,4))
    self.assertIn('1.000–2.000s display title',body)
    self.assertIn('2.667–4.000s display closing credit',body)

 def test_long_hailuo(self):
    from prompt_kit import scripts
    result=scripts({},90,[str(i)+' 朝の空'*85 for i in range(24)])['08-Hailuo']
    sections=result.split('-----')
    self.assertTrue(len(sections)>1)
    self.assertTrue(all(len(part.strip())<=2000 for part in sections))
    for i in range(24):self.assertIn(str(i)+' 朝の空',result)
