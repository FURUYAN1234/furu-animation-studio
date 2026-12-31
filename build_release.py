import re,hashlib,json,subprocess,io,tarfile,zipfile,sys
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
    version=json.loads(files['package.json'])['version']
    if not re.fullmatch(r'[0-9][.][0-9][.][0-9]',version):
        raise ValueError('Expected a single ASCII digit for each version component')
    if tag!='v'+version:raise ValueError('Tag does not match package version')
    if ('FURU ANIMATION STUDIO　/　'+version+' <span>').encode() not in files['studio.html']:
        raise ValueError('The editor footer does not match the package version')
    for required in ['ffmpeg-skill.mjs','downloads.mjs','NodeSetup.cmd','flash.py','yue.py','NOTICE','LICENSE-ACE-Music.txt','Update.cmd','appearance.py','review.mjs','frame_audit.py','studio-nodes.zip','hardware.py','bootstrap.py','studio_runtime.py','finish.py','sound.py','effects.py','manual.pdf','mv-plan.mjs','mv-ui.js','mv_worker.py','mv_visual.py','skill_archive.py','skill/furu-animation-studio/SKILL.md','skill/furu-animation-studio/agents/openai.yaml']:
        if not files.get(required):raise ValueError('Missing '+required)
    for required in ('fx-manifest.json','fx-plan.mjs','fx-runtime.mjs','fx-install.mjs','fx_worker.py','fx_bake.py','infinigen.lock','genesis.lock','assets/fx-view.br','assets/fx-physics.br','assets/LICENSE-fx.txt','FX-NOTICE.md','start.bat','WindowsBootstrap.cmd','WindowsSetup.ps1','windows-runtime.mjs','studio-hardware.json',
                     'skill/creative-video-direction/SKILL.md', 'skill/furu-animation-studio/3D.md',
                     'skill/furu-animation-studio/shared_3d.py', 'skill/furu-animation-studio/tools.json',
                     'scene-plan.mjs','scene-projects.mjs','scene-assets.mjs','scene-direction.mjs','scene-render.mjs',
                     'scene_geometry.py','scene_worker.py','scene_matte.py','blender_scene.py','formframe-setup.mjs','scene-tools.json','mv-direction.mjs','mv-concepts.mjs',
                     'assets/formframe-probe.glb','assets/three-view.mjs','assets/LICENSE-three.txt',
                     'prompt-kit.mjs','prompt_kit.py','three-job.mjs','three-plan.mjs','three-ui.js','three-view.js','three_stage.py','three_audit.py',
                     'three_tools.py','three_tools_lock.py','background-ui.js',
                     'mv-logo.mjs','mv_logo_asset.py','mv_title.py','muse.mjs','continuity.py','routing.mjs','local-speech.mjs','openai-dialogue.mjs','vendor/ws/index.js','vendor/ws/LICENSE','vendor/ws/lib/websocket.js',
                     'blender_city.py','city_camera.py','blender_physics.py','scene_camera.py'):
        if not files.get(required):raise ValueError('Missing '+required)
    files['SHA256SUMS.json']=(json.dumps({k:digest(v) for k,v in files.items()},sort_keys=True,indent=2)+'\n').encode()
    dest=out/f'FURU-Animation-Studio-v{version}.zip'
    with zipfile.ZipFile(dest,'x',compression=zipfile.ZIP_DEFLATED) as z:
        for name,data in sorted(files.items()):
            entry=zipfile.ZipInfo(dest.stem+'/'+name)
            entry.external_attr=0o100644<<16
            z.writestr(entry,data,compress_type=zipfile.ZIP_DEFLATED)
    print(len(files),dest,digest(dest.read_bytes()))
build(tag)
