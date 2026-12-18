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
        self.assertEqual((r['texts'],r['images']),(12,4))
        for txt in (dest/PROMPTS).glob('*.txt'):
            s=txt.read_text('utf8')
            for word in ['雨を強く','踏切','0.00–1.00s']:self.assertIn(word,s)
            self.assertNotIn('private',s)
        for img in (dest/IMAGES).glob('*.png'):self.assertEqual(img.read_bytes()[1:4],b'PNG')
        with self.assertRaises(ValueError):make_materials(f,dest,{},'https://example.invalid/private')
 def test_private(self):
    for s in ['Bearer credentials','password: test','C:/Users/Example','/home/address','https://example.invalid']:
        self.assertFalse(plain(s))

 def test_preserve(self):
    from prompt_kit import scripts,performance
    project=dict(title='雨',showTitle=True,showWatermark=True,watermark='Studio ABC',showAuthor=True,author='Aさん',shots=[dict(actor='灯',line='雨だね。',style='静かに',screenText='六月')],_clock=[dict(start=1,voiceStart=.2,voiceLength=2)],lyrics=[dict(text='はしれ',**{'from':.15,'to':.88})],_score=dict(bpm=160,brief='guitar'))
    result=scripts('雨','1920×1080',5,performance(project,5),'')
    self.assertEqual(len(result),12)
    for value in result.values():
        for word in ['雨','guitar','160 BPM','Aさん','Studio ABC','灯','雨だね。','1.200–3.200s','はしれ','0.150–0.880s','Lip-sync','六月','subtitle','静かに']:self.assertIn(word,value)
        self.assertNotIn('Leave lettering',value)
    project.update(showTitle=False,showAuthor=False,showWatermark=False,subtitles=False)
    body=' '.join(performance(project,5))
    for word in ('display title','display author','display closing credit','display verbatim subtitle'):self.assertNotIn(word,body)
    self.assertIn('雨だね。',body)
 def test_credit_timing(self):
    from prompt_kit import performance
    p=dict(titleCues=[dict(start=24,end=48)],title='夏至',durationFrames=96,showWatermark=True,watermark='END')
    body=' '.join(performance(p,4))
    self.assertIn('1.000–2.000s display title',body)
    self.assertIn('2.667–4.000s display closing credit',body)
