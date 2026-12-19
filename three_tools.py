"""Install and verify Studio's optional local 3D tools on Linux x64."""
import argparse
from contextlib import contextmanager
import fcntl
import hashlib
import http.client
from importlib.util import source_from_cache
import json
import os
from pathlib import Path, PurePosixPath
import platform
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

from three_tools_lock import CATALOG, ROOT, TOOLS

HOSTS = frozenset({
    "download.blender.org", "github.com", "codeload.github.com",
    "release-assets.githubusercontent.com", "objects.githubusercontent.com",
})
RECEIPT = ".studio-install.json"
BLOCK = 1024**2
STOP = ROOT / "data/pause"


def emit(**event):
    print(json.dumps(event, ensure_ascii=False), flush=True)


def check_pause():
    if STOP.exists():
        raise InterruptedError("一時停止しました。途中から再開できます。")


def supported():
    return sys.platform == "linux" and platform.machine() == "x86_64"


def available(tool):
    if not supported():
        return False
    if tool.id == "physika":
        libc, version = platform.libc_ver()
        return libc == "glibc" and tuple(map(int, version.split(".")[:2])) >= (2, 38)
    return True


def validate_url(url):
    parts = urllib.parse.urlsplit(url)
    if (parts.scheme != "https" or parts.hostname not in HOSTS
            or parts.username is not None or parts.port not in (None, 443)):
        raise ValueError("3Dツールの配布元が指定されたHTTPSホストと一致しません")


class Redirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        validate_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url, start):
    validate_url(url)
    headers = {"Accept-Encoding": "identity"}
    if start:
        headers["Range"] = f"bytes={start}-"
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), Redirects())
    return opener.open(urllib.request.Request(url, headers=headers), timeout=30)


def digest(path, pause):
    result = hashlib.sha256()
    with path.open("rb") as reader:
        while chunk := reader.read(4 * BLOCK):
            pause()
            result.update(chunk)
    return result.hexdigest()


def validate_dir(path, parent):
    if path.is_symlink() or not path.resolve().is_relative_to(parent.resolve()):
        raise ValueError("3Dツールの保存先を確認してください")


def download(tool, store, tick, pause):
    archive = store / (tool.folder + "-" + tool.archive)
    partial = archive.with_name(archive.name + ".part")
    for path in (archive, partial):
        if path.is_symlink() or (path.exists() and not path.is_file()):
            raise ValueError("3Dツールのダウンロード先を確認してください")

    if archive.exists():
        tick("保存済み配布物のSHA-256を検証中", tool.size)
        if archive.stat().st_size == tool.size and digest(archive, pause) == tool.sha256:
            return archive
        archive.rename(archive.with_name(f"{archive.name}.bad-{time.time_ns()}"))

    for attempt in range(3):
        pause()
        start = partial.stat().st_size if partial.exists() else 0
        if start == tool.size:
            break
        if start > tool.size:
            partial.rename(partial.with_name(f"{partial.name}.bad-{time.time_ns()}"))
            start = 0
        tick("接続中", start)
        try:
            with fetch(tool.url, start) as response:
                if response.status == 206:
                    if response.headers.get("Content-Range") != f"bytes {start}-{tool.size-1}/{tool.size}":
                        raise ValueError("3Dツール配布物の再開位置が一致しません")
                elif response.status == 200:
                    start = 0
                else:
                    raise ValueError("3Dツールの配布元の応答を確認してください")
                count = start
                clock = last = time.monotonic()
                with partial.open("ab" if start else "wb") as output:
                    while chunk := response.read(BLOCK):
                        pause()
                        count += len(chunk)
                        if count > tool.size:
                            raise ValueError("3Dツール配布物のサイズが一致しません")
                        output.write(chunk)
                        now = time.monotonic()
                        if now - last >= .5 or count == tool.size:
                            tick("ダウンロード中", count, (count - start) / max(.001, now - clock))
                            last = now
                    output.flush()
                    os.fsync(output.fileno())
                if count == tool.size:
                    break
        except urllib.error.HTTPError as exc:
            if exc.code not in (408, 429, 500, 502, 503, 504):
                raise ValueError(f"3Dツールの配布元 HTTP {exc.code}") from None
        except (OSError, http.client.HTTPException):
            pass
        if attempt == 2:
            raise ValueError("3Dツールの通信が途切れました。再実行で続きから取得できます。")
        tick("通信待ち・再接続", partial.stat().st_size if partial.exists() else 0)
        time.sleep(2**attempt)

    tick("SHA-256を検証中", tool.size)
    if digest(partial, pause) != tool.sha256:
        partial.rename(partial.with_name(f"{partial.name}.bad-{time.time_ns()}"))
        raise ValueError("3Dツール配布物のSHA-256が一致しません。取得分を隔離しました。")
    partial.rename(archive)
    return archive


