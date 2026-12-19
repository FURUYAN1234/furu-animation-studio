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


class CityCamera(unittest.TestCase):
 def test_matching_preserves_orientation_while_following_the_subject(self):
    from scene_geometry import matched_camera

    shared=dict(yaw=90,pitch=0,radius=4,fov=38,shiftX=0,shiftY=0)
    track=[dict(shared,frame=0,offset=[0,0,0]),dict(shared,frame=4,offset=[0,8,2])]
    frames=matched_camera(5,track,16/9,anchor=[0,40,0])
    self.assertEqual(frames[0]["target"],(0,1.55,-40))
    self.assertEqual(frames[2]["target"],(0,2.55,-44))
    self.assertEqual(frames[4]["target"],(0,3.55,-48))
    for row in frames:
        np.testing.assert_allclose(np.array(row["target"])-row["eye"],[-4,0,0],atol=1e-8)

 def test_sparse_preview_retains_duration_and_only_reuses_its_own_frames(self):
    from scene_worker import expand_proxy

    with tempfile.TemporaryDirectory() as temporary:
        directory=Path(temporary)
        output=directory/"blender"
        output.mkdir()
        for frame in (1,5,9):
            (output/f"frame_{frame:04}.png").write_text(str(frame))
        expand_proxy(directory,10,4)
        paths=sorted(output.iterdir())
        self.assertEqual([path.read_text() for path in paths],["1"]*4+["5"]*4+["9"]*2)
        self.assertEqual(paths[0].stat().st_ino,paths[3].stat().st_ino)

 def test_solve_rejects_mismatched_media_before_calling_upstream(self):
    from scene_camera import load_bundle

    with tempfile.TemporaryDirectory() as temporary:
        bundle=Path(temporary)/"marks.json"
        bundle.write_text(json.dumps({"schemaVersion":1,"sourceAssetId":"different","fps":24,
                                      "frameMap":{"1":0,"2":10},"scene":{}}))
        with self.assertRaisesRegex(ValueError,"元動画"):
            load_bundle(bundle,"selected",(640,360),24,0,10)


class SubjectUpscale(unittest.TestCase):
 def test_separate_comfy_interpreter_receives_only_upscale_command(self):
    from unittest.mock import patch
    import scene_worker

    with tempfile.TemporaryDirectory() as temporary:
        root=Path(temporary)
        comfy_python=root/".venv/bin/python"
        comfy_python.parent.mkdir(parents=True)
        fallback=root/"studio-python"
        clip,enhanced=root/"input.mp4",root/"result.mp4"
        clip.write_text("source frames")
        comfy_python.write_text(
            '#!/bin/sh\n[ "$1" = -u ] && [ "${2##*/}" = upscale.py ] && [ "$#" -eq 5 ] || exit 4\n'
            'cp -- "$3" "$4"\n')
        fallback.write_text("""#!/bin/sh
echo '{"error":"Studio Python sentinel"}'
exit 1
""")
        for interpreter in (comfy_python,fallback):
            interpreter.chmod(0o700)
        with patch.object(scene_worker,"HOME",root), patch.object(scene_worker.sys,"executable",str(fallback)):
            scene_worker.upscale_subject(clip,enhanced,2)
            self.assertEqual(enhanced.read_bytes(),clip.read_bytes())
            enhanced.unlink()
            comfy_python.chmod(0o600)
            with self.assertRaisesRegex(ValueError,"Studio Python sentinel"):
                scene_worker.upscale_subject(clip,enhanced,2)
            self.assertFalse(enhanced.exists())
