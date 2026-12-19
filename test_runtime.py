from pathlib import Path
import io,tempfile,unittest,zipfile,hashlib
import numpy as np
from unittest.mock import patch
import studio_runtime as rt, installer, worker
from skill_archive import production_skill_zip,SKILLS,FILES
from finish import options,mix
from graphs import score
from credits import preview_card
from frame_audit import visual_events

class SetupRuntime(unittest.TestCase):
    def setUp(self):
        t=tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.home=Path(t.name)/'ComfyUI'
        self.home.mkdir()
        self.log=[]
    def emit(self,**kw):self.log.append(kw)
    def test_pack(self):
        rt.add_nodes(self.home,list(rt.NODES),self.emit,lambda:None)
        self.assertEqual(rt.status(self.home)['absent'],[])
        with self.assertRaisesRegex(ValueError,'同名'):
            rt.add_nodes(self.home,list(rt.NODES),self.emit,lambda:None)
        with zipfile.ZipFile(rt.ROOT/'studio-nodes.zip') as z:
            for s in z.namelist():
                self.assertFalse(s.endswith(('.bak','.json','.pem','.env')))
                if s.endswith('.py'):compile(z.read(s),s,'exec')
    def test_preserve_installation(self):
        (self.home/'model').write_bytes(b'old')
        with patch.object(rt,'core') as create,self.assertRaisesRegex(ValueError,'別のデータ'):
            rt.prepare(self.home,self.emit,lambda:None,{'online':False})
        create.assert_not_called()
        self.assertEqual((self.home/'model').read_bytes(),b'old')
    def test_pause_hash_storage(self):
        with self.assertRaises(InterruptedError):
            rt.add_nodes(self.home,list(rt.NODES),self.emit,lambda:(_ for _ in ()).throw(InterruptedError()))
        self.assertFalse(list((self.home/'custom_nodes').iterdir()))
        with patch.object(rt,'PACK','invalid'),self.assertRaisesRegex(ValueError,'SHA'):
            rt.add_nodes(self.home,list(rt.NODES),self.emit,lambda:None)
        with patch.object(rt,'disk',return_value=1),self.assertRaisesRegex(ValueError,'容量'):
            rt.prepare(self.home.parent/'new',self.emit,lambda:None,{'online':False})
    def test_ace_only(self):
        view=dict(online=True,items=[dict(group='ACE',size=21,status='未導入',partial=1)],live=sorted(installer.ace_nodes()))
        with patch.object(installer,'inventory',return_value=view),patch.object(rt,'prepare') as prep,patch.object(installer,'models') as models,patch.object(installer,'emit',self.emit):
            installer.run('Music')
        models.assert_called_once_with('ACE')
        self.assertEqual(prep.call_args.args[-2:],(False,20))
        self.assertEqual(len(installer.ace_nodes()),8)
        self.assertFalse(installer.ace_nodes()-installer.required_nodes())
    def test_start_reuses_live_comfy_before_checking_installation(self):
        with patch.object(rt,'live_nodes',return_value={'LoadImage','SaveImage'}), \
             patch.object(rt.subprocess,'Popen') as launch:
            rt.start(self.home,set(),self.emit,lambda:None)
        launch.assert_not_called()
        self.assertEqual(self.log[-1]['stage'],'ComfyUI 接続済み')

    def test_missing_installation_does_not_start_or_create_files(self):
        with patch.object(rt,'live_nodes',return_value=set()),patch.object(rt.subprocess,'Popen') as launch:
            rt.start(self.home,set(),self.emit,lambda:None,automatic=True)
        launch.assert_not_called()
        self.assertEqual(list(self.home.iterdir()),[])
        self.assertIn('導入状況',self.log[-1]['stage'])

    def test_download_package_keeps_skill_folder_and_current_contents(self):
        with zipfile.ZipFile(io.BytesIO(production_skill_zip())) as archive:
            self.assertEqual(archive.namelist(),list(FILES))
            for name in FILES:self.assertEqual(archive.read(name),(SKILLS/name).read_bytes())

    def test_local_persistent_change_is_flagged_inside_a_cut(self):
        frames = np.full((24, 54, 96), 55, dtype=np.uint8)
        frames[14:, :18, :24] = 150
        self.assertEqual([(event['kind'], event['frame']) for event in visual_events(frames, [0, 24])],
                         [('localChange', 14)])
        self.assertEqual(visual_events(frames, [0, 14, 24]), [])

    def test_gradual_local_change_does_not_trigger_jump_warning(self):
        frames = np.full((24, 54, 96), 55, dtype=np.uint8)
        for index, frame in enumerate(frames):
            frame[:18, :24] = 55 + index * 4
        self.assertEqual(visual_events(frames, [0, 24]), [])

    def test_trailer_end_graphic_keeps_approved_title_and_author(self):
        out = self.home.parent/'pv.ass'
        worker.subtitle(out,'',0,2)
        preview_card(out,{'pvOverlay':{'role':'end','treatment':'noir'},'screenText':'手紙を預けないで'},dict(title='港に、霧がかかる。',author='作・NOVA',showAuthor=True),2,worker.timestamp)
        text = out.read_text()
        self.assertNotIn('次回',text)
        self.assertNotIn('\\nDialogue:',text.split('[Events]',1)[0])
        for word in ('手紙を預けないで','港に、霧がかかる。','作・NOVA',r'\move(',r'\fad('):
            self.assertIn(word,text)

    def test_controls(self):
        p=dict(title='題名',author='作者',showWatermark=True,watermark='任意の末尾',finish=dict(creditSide='right',captionSize=52,captionColor='#331100',captionPosition='top',markSide='left',markTime=.5,fadeIn=.5,fadeOut=0,musicGain=9))
        s=self.home.parent/'line.ass';o=options(p)
        worker.subtitle(s,'テスト',0,2,o)
        worker.marks(s,p,0,3,3)
        for t in ('JP,52,&H00001133',',8,38,38,36,1','1242,23','37,692','0:00:02.50'):self.assertIn(t,s.read_text())
        self.assertIn('volume=0.09,afade=t=in:st=0:d=0.5',mix(o,4))
        self.assertNotIn('afade=t=out',mix(o,4))
        data=score('abc','tt',48,90,135)['2']['inputs']
        self.assertEqual([data[k] for k in ('duration','seed','bpm')],[48,90,135])
