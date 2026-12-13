"""Build a local node source pack from a reviewed ComfyUI installation, without credentials or configuration."""
from pathlib import Path
import hashlib, re, sys, zipfile
root=Path(sys.argv[1])/'custom_nodes'
files={}
def add(folder, source, patterns):
    for pat in patterns:
        matches=sorted(source.glob(pat))
        if not matches:raise ValueError(pat)
        for p in matches:
            if not p.is_file() or p.is_symlink() or not (p.resolve().is_relative_to(root.resolve()) or p.resolve()==root.resolve().parent/"comfy/llm_runtime.py"):raise ValueError(p.name)
            data=p.read_bytes()
            if re.search(rb'(/home/[^/]+/|[A-Z]:[/\\]Users[/\\]|sk-[A-Za-z0-9_-]{24}|AIza[A-Za-z0-9_-]{30}|ghp_\w{24}|BEGIN (?:RSA |OPENSSH )?PRIVATE KEY)',data,re.I):raise ValueError(p.name)
            files[folder+'/'+p.relative_to(source).as_posix()]=data
long='ComfyUI-MiniMax-H3-Long-Video'
add(long,root/long,['__init__.py','LICENSE','MODIFICATIONS_SUPER_FURU.md','minimax_h3_long_video/*.py','web/*.js'])
standard='comfyui-h3-standard-prompt'
add(standard,root/standard,['*.py','requirements.txt'])
sla='ComfyUI-H3-SLA-Attention'
plague=root/'ComfyUI-PlagueKind-Nodes'
add(sla,plague/sla,['*.py','sla/*.py'])
add(sla,plague,['LICENSE','LICENSE-APACHE-2.0.txt','THIRD_PARTY_NOTICES.md'])
audio='FURU-H3-AudioDrive'
add(audio,root/'comfyui-vrgamedevgirl',['VRGDG_MiniMaxH3AudioDrive.py','LICENSE'])
files[audio+'/__init__.py']=b'from .VRGDG_MiniMaxH3AudioDrive import NODE_CLASS_MAPPINGS, NODE_DISPLAY_NAME_MAPPINGS\n'
files[audio+'/SOURCE.txt']=b'vrgamegirl19/comfyui-vrgamedevgirl 3931613e73f226e5cd7a73651cdfbd1280bdc088\nSingle original module with a Studio registration shim. See LICENSE.\n'
files[sla+'/SOURCE.txt']=b'PlagueKind/ComfyUI-PlagueKind-Nodes 6ca3037bd16dc143b6d461c67c87a28ca8074063\nH3 SLA subset, local compatibility changes to sla/patch.py. See licenses and notices.\n'
qwen='qwen_rapid_jp'
add(qwen,root/qwen,['nodes.py'])
for n,f in [(standard,'lm_client.py'),(qwen,'nodes.py')]:
    add(n,root.parent/'comfy',['llm_runtime.py'])
    key=n+'/'+f
    s=files[key].decode()
    line=s.splitlines()[0]
    assert line.startswith('from comfy.llm_runtime import')
    fallback="""import importlib.util as _utils
from pathlib import Path as _Path
_spec=_utils.spec_from_file_location('studio_llm_runtime',_Path(__file__).with_name('llm_runtime.py'))
_runtime=_utils.module_from_spec(_spec)
_spec.loader.exec_module(_runtime)
"""
    for attr in line.split(' import ')[1].split(', '):fallback+=attr+'=_runtime.'+attr+'\n'
    files[key]=s.replace(line,fallback,1).encode()
files[qwen+'/__init__.py']=b"""from .nodes import H3VideoJapanesePromptLMStudio
NODE_CLASS_MAPPINGS={'H3VideoJapanesePromptLMStudio':H3VideoJapanesePromptLMStudio}
"""
with zipfile.ZipFile('studio-nodes.zip','w') as z:
    for name,data in sorted(files.items()):
        z.writestr(zipfile.ZipInfo(name),data,compress_type=zipfile.ZIP_DEFLATED)
print(len(files),hashlib.sha256(Path('studio-nodes.zip').read_bytes()).hexdigest())