def safe_member(name):
    path = PurePosixPath(name)
    if path.is_absolute() or ".." in path.parts or "\\" in name or ":" in name:
        raise ValueError("配布物に安全でないファイルパスがあります")
    return path


def unpack(archive, destination, tool, pause):
    if tool.format == "zip":
        with zipfile.ZipFile(archive) as package:
            members = package.infolist()
            if len(members) > 20000 or sum(member.file_size for member in members) > tool.installed_limit:
                raise ValueError("3Dツール配布物の展開サイズ上限を超えます")
            seen = set()
            for member in members:
                pause()
                path = safe_member(member.filename)
                mode = stat.S_IFMT(member.external_attr >> 16)
                if path in seen or mode not in (0, stat.S_IFREG, stat.S_IFDIR):
                    raise ValueError("配布物に重複したパスまたは特殊ファイルがあります")
                seen.add(path)
                extracted = Path(package.extract(member, destination))
                if not member.is_dir() and (member.external_attr >> 16) & 0o111:
                    extracted.chmod(0o755)
        return
    if not hasattr(tarfile, "data_filter"):
        raise RuntimeError("3Dツールの安全な展開には対応版のUbuntu標準Pythonが必要です")
    with tarfile.open(archive) as package:
        total = 0
        seen = set()
        for member in package:
            pause()
            path = safe_member(member.name)
            if path in seen or len(seen) >= 20000:
                raise ValueError("配布物のパス数または重複を確認してください")
            seen.add(path)
            if member.isfile():
                total += member.size
            if total > tool.installed_limit:
                raise ValueError("3Dツール配布物の展開サイズ上限を超えます")
            if member.issym() or member.islnk():
                safe_member(member.linkname)
                if tool.id != "blender":
                    raise ValueError("3Dツール配布物に予期しないリンクがあります")
            package.extract(member, destination, filter="data")


def installed_dir(tool):
    folder = TOOLS / tool.folder
    try:
        validate_dir(TOOLS, ROOT)
        validate_dir(folder, TOOLS)
        receipt = folder / RECEIPT
        entry = folder / tool.entry
        if receipt.is_symlink() or not entry.is_file() or entry.is_symlink():
            return None
        if not entry.resolve().is_relative_to(folder):
            return None
        if tool.id == "blender" and not os.access(entry, os.X_OK):
            return None
        if json.loads(receipt.read_text(encoding="utf8")).get("archive") == tool.sha256:
            return folder
    except (OSError, ValueError, AttributeError):
        pass
    return None


def active_tool(tool_id):
    return next((tool for tool in CATALOG if tool.id == tool_id), None)


def source_path(tool_id):
    tool = active_tool(tool_id)
    path = installed_dir(tool) if tool and available(tool) else None
    return str(path) if path and verify(tool, path, lambda: None) else None


def blender():
    tool = active_tool("blender")
    folder = source_path(tool.id)
    return str(Path(folder) / tool.entry) if folder else None


def file_inventory(folder, pause):
    files = {}
    for path in sorted(folder.rglob("*")):
        pause()
        name = path.relative_to(folder).as_posix()
        if name == RECEIPT:
            continue
        if path.is_symlink():
            files[name] = {"link": os.readlink(path)}
        elif path.is_file():
            files[name] = digest(path, pause)
    return files


