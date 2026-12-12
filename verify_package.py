"""Check a freshly extracted distribution before setup."""
import hashlib
import json
from pathlib import Path

def verify(root):
    expected = json.loads((root / 'SHA256SUMS.json').read_bytes())
    if not isinstance(expected, dict) or not expected:
        raise ValueError("Empty manifest")
    actual = {}
    for p in root.rglob('*'):
        if p.is_symlink():
            raise ValueError(f"Unexpected link: {p}")
        if p.is_file() and p != root / 'SHA256SUMS.json':
            actual[p.relative_to(root).as_posix()] = hashlib.sha256(p.read_bytes()).hexdigest()
    errors = [name for name in sorted(set(actual) | set(expected))
              if name not in actual or name not in expected or actual[name] != expected[name]]
    if errors:
        raise ValueError("Missing, changed or unexpected: " + ', '.join(errors))
    print(f"Verified {len(actual)} files")

if __name__ == '__main__':
    verify(Path(__file__).resolve().parent)

