"""Pinned, optional 3D dependencies for Studio. Downloads go to Studio's local data only."""
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent
TOOLS = ROOT / "data/tools/studio-3d"

@dataclass(frozen=True)
class Tool:
    id: str
    name: str
    revision: str
    repository: str
    url: str
    size: int
    sha256: str
    format: str
    entry: str
    installed_limit: int

    @property
    def folder(self):
        return f"{self.id}-{self.revision}-{self.sha256[:12]}"

    @property
    def archive(self):
        return self.url.rsplit("/", 1)[-1]


CATALOG = (
    Tool("blender", "Blender 5.3.1", "5.3.1", "https://www.blender.org/",
         "https://download.blender.org/release/Blender5.3/blender-5.3.1-linux-x64.tar.xz",
         405880728, "32949925325bb85ee4273ea4c05841aa7abad81c5549c1543409f6824bc182fe",
         "tar", "blender", 2 * 1024**3),
    Tool("3d-world-building", "3DWorldBuilding.skill", "v1.0.0",
         "https://github.com/Newzil-git/3DWorldBuilding.skill",
         "https://github.com/Newzil-git/3DWorldBuilding.skill/releases/download/v1.0.0/3DWorldBuilding.skill",
         5402880, "847a2717acb153701ac4f0abb6e696768f0c5655336b64b30b7d632ee09fb67f",
         "zip", "SKILL.md", 32 * 1024**2),
    Tool("cinematic-city", "Cinematic City Blender", "e507bb439a4e7f8b549265dad5738ed6b8b5b3d0",
         "https://github.com/Prithvi-Web/cinematic-city-blender",
         "https://codeload.github.com/Prithvi-Web/cinematic-city-blender/tar.gz/e507bb439a4e7f8b549265dad5738ed6b8b5b3d0",
         90395941, "8dfce2a01e99ccc6fd821d4abf29e9114974c74df02f61bee1b07d230a50557b", "tar", "skill/cinematic-blender-shots/SKILL.md", 128 * 1024**2),
    Tool("blender-anything", "Blender Anything", "8469b2a9404c86e91ce37c18ca13325ec6aaa247",
         "https://github.com/TiElixir/blender-anything",
         "https://codeload.github.com/TiElixir/blender-anything/tar.gz/8469b2a9404c86e91ce37c18ca13325ec6aaa247",
         13229679, "3a19963d50203f207ebae638409e96e5b5ac6c55ed264ab4b580c1ec3beef288", "tar", "skills/blender-anything/scripts/solve_scene.py", 32 * 1024**2),
    Tool("physika", "Physika", "v0.2.1", "https://github.com/voyager-so/physika",
         "https://github.com/voyager-so/physika/releases/download/v0.2.1/physika-0.2.1-linux-x64.zip",
         3737470, "c2f4bcfe7facbdb48817fb6c97edef5ef86c103b83b3c3da1b5d7cd25bec2425",
         "zip", "physika/__init__.py", 64 * 1024**2),
)