# Run the compiler matching Blender's caches without importing any of those caches.
_CACHE_CHECK = """
import hashlib, importlib.util, io, json, marshal, pathlib, py_compile, struct, sys, types

# Marshal string interning can differ between an import and py_compile.
# Compare every code field and each nested constant without executing either.
code_fields = (
    "co_argcount", "co_posonlyargcount", "co_kwonlyargcount", "co_nlocals",
    "co_stacksize", "co_flags", "co_code", "co_names", "co_varnames",
    "co_filename", "co_name", "co_qualname", "co_firstlineno", "co_linetable",
    "co_exceptiontable", "co_freevars", "co_cellvars", "co_lnotab",
)

def constant(value):
    kind = type(value)
    if kind is types.CodeType:
        return kind, tuple(getattr(value, key, None) for key in code_fields), constant(value.co_consts)
    if kind is tuple:
        return kind, tuple(map(constant, value))
    if kind is frozenset:
        return kind, frozenset(map(constant, value))
    if kind is float:
        return kind, struct.pack(">d", value)
    if kind is complex:
        return kind, struct.pack(">dd", value.real, value.imag)
    if kind in (str, bytes, int, bool, type(None), type(Ellipsis)):
        return kind, value
    raise ValueError("Unexpected bytecode constant")

def code(data):
    content = io.BytesIO(data)
    result = marshal.load(content)
    if type(result) is not types.CodeType or content.read(1):
        raise ValueError("Invalid bytecode data")
    return constant(result)

folder = pathlib.Path(sys.argv[1])
tmp = pathlib.Path(sys.argv[2])
for name, source_name, checksum in json.load(sys.stdin):
    cache = folder / name
    source = folder / source_name
    limit = 8 * 1024**2
    with cache.open("rb") as handle:
        actual = handle.read(limit + 1)
    if len(actual) > limit or hashlib.sha256(actual).hexdigest() != checksum:
        sys.exit(1)
    header = actual[:16]
    modes = {0: py_compile.PycInvalidationMode.TIMESTAMP,
             1: py_compile.PycInvalidationMode.UNCHECKED_HASH,
             3: py_compile.PycInvalidationMode.CHECKED_HASH}
    mode = modes.get(int.from_bytes(header[4:8], "little"))
    if len(header) != 16 or header[:4] != importlib.util.MAGIC_NUMBER or mode is None:
        sys.exit(1)
    optimization = next((level for level in (0, 1, 2) if cache.name == pathlib.Path(
        importlib.util.cache_from_source(str(source), optimization=str(level) if level else "")
    ).name), None)
    if optimization is None:
        sys.exit(1)
    output = tmp / "expected.pyc"
    py_compile.compile(str(source), str(output), doraise=True,
                       optimize=optimization, invalidation_mode=mode)
    expected = output.read_bytes()
    if expected != actual and (expected[:16] != header or code(expected[16:]) != code(actual[16:])):
        sys.exit(1)
"""


def cached_bytecode_matches(folder, python, caches):
    with tempfile.TemporaryDirectory(prefix="studio-bytecode-") as temp:
        result = subprocess.run(
            [str(python), "-I", "-B", "-S", "-X", f"pycache_prefix={temp}/cache",
             "-c", _CACHE_CHECK, str(folder), temp],
            input=json.dumps(caches), capture_output=True, text=True, timeout=30, check=False,
            env={"PATH": os.defpath, "LANG": "C.UTF-8"},
        )
    return result.returncode == 0


def verify(tool, folder, pause):
    try:
        receipt = json.loads((folder / RECEIPT).read_text(encoding="utf8"))
        expected = receipt["files"]
        actual = file_inventory(folder, pause)
        if any(actual.get(name) != value for name, value in expected.items()):
            return False
        extra = actual.keys() - expected.keys()
        if not extra:
            return True
        if tool.id not in {"blender", "physika"}:
            return False
        caches = []
        for name in sorted(extra):
            if not isinstance(actual[name], str) or not name.endswith(".pyc"):
                return False
            source = source_from_cache(name)
            if not isinstance(expected.get(source), str):
                return False
            caches.append((name, source, actual[name]))
        python_root = folder
        python_inventory = expected
        if tool.id == "physika":
            blender_tool = active_tool("blender")
            python_root = installed_dir(blender_tool)
            if not python_root or not verify(blender_tool, python_root, pause):
                return False
            python_inventory = json.loads((python_root / RECEIPT).read_text(encoding="utf8"))["files"]
        candidates = [path for path in python_root.glob("*/python/bin/python3.*")
                      if isinstance(python_inventory.get(path.relative_to(python_root).as_posix()), str)
                      and os.access(path, os.X_OK)]
        return len(candidates) == 1 and cached_bytecode_matches(folder, candidates[0], caches)
    except (OSError, ValueError, KeyError, AttributeError, subprocess.SubprocessError):
        return False

