import unittest, tempfile, wave
from pathlib import Path
from unittest.mock import patch
import yue
from mv_worker import check_score_tail

class TestScore(unittest.TestCase):
    def test_unavailable(self):
        with patch.object(yue,'status',return_value={'ready':False}):
            with self.assertRaisesRegex(ValueError,'YuE2'):
                yue.score(None,None,{},None,None)
        with self.assertRaisesRegex(ValueError,'利用条件'):
            yue.install(None,None,None,False)
    def test_ending(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'end.wav'
            for sample,warning in [(b'\x00\x00',False),(b'\x00\x50',True)]:
                with wave.open(str(p),'wb') as w:
                    w.setparams((2,2,48000,0,'NONE','NONE'))
                    w.writeframes(sample*96000)
                self.assertEqual(check_score_tail(p),warning)
