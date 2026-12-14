import unittest,tempfile
from pathlib import Path
from worker import timing,marks,subtitle,fit_hd,cmd,ff
class Dialogue(unittest.TestCase):
 def test_short_long_manual_and_silence(self):
    self.assertEqual(timing({'seconds':5,'lead':.1,'tail':.22},1.62),(47,.1))
    self.assertEqual(timing({'seconds':7,'lead':0,'tail':0},.5),(12,0))
    self.assertEqual(timing({'seconds':.5},0),(12,0))
    self.assertEqual(timing({'seconds':5,'timing':'manual','cue':1},1),(120,1))
    self.assertGreater(timing({'seconds':3,'timing':'manual'},12.76)[0]/24,12.76)
    with self.assertRaises(ValueError):timing({'lead':-1},2)
 def test_titles_independent_of_subtitles(self):
    with tempfile.TemporaryDirectory() as tmp:
        f=Path(tmp)/'m.ass'
        for at,expected in [(0,'作品'),(4,''),(8,'作者')]:
            subtitle(f,'',0,2)
            marks(f,{'title':'作品','watermark':'作者','showWatermark':True},at,2,10)
            text=f.read_text()
            self.assertEqual('作品' in text,expected=='作品');self.assertEqual('作者' in text,expected=='作者')
        subtitle(f,'',0,2)
        marks(f,{'title':'作品','watermark':'','showTitle':False},0,1,1)
        self.assertNotIn('Dialogue:',f.read_text())
        subtitle(f,'',0,2)
        marks(f,{'author':'非公開の作者','watermark':'非公開の末尾'},0,2,2)
        self.assertNotIn('非公開',f.read_text())
 def test_fit_hd(self):
    with tempfile.TemporaryDirectory() as tmp:
        f=Path(tmp)/'a.mp4'
        ff('-f','lavfi','-i','color=red:s=2048x1152:r=24','-t','0.25','-threads',2,f)
        from unittest.mock import patch
        import worker
        with patch.object(worker,'CACHE',Path(tmp)):
            dst=fit_hd(f)
            self.assertEqual(cmd('ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',dst).strip(),'1920,1080')
            self.assertEqual(fit_hd(dst),dst)
 def test_independent_author_and_persistent_text(self):
    from credits import message
    from worker import timestamp
    with tempfile.TemporaryDirectory() as tmp:
        f=Path(tmp)/'m.ass'
        for title in (True,False):
            for author in (True,False):
                subtitle(f,'',0,3)
                marks(f,dict(title='作品',showTitle=title,author='作家',showAuthor=author,watermark='工房',showWatermark=False),0,3,3)
                message(f,dict(screenText='速報\n名前{\\pos(0,0)}'),3,0,timestamp)
                s=f.read_text()
                self.assertEqual('作品' in s,title);self.assertEqual('作家' in s,author)
                self.assertNotIn('工房',s);self.assertIn('速報',s);self.assertNotIn(r'\pos(0,0)',s)