def status(deep=False, ids=None):
    rows = []
    for tool in CATALOG:
        enabled = available(tool)
        folder = installed_dir(tool) if enabled else None
        ready = bool(folder)
        if folder and deep and (ids is None or tool.id in ids):
            ready = verify(tool, folder, lambda: None)
        if ready:
            label = "検証済み" if deep and (ids is None or tool.id in ids) else "配置済み"
        elif not enabled:
            label = "Linux x64／glibc 2.38以上が必要です" if tool.id == "physika" else "Linux x64が必要です"
        else:
            label = "要修復" if (TOOLS / tool.folder).exists() else "未導入"
        rows.append(dict(id=tool.id, name=tool.name, size=tool.size, repository=tool.repository,
                         revision=tool.revision, available=enabled, ready=ready, status=label,
                         path=(str(folder / tool.entry) if tool.id == "blender" else str(folder)) if ready else None))
    rows[0]["version"] = CATALOG[0].revision
    return dict(supported=supported(), ready=supported() and all(row["ready"] for row in rows if row["available"]),
                root=str(TOOLS), blender=rows[0], sources=rows[1:])


def blender_probe(executable, expression, config, expected):
    env = os.environ.copy()
    for key in list(env):
        if key.startswith(("BLENDER_", "PYTHON", "LD_PRELOAD", "LD_LIBRARY_PATH")):
            env.pop(key)
    env["BLENDER_USER_RESOURCES"] = str(config)
    run = subprocess.run(
        [str(executable), "--background", "--factory-startup", "--disable-autoexec",
         "--python-exit-code", "17", "--python-expr", expression],
        env=env, capture_output=True, text=True, timeout=60, check=False,
    )
    if run.returncode != 0 or expected not in run.stdout.splitlines():
        output = run.stderr.strip().splitlines()
        suffix = f" ({output[-1][:140]})" if output else ""
        raise RuntimeError("Blenderの実行検証に失敗しました" + suffix)


def prepare(tool, archive, workspace, pause, tick):
    unpacked = workspace / "unpacked"
    unpacked.mkdir()
    unpack(archive, unpacked, tool, pause)
    if tool.id == "physika":
        folder = workspace / "extension"
        folder.mkdir()
        unpacked.rename(folder / "physika")
    elif (unpacked / tool.entry).is_file():
        folder = unpacked
    else:
        children = list(unpacked.iterdir())
        if len(children) != 1 or not children[0].is_dir():
            raise ValueError(f"{tool.name}の配布ファイル構成が一致しません")
        folder = children[0]
    entry = folder / tool.entry
    if not entry.is_file() or entry.is_symlink():
        raise ValueError(f"{tool.name}の起動・参照ファイルがありません")
    if tool.id == "blender":
        tick("Blenderをバックグラウンドで起動確認中", tool.size)
        blender_probe(entry, "import sys; sys.dont_write_bytecode = True; import bpy, numpy; print('STUDIO-BLENDER-' + bpy.app.version_string)",
                      workspace / "config", "STUDIO-BLENDER-" + tool.revision)
    if tool.id == "physika" and (executable := blender()):
        tick("PhysikaをBlenderから読み込み確認中", tool.size)
        expression = (f"import sys; sys.dont_write_bytecode = True; sys.path.insert(0, {str(folder)!r}); import physika; "
                      "assert callable(physika.bake); print('STUDIO-PHYSIKA-OK')")
        blender_probe(executable, expression, workspace / "config", "STUDIO-PHYSIKA-OK")
    if tool.id == "blender-anything" and (executable := blender()):
        tick("Blender Anythingのカメラ計算を読み込み確認中", tool.size)
        expression = (f"import sys, runpy; sys.dont_write_bytecode = True; mod = runpy.run_path({str(entry)!r}); "
                      "assert callable(mod['solve']); print('STUDIO-SOLVE-OK')")
        blender_probe(executable, expression, workspace / "config", "STUDIO-SOLVE-OK")
    if (folder / RECEIPT).exists():
        raise ValueError("配布物に予約済みのファイル名が使われています")
    record = dict(archive=tool.sha256, files=file_inventory(folder, pause))
    (folder / RECEIPT).write_text(json.dumps(record, ensure_ascii=False), encoding="utf8")
    return folder


