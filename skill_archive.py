"""Package the bundled public production skill for download."""

import base64
import io
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

SKILLS = Path(__file__).resolve().parent / 'skill'
FILES = ('furu-animation-studio/SKILL.md', 'furu-animation-studio/agents/openai.yaml',
         'creative-video-direction/SKILL.md',
         'furu-animation-studio/3D.md', 'furu-animation-studio/shared_3d.py',
         'furu-animation-studio/tools.json')


def production_skill_zip():
    buffer = io.BytesIO()
    with ZipFile(buffer, 'w') as archive:
        for name in FILES:
            entry = ZipInfo(name)
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, (SKILLS / name).read_bytes(), compress_type=ZIP_DEFLATED)
    return buffer.getvalue()


if __name__ == '__main__':
    archive = production_skill_zip()
    print(json.dumps({'zip': base64.b64encode(archive).decode('ascii')}))
