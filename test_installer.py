import hashlib,unittest,tempfile
from unittest.mock import patch
from types import SimpleNamespace
from pathlib import Path
import installer as m

class Stream:
    def __init__(self,blob,off):
        self.status_code=206 if off else 200
        self.headers={'Content-Range':f'bytes {off}-{len(blob)-1}/{len(blob)}','Content-Length':str(len(blob)-off)}
        self.data=blob[off:]
    def __enter__(self):return self
    def __exit__(self,*args):pass
    def iter_content(self,n):
        for i in range(0,len(self.data),n):yield self.data[i:i+n]

class Verify(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        b=Path(folder.name);self.f=b/'weight.safetensors';self.part=b/'weight.part'
        mocks=patch.multiple(m,BASE=b,STOP=b/'pause')
        mocks.start();self.addCleanup(mocks.stop)
        self.data=b'123456789'*270000
        self.entry=dict(group='H3',url='fixture',path=self.f.name,size=len(self.data),sha256=hashlib.sha256(self.data).hexdigest())
        self.events=[]
    def go(self,server):
        m.install(m.inspect(self.entry),lambda *event:self.events.append(event),server)
    def test_resume(self):
        self.part.write_bytes(self.data[:15000])
        def resume(url,n):
            self.assertEqual(n,15000);return Stream(self.data,n)
        self.go(resume)
        self.assertEqual(self.f.read_bytes(),self.data)
        self.assertFalse(self.part.exists())
        self.assertEqual(self.events[-1][0],'検証済み')
    def test_ignored_range(self):
        self.part.write_bytes(b'bad')
        self.go(lambda *a:Stream(self.data,0))
        self.assertEqual(self.f.read_bytes(),self.data)
    def test_corrupt_quarantine(self):
        with self.assertRaisesRegex(ValueError,'SHA-256'):self.go(lambda *a:Stream(bytes(len(self.data)),0))
        self.assertFalse(self.f.exists());self.assertFalse(self.part.exists())
    def test_existing(self):
        self.f.write_bytes(self.data);self.go(None)
        self.f.write_bytes(b'other')
        with self.assertRaisesRegex(ValueError,'既存'):self.go(None)
        self.assertEqual(self.f.read_bytes(),b'other')
    def test_pause(self):
        class Paused(Stream):
            def iter_content(self,n):
                yield self.data[:n];m.STOP.touch();yield self.data[n:]
        with self.assertRaises(InterruptedError):self.go(lambda *a:Paused(self.data,0))
        self.assertEqual(self.part.stat().st_size,1024**2)
        m.STOP.unlink();self.go(lambda u,n:Stream(self.data,n))
        self.assertEqual(self.f.read_bytes(),self.data)
    def test_mismatch(self):
        self.part.write_bytes(b'ab')
        with self.assertRaisesRegex(ValueError,'再開位置'):self.go(lambda u,n:Stream(self.data,n+1))
        self.assertEqual(self.part.read_bytes(),b'ab')
    def test_remote(self):
        for url in ['http://huggingface.co/a','https://127.0.0.1/a','https://huggingface.co.evil.test/a']:
            with self.assertRaisesRegex(ValueError,'未許可'):m.source(url,0)
    def test_disk(self):
        with patch.object(m.shutil,'disk_usage') as mock:
            mock.return_value.free=0
            with self.assertRaisesRegex(ValueError,'空き容量'):m.run('ACE')
    def test_old_python_delegates_only_3d_mutations(self):
        with patch.object(m,'tarfile',SimpleNamespace()), patch.object(
            m.os,'execv',side_effect=SystemExit(42)
        ) as launch, patch.object(m.three_tools,'ensure') as ensure:
            with self.assertRaisesRegex(SystemExit,'42'):
                m.install_three('ThreeToolsRepair','{"id":"blender-anything"}')
            launch.assert_called_once_with(
                '/usr/bin/python3',['/usr/bin/python3','-E','-B','-u',str(m.ROOT/'three_tools.py'),
                                    'repair','blender-anything','--from-studio'],
            )
            ensure.assert_not_called()

if __name__=='__main__':unittest.main()
