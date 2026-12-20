from pathlib import Path
import subprocess
import tempfile
import unittest
import cv2 as cv
import numpy as np

from continuity import broken, repair, validate_muse
from graphs import animate, reference


def pan():
    base=np.full((90,160),92,np.uint8)
    base[8:80,40:100]=188
    base[42:70,10:40]=15
    base[15:39,62:84]=55
    base[18:32,118:134]=205
    return [np.roll(base,2*i,axis=1) for i in range(12)]


class ContinuityTests(unittest.TestCase):
    def test_steady_hold_flash_and_edit(self):
        a,b,c,d,e=pan()[:5]
        for group in ([a,b,c,d,e],[a,b,b,b,c],[a,a,b,b,c],
                      [a,b,255-c,255-d,255-e],[a,b,np.full_like(c,255),d,e]):
            self.assertFalse(broken(group))
        self.assertTrue(broken([a,b,np.zeros_like(c),d,e]))
        self.assertTrue(broken([a,b,b,d,e]))
        self.assertTrue(broken([a,b,d,d,e]))

    def test_repaired_video(self):
        with tempfile.TemporaryDirectory() as td:
            src=Path(td)/'src.mp4'
            dst=Path(td)/'out.mp4'
            frames=pan()
            frames[6]=np.zeros_like(frames[6])
            subprocess.run(['ffmpeg','-v','error','-nostdin','-f','rawvideo','-pixel_format','gray',
                             '-video_size','160x90','-framerate','24','-i','pipe:0','-c:v','libx264','-pix_fmt','yuv420p',str(src)],
                             input=np.stack(frames).tobytes(),check=True)
            reports=[]
            self.assertEqual(repair(src,dst,lambda **kw:reports.append(kw)),dst)
            self.assertEqual(reports[0]['repairedFrames'],[6])
            reader=cv.VideoCapture(str(dst))
            try:
                self.assertEqual(reader.get(cv.CAP_PROP_FRAME_COUNT),12)
                self.assertEqual(reader.get(cv.CAP_PROP_FPS),24)
                reader.set(cv.CAP_PROP_POS_FRAMES,6)
                self.assertLess(np.abs(reader.read()[1][:,:,0].astype(float)-pan()[6]).mean(),6)
            finally:reader.release()
            with self.assertRaises(ValueError):validate_muse(src,12,False)

    def test_h3_opening_is_one_take(self):
        for fn,extra in [(animate,[]),(reference,['A skater'])]:
            g=fn('key.png',*extra,'Glides forward.',5,12,'take')
            prompt=g['138']['inputs']['external_h3_prompt']
            self.assertIn('00:00.000-00:05.000',prompt)
            self.assertNotIn('00:01.000-',prompt)
            self.assertIn('Glides forward.',prompt)
