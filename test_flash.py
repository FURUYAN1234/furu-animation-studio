from unittest import TestCase
from unittest.mock import patch
from pathlib import Path
from tempfile import TemporaryDirectory
import flash, studio_runtime, installer
class Music(TestCase):
 def test_refuse(self):
    with self.assertRaises(ValueError):flash.install(print,lambda:None)
 def test_current(self):
    self.assertEqual(flash.version('v0.1.1'),(0,1,1))
    for value in ('../tmp','v2.2.1-rc.1','1.1','v2.2.2/'):
        with self.assertRaises(ValueError):flash.version(value)
 def test_protect(self):
    with TemporaryDirectory() as d, self.assertRaises(ValueError):
        studio_runtime.maintain(Path(d),print,lambda:None)
 def test_groups(self):
    with patch.object(flash,'install') as call, patch.object(installer,'models') as files, patch.object(installer,'check'):
        installer.run('FlashUpdate',True)
        self.assertEqual(call.call_args.args[-2:],(True,True))
        files.assert_not_called()
        installer.run('RequiredFlash',True)
        files.assert_called_once_with('Visual')
 def test_update_digest(self):
    with patch.object(flash.requests,'get') as get,patch.object(flash,'status',return_value={'version':flash.VERSION}):
        get.return_value.json.return_value={'tag_name':flash.VERSION,'assets':[dict(name=flash.NAME,digest='sha256:'+'a'*64)]}
        with self.assertRaises(ValueError):flash.release(True)
    self.assertNotIn('TextEncodeAceStepAudio1.5',installer.required_nodes(False))
