import importlib.util
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

HERE = Path(__file__).resolve().parent
SOURCE = HERE / "skill/furu-animation-studio/shared_3d.py"
spec = importlib.util.spec_from_file_location("shared_3d", SOURCE)
kit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kit)


class SharedTools(unittest.TestCase):
    def test_corruption_and_traversal_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(kit, "ROOT", Path(tmp) / "store"):
            root = Path(tmp)
            self.assertEqual(kit.verify("sculta"), "missing")
            source = root / kit.CATALOG["sculta"]["files"][0]["name"]
            source.write_bytes(b"bad")
            with self.assertRaises(ValueError):
                kit.install("sculta", root)
            self.assertFalse(kit.target("sculta").exists())
            with zipfile.ZipFile(source, "w") as z:
                z.writestr("../escape", b"no")
            with self.assertRaises(ValueError):
                kit.unpack(source, root / "dst", 0)
            self.assertFalse((root / "escape").exists())
            kit.target("sculta").mkdir()
            self.assertEqual(kit.verify("sculta"), "damaged")
            with self.assertRaises(ValueError):
                kit.install("sculta", root)
