import json,unittest,tempfile,wave
from pathlib import Path
from finish import mix,options
from sound import soundtrack
import numpy as np
import subprocess
class Mix(unittest.TestCase):
 def test_mute(self):
    f=mix(options({}),2,[(0,80),(.8,50),(1.2,0)])
    out=subprocess.check_output(['ffmpeg','-v','error','-f','lavfi','-i','anullsrc=d=2','-f','lavfi','-i','sine=d=2','-filter_complex',f,'-map','[m]','-ac','1','-ar','48000','-f','f32le','-'])
    a=np.frombuffer(out,dtype='<f4')
    self.assertGreater(max(abs(a[:20000])),.001)
    self.assertLess(max(abs(a[-24000:])),.00001)
    with self.assertRaises(ValueError):mix(options({}),2,[(0,150)])
 def test_effects(self):
    with tempfile.TemporaryDirectory() as tmp:
        f=Path(tmp)/'out.wav'
        soundtrack(dict(ambience='rain',fx=['clang','splash','gate','thud','switch','steps','wheels','cough']),None,1,0,1,f)
        with wave.open(str(f)) as w:
            self.assertEqual((w.getnchannels(),w.getnframes()),(2,48000))
            self.assertGreater(np.frombuffer(w.readframes(48000),dtype='<i2').std(),25)
 def test_position_pan_and_cut(self):
    from effects import foley,KINDS
    for k in KINDS:
        s=dict(events=[dict(kind=k,percent=50,gain=75,pan=-100)])
        a=foley(s,1,np.random.default_rng(0))
        self.assertGreater(abs(a[24000:,0]).max(),.001,k)
        self.assertEqual(abs(a[:24000]).max(),0)
        self.assertEqual(abs(a[:,1]).max(),0)
        self.assertFalse(foley(dict(s,seEnabled=False),1,np.random.default_rng(0)).any())
    with self.assertRaises(ValueError):foley(dict(events=[dict(kind="steps",at=2)]),1,np.random.default_rng(1))
 def test_mute_keeps_voice(self):
    with tempfile.TemporaryDirectory() as tmp:
        wav=Path(tmp)/'voice.wav'
        subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','sine=d=1',str(wav)],check=True)
        results=[]
        for s in [{},dict(ambience='rain',events=[dict(kind='thud',at=.3)],seEnabled=False),dict(ambience='rain',events=[dict(kind='thud',at=.3)])]:
            out=Path(tmp)/'mix.wav'
            soundtrack(s,wav,1,0,1,out)
            results.append(out.read_bytes())
        self.assertEqual(results[0],results[1])
        self.assertNotEqual(results[0],results[2])


class SubjectMatte(unittest.TestCase):
 def test_continuity_distinguishes_fast_motion_from_a_jump(self):
    from scene_worker import inspect_subject_matte

    def matte(positions):
        frames=np.zeros((len(positions),27,48),dtype=np.uint8)
        for frame,x in enumerate(positions):
            if x is not None:
                frames[frame,5:23,x:x+7]=255
        return frames.tobytes()

    inspect_subject_matte(matte([4,8,12,16,20]),5)
    with self.assertRaisesRegex(ValueError,"フレーム 4.*急に飛び"):
        inspect_subject_matte(matte([11,12,13,19,15,16]),6)
    with self.assertRaisesRegex(ValueError,"フレーム 4.*分離"):
        inspect_subject_matte(matte([11,12,13,None,15,16]),6)
