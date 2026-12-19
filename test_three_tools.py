"""Tests for the Studio-local optional tool installer."""
from dataclasses import replace
import hashlib
import marshal
from io import BytesIO
from pathlib import Path
import py_compile
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import three_tools as m


class Response(BytesIO):
    def __init__(self, data, offset=0):
        super().__init__(data[offset:])
        self.status = 206 if offset else 200
        self.headers = {"Content-Range": f"bytes {offset}-{len(data)-1}/{len(data)}"}


class ThreeToolsTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.tools = self.root / "data" / "tools"
        buffer = BytesIO()
        with zipfile.ZipFile(buffer, "w") as package:
            package.writestr("sample/SKILL.md", "test source file")
            package.writestr("sample/entry.py", "print(1)")
        self.blob = buffer.getvalue()
        self.fixture = replace(
            m.CATALOG[1], size=len(self.blob), sha256=hashlib.sha256(self.blob).hexdigest(),
            format="zip", installed_limit=1024,
        )
        patches = patch.multiple(m, ROOT=self.root, TOOLS=self.tools, CATALOG=(m.CATALOG[0], self.fixture))
        patches.start()
        self.addCleanup(patches.stop)
        self.progress = []
        remote = patch.object(m, "fetch", side_effect=lambda _, offset: Response(self.blob, offset))
        self.fetch = remote.start()
        self.addCleanup(remote.stop)

    def perform(self, action):
        m.ensure(action, self.fixture.id, progress=lambda **event: self.progress.append(event))

    def test_install_check_update_and_repair(self):
        self.assertIsNone(m.source_path(self.fixture.id))
        self.perform("install")
        folder = Path(m.source_path(self.fixture.id))
        source = folder / "SKILL.md"
        self.assertEqual(source.read_text(), "test source file")
        self.assertTrue(m.status(deep=True)["sources"][0]["ready"])
        pycache = Path(py_compile.compile(str(folder / "entry.py"), doraise=True))
        self.assertFalse(m.status(deep=True)["sources"][0]["ready"])
        self.assertIsNone(m.source_path(self.fixture.id))
        pycache.unlink()
        self.perform("update")
        self.fetch.assert_called_once()
        source.write_text("changed")
        self.assertFalse(m.status(deep=True)["sources"][0]["ready"])
        with self.assertRaisesRegex(ValueError, "要修復"):
            self.perform("update")
        self.perform("repair")
        self.assertEqual(source.read_text(), "test source file")
        self.assertTrue(m.status(deep=True)["sources"][0]["ready"])
        self.assertTrue(list(self.tools.glob("*.replaced-*")))
        self.fetch.assert_called_once()

    def test_only_reproducible_blender_bytecode_is_accepted(self):
        source = self.root / "entry.py"
        source.write_text("print(1)", encoding="utf8")
        cache = Path(py_compile.compile(str(source), doraise=True))
        name = cache.relative_to(self.root).as_posix()
        content = cache.read_bytes()
        checksum = hashlib.sha256(content).hexdigest()
        self.assertTrue(m.cached_bytecode_matches(
            self.root, sys.executable, [(name, source.name, checksum)],
        ))
        compiled = compile(source.read_bytes(), str(source), "exec")
        alternate = content[:16] + marshal.dumps(compiled, 2)
        self.assertNotEqual(content, alternate)
        cache.write_bytes(alternate)
        self.assertTrue(m.cached_bytecode_matches(
            self.root, sys.executable, [(name, source.name, hashlib.sha256(alternate).hexdigest())],
        ))
        changed_code = compile("print(2)", str(source), "exec")
        cache.write_bytes(content[:16] + marshal.dumps(changed_code, 2))
        changed = hashlib.sha256(cache.read_bytes()).hexdigest()
        self.assertFalse(m.cached_bytecode_matches(
            self.root, sys.executable, [(name, source.name, changed)],
        ))

    def test_resume_and_archive_digest(self):
        self.tools.mkdir(parents=True)
        folder = self.tools / "downloads"
        folder.mkdir()
        partial = folder / (self.fixture.folder + "-" + self.fixture.archive + ".part")
        partial.write_bytes(self.blob[:5])
        self.perform("install")
        self.fetch.assert_called_once_with(self.fixture.url, 5)
        self.assertFalse(partial.exists())
        self.assertTrue(m.status(deep=True)["sources"][0]["ready"])

    def test_verified_download_required(self):
        self.fetch.side_effect = lambda _, start: Response(b"x" * len(self.blob), start)
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            self.perform("install")
        self.assertIsNone(m.source_path(self.fixture.id))
        self.assertTrue(list((self.tools / "downloads").glob("*.bad-*")))

    def test_concurrent_install_guard(self):
        with m.install_lock():
            with self.assertRaisesRegex(ValueError, "進行中"):
                self.perform("install")
        self.fetch.assert_not_called()

    def test_only_supported_sources(self):
        for url in ("http://github.com", "https://github.com.example.org", "https://github.com:8443"):
            with self.assertRaises(ValueError):
                m.validate_url(url)
        m.validate_url(self.fixture.url)


if __name__ == "__main__":
    unittest.main()
