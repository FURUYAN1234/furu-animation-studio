#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
export COMFY_HOME="${COMFY_HOME:-$HOME/ComfyUI}"
check=false
update=false
windows=false
with_3d=false
for arg in "$@"; do
  case "$arg" in
    --check) check=true;;
    --update) update=true;;
    --from-windows) windows=true;;
    --with-3d) with_3d=true;;
    --3d-only) exec /usr/bin/python3 -u three_tools.py install;;
    --3d-update) exec /usr/bin/python3 -u three_tools.py update;;
    --3d-check) exec /usr/bin/python3 -u three_tools.py check;;
    --3d-repair) exec /usr/bin/python3 -u three_tools.py repair;;
    *) echo "Unknown setup option: $arg"; exit 2;;
  esac
done
if "$with_3d"; then
  action=install
  if "$check"; then action=check; elif "$update"; then action=update; fi
  /usr/bin/python3 -u three_tools.py "$action"
elif [ -t 1 ]; then
  echo 'Optional 3D tools: use Setup.cmd --3d-only or ./setup.sh --3d-only to install separately.'
fi
echo '[1/3] Python / FFmpeg'
# Debian can provide venv without the ensurepip package. Reuse a ready
# environment even when the system Python cannot bootstrap pip.
uv_bin=$(command -v uv || true)
if [ -z "$uv_bin" ] && [ -x "$HOME/.local/bin/uv" ]; then uv_bin="$HOME/.local/bin/uv"; fi
python_ready() {
  [ -x "$1" ] && "$1" -c 'import PIL,requests,cv2' >/dev/null 2>&1
}
can_bootstrap() {
  python_ready .venv/bin/python ||
    { [ ! -d .venv ] && python_ready "$COMFY_HOME/.venv/bin/python"; } ||
    /usr/bin/python3 -m ensurepip --version >/dev/null 2>&1 ||
    [ -x "$uv_bin" ]
}
dependencies_ok() {
  can_bootstrap || return 1
  for tool in /usr/bin/python3 ffmpeg ffprobe fc-match; do command -v "$tool" >/dev/null || return 1; done
  /usr/bin/python3 -c 'import tarfile,venv; assert hasattr(tarfile,"data_filter")' &&
    ffmpeg -hide_banner -encoders 2>/dev/null | grep -q 'libx264' &&
    ffmpeg -hide_banner -filters 2>/dev/null | grep -q 'ass'
}
if ! dependencies_ok; then
  if "$check" || [ ! -t 0 ]; then
    echo 'Missing Ubuntu packages: python3-venv, ffmpeg or fonts-noto-cjk.'; exit 1
  fi
  printf 'Install missing dependencies from the Ubuntu package repositories? [y/N] '
  read -r answer
  case "$answer" in
    y|Y) sudo apt-get update && sudo apt-get install python3-venv ffmpeg fonts-noto-cjk fontconfig;;
    *) exit 2;;
  esac
  dependencies_ok || { echo 'Ubuntu dependency validation did not pass.'; exit 1; }
fi
if ! "$windows"; then
  echo 'FormFrame: no verified Linux installer is registered in this build.'
  if "$check"; then exit 2; fi
fi
echo '[2/3] Python libraries'
if python_ready .venv/bin/python; then
  py=.venv/bin/python
elif [ ! -d .venv ] && python_ready "$COMFY_HOME/.venv/bin/python"; then
  py="$COMFY_HOME/.venv/bin/python"
else
  if "$check"; then echo 'Missing Python dependencies.'; exit 1; fi
  py=.venv/bin/python
  if /usr/bin/python3 -m ensurepip --version >/dev/null 2>&1; then
    /usr/bin/python3 -m venv .venv
  else
    # Only bootstrap this private environment. Never change the system Python.
    /usr/bin/python3 -m venv --without-pip .venv
    "$uv_bin" --no-config --no-cache pip install --python "$py" --only-binary :all: --default-index https://pypi.org/simple 'pip>=24'
  fi
  "$py" -m pip --isolated install --no-cache-dir --disable-pip-version-check --only-binary=:all: 'pip>=24' -r requirements.txt
fi
if "$update" && [ "$py" = ".venv/bin/python" ]; then
  "$py" -m pip --isolated install --no-cache-dir --disable-pip-version-check --only-binary=:all: --upgrade -r requirements.txt
fi
echo '[3/3] ComfyUI / H3 / ACE Music v1 Flash / AnimeSharpV2'
if "$check"; then
  "$py" -u bootstrap.py --check
elif "$update"; then
  "$py" -u bootstrap.py --update
else
  "$py" -u bootstrap.py
fi
