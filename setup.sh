#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
export COMFY_HOME="${COMFY_HOME:-$HOME/ComfyUI}"
echo '[1/3] Python / FFmpeg'
for tool in python3 ffmpeg ffprobe; do
  command -v "$tool" >/dev/null || { echo "Missing $tool. Install python3-venv, ffmpeg and fonts-noto-cjk in Ubuntu."; exit 1; }
done
echo '[2/3] Python libraries'
if [ -x .venv/bin/python ] && .venv/bin/python -c 'import PIL,requests,cv2' >/dev/null 2>&1; then
  py=.venv/bin/python
elif [ -x "$COMFY_HOME/.venv/bin/python" ] && "$COMFY_HOME/.venv/bin/python" -c 'import PIL,requests,cv2' && [ ! -d .venv ]; then
  py="$COMFY_HOME/.venv/bin/python"
else
  if [ "${1:-}" = "--check" ]; then echo "Missing Python dependencies. Run Setup.cmd."; exit 1; fi
  py=.venv/bin/python
  uv_bin="$(command -v uv || true)"
  if [ -z "$uv_bin" ] && [ -x "$HOME/.local/bin/uv" ]; then uv_bin="$HOME/.local/bin/uv"; fi
  if python3 -c 'import ensurepip' >/dev/null 2>&1; then
    python3 -m venv .venv
  elif [ -n "$uv_bin" ] && [ ! -e .venv ]; then
    "$uv_bin" venv --seed --python /usr/bin/python3 .venv
  elif python3 -m pip --help 2>/dev/null | grep -q -- '--python'; then
    python3 -m venv --without-pip .venv
    python3 -m pip --isolated --python "$py" install --no-cache-dir --disable-pip-version-check 'pip>=24'
  else
    echo "Ubuntu に python3-venv を導入してから再実行してください。既存のPython環境は変更しません。"; exit 1
  fi
  "$py" -m pip --isolated install --no-cache-dir --disable-pip-version-check --only-binary=:all: 'pip>=24' -r requirements.txt
fi
if [ "${1:-}" = "--update" ] && [ "$py" = ".venv/bin/python" ]; then
  "$py" -m pip --isolated install --no-cache-dir --disable-pip-version-check --only-binary=:all: --upgrade -r requirements.txt
fi
echo '[3/3] ComfyUI / H3 / ACE Music v1 Flash / AnimeSharpV2'
"$py" -u bootstrap.py "$@"
