import unittest, tempfile, json,hashlib
from pathlib import Path
from unittest.mock import patch
import shots,upscale
class Finish(unittest.TestCase):
    def test_change_or_concurrent_cancel(self):
        with tempfile.TemporaryDirectory() as dd,patch.object(shots,'CACHE',Path(dd)):
            f=Path(dd)/'abc.job';f.write_text('first')
            shots.archive_job('abc','first','error')
            shots.archive_job('abc','first','error')
            self.assertFalse(f.exists())
            f.write_text('second')
            shots.archive_job('abc','first','error')
            self.assertEqual(f.read_text(),'second')
    def test_review(self):
        with tempfile.TemporaryDirectory() as dd,patch.object(shots,'CACHE',Path(dd)),patch.object(shots,'OUTPUT',Path(dd)):
            k='a'*24;self.assertIsNone(shots.reviewed(k))
            f=Path(dd)/'FURU_Animation/cuts'/(k+'-review-1.mp4');f.parent.mkdir(parents=True);f.write_bytes(b'selected')
            rec=Path(dd)/(k+'.review.json')
            rec.write_text(json.dumps(dict(key=k,take=1,reason="reviewed",sha256=hashlib.sha256(f.read_bytes()).hexdigest())))
            self.assertEqual(shots.reviewed(k),f)
            f.write_bytes(b'changed')
            with self.assertRaises(ValueError):shots.reviewed(k)
            rec.write_text(json.dumps(dict(key=k,take='../',reason='unsafe')))
            with self.assertRaises(ValueError):shots.reviewed(k)
    def test_no_silent_fallback(self):
        with patch.object(upscale,'inspect',return_value={'status':'未導入'}):
            with self.assertRaisesRegex(ValueError,'AnimeSharpV2'):upscale.weights()

    def test_ink_and_blink(self):
        from temporal import Align
        import numpy as np
        a=Align(180,120)
        cel=np.full((120,180,3),135,np.uint8)
        cel[30:60,40:90]=0
        out=a.blend(cel,[np.full_like(cel,128),np.full_like(cel,128)])
        self.assertEqual(out[42,55,0],0)
        self.assertLess(out[90,100,1],135)
        self.assertTrue(np.array_equal(a.blend(cel,[np.full_like(cel,250)]),cel))