@contextmanager
def install_lock():
    validate_dir(TOOLS, ROOT)
    TOOLS.mkdir(parents=True, exist_ok=True)
    lock = TOOLS / ".install.lock"
    flags = os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW
    with os.fdopen(os.open(lock, flags, 0o600), "w") as handle:
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise ValueError("別の3Dツールの導入が進行中です") from None
        yield


def selected(tool_id):
    if not tool_id:
        return list(CATALOG)
    tool = active_tool(tool_id)
    if not tool:
        raise ValueError("指定された3Dツールが見つかりません")
    return [tool]


def ensure(action, tool_id=None, progress=emit, pause=check_pause):
    tools = selected(tool_id)
    if not supported():
        raise ValueError("3DツールはLinux x64／WindowsのUbuntu WSL 2で使えます")
    if tool_id and not available(tools[0]):
        raise ValueError(f"{tools[0].name}の実行にはglibc 2.38以上が必要です")
    tools = [tool for tool in tools if available(tool)]
    total = sum(tool.size for tool in tools)
    done = 0
    with install_lock():
        for index, tool in enumerate(tools, 1):
            def tick(stage, count, speed=0):
                progress(stage=stage, name=tool.name, index=index, count=len(tools),
                         bytes=count, size=tool.size, done=done, total=total,
                         speed=round(speed), eta=round((tool.size - count) / speed) if speed else None)

            folder = installed_dir(tool)
            if folder and (action == "install" or verify(tool, folder, pause)):
                tick("配置済み" if action == "install" else "検証済み", tool.size)
            else:
                dest = TOOLS / tool.folder
                validate_dir(dest, TOOLS)
                if dest.exists() and action != "repair":
                    raise ValueError(f"{tool.name}は要修復です。修復を選んでください。")
                store = TOOLS / "downloads"
                validate_dir(store, TOOLS)
                store.mkdir(exist_ok=True)
                if shutil.disk_usage(TOOLS).free < tool.size + tool.installed_limit:
                    raise ValueError(f"{tool.name}の展開に必要な空き容量が不足しています")
                archive = download(tool, store, tick, pause)
                with tempfile.TemporaryDirectory(prefix=".staging-", dir=TOOLS) as temp:
                    tick("展開中", tool.size)
                    staged = prepare(tool, archive, Path(temp), pause, tick)
                    pause()
                    previous = None
                    if dest.exists():
                        previous = dest.with_name(f"{dest.name}.replaced-{time.time_ns()}")
                        dest.rename(previous)
                    try:
                        staged.rename(dest)
                    except BaseException:
                        if previous:
                            previous.rename(dest)
                        raise
                tick("導入完了", tool.size)
            done += tool.size
    progress(**status())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("install", "update", "repair", "check"))
    parser.add_argument("id", nargs="?", choices=tuple(tool.id for tool in CATALOG))
    parser.add_argument("--from-studio", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    try:
        if args.action == "check":
            ids = {tool.id for tool in selected(args.id)}
            view = status(deep=True, ids=ids)
            emit(**view)
            return 0 if all(row["ready"] for row in [view["blender"], *view["sources"]]
                            if row["id"] in ids and (args.id or row["available"])) and view["supported"] else 2
        ensure(args.action, args.id, pause=check_pause if args.from_studio else lambda: None)
        return 0
    except (InterruptedError, KeyboardInterrupt):
        emit(stage="一時停止しました。次回の導入時に再開できます。", paused=True)
        return 0 if args.from_studio else 130
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError, tarfile.TarError, zipfile.BadZipFile) as exc:
        emit(error=str(exc)[:220])
        return 1


if __name__ == "__main__":
    sys.exit(main())
