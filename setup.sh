#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
export COMFY_HOME="${COMFY_HOME:-$HOME/ComfyUI}"
echo '[1/3] Python / FFmpeg'
for tool in python3 ffmpeg ffprobe; do
  command -v "$tool" >/dev/null || { echo "Missing $tool. Install python3-venv, ffmpeg and fonts-noto-cjk in Ubuntu."; exit 1; }
done
echo '[2/3] Python libraries'
if [ -x "$COMFY_HOME/.venv/bin/python" ] && "$COMFY_HOME/.venv/bin/python" -c 'import PIL,requests,cv2' && [ ! -d .venv ]; then
  py="$COMFY_HOME/.venv/bin/python"
else
  python3 -m venv .venv
  py=.venv/bin/python
  "$py" -m pip install --disable-pip-version-check -r requirements.txt
fi
echo '[3/3] Local models'
"$py" -c 'import installer; x=installer.inventory(); print(x["folder"],"online:",x["online"]);print("Missing nodes:", x["missing"]); [print(m["group"],m["status"],m["path"]) for m in x["items"]]'
