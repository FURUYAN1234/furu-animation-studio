import io, tempfile, unittest, hashlib
from pathlib import Path
from contextlib import redirect_stdout
from unittest.mock import patch
import installer as inst, bootstrap
from test_installer import Stream


class SetupTests(unittest.TestCase):
    def setUp(self):
        dst = tempfile.TemporaryDirectory()
        self.addCleanup(dst.cleanup)
        self.base = Path(dst.name)
        self.blob = b'animation'*160000
        self.entries = [dict(group=g, path=g+'.bin', url=g, size=len(self.blob),
                             sha256=hashlib.sha256(self.blob).hexdigest())
                        for g in ['H3', 'ACE', 'AnimeSharpV2', 'Blender']]
        mocks = patch.multiple(inst, BASE=self.base, TOOLS=self.base, CAT=self.entries,
                               STOP=self.base/'pause', emit=inst.emit)
        mocks.start()
        self.addCleanup(mocks.stop)

    def test_default_batch_and_resume(self):
        (self.base/'ACE.bin').write_bytes(self.blob)
        (self.base/'H3.part').write_bytes(self.blob[:600])
        requests = []
        def fetch(url, offset):
            requests.append((url, offset))
            return Stream(self.blob, offset)
        original = inst.install
        out = io.StringIO()
        with redirect_stdout(out), patch.object(inst, 'emit', bootstrap.progress), patch.object(
                inst, 'install', lambda m, tick: original(m, tick, fetch)):
            inst.run('Required')
            inst.run('Required')
        self.assertEqual(requests, [('H3', 600), ('AnimeSharpV2', 0)])
        self.assertFalse((self.base/'Blender.bin').exists())
        for phrase in ['[2/2]', '100.0%', 'SHA-256', '導入完了', '導入済み']:
            self.assertIn(phrase, out.getvalue())

    def test_wrong_size_never_overwrites(self):
        (self.base/'ACE.bin').write_bytes(b'other')
        with self.assertRaisesRegex(ValueError, '上書き'), patch.object(inst,'install') as download:
            inst.run('Required')
        download.assert_not_called()
        self.assertEqual((self.base/'ACE.bin').read_bytes(), b'other')

    def test_explicit_consent(self):
        view = dict(folder=str(self.base), online=True, missing=[], free=10**11,
                    items=[inst.inspect(m) for m in self.entries[:3]])
        with patch.object(inst,'inventory',return_value=view), patch.object(inst,'run') as run, \
             patch('sys.stdin.isatty',return_value=True), patch('builtins.input',side_effect=['n','y']) as prompt, \
             redirect_stdout(io.StringIO()):
            bootstrap.setup(True)
            prompt.assert_not_called()
            bootstrap.setup()
            run.assert_not_called()
            bootstrap.setup()
            run.assert_called_once_with('Required')
