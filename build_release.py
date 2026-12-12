import hashlib,json,subprocess,io,tarfile,zipfile,sys
from pathlib import Path
tag=sys.argv[1]
out=Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
def digest(b):return hashlib.sha256(b).hexdigest()
def build(tag):
    blob=subprocess.check_output(['git','archive','--format=tar',tag])
    with tarfile.open(fileobj=io.BytesIO(blob)) as tf:
        files={p.name:tf.extractfile(p).read() for p in tf if p.isfile()}
    assert all(not p.startswith(('data/','sample','.env','adapter','register')) for p in files)
    assert b'\r\n' in files['Start.cmd']
    assert json.loads(files['package.json'])['version']=='0.1.0'
    files['SHA256SUMS.json']=(json.dumps({k:digest(v) for k,v in files.items()},sort_keys=True,indent=2)+'\n').encode()
    dest=out/'FURU-Animation-Studio-v0.1.0.zip'
    with zipfile.ZipFile(dest,'x',compression=zipfile.ZIP_DEFLATED) as z:
        for name,data in sorted(files.items()):
            entry=zipfile.ZipInfo(dest.stem+'/'+name)
            entry.external_attr=0o100644<<16
            z.writestr(entry,data,compress_type=zipfile.ZIP_DEFLATED)
    print(len(files),dest,digest(dest.read_bytes()))
build(tag)

