"""Validate and re-encode local transparent title graphics."""
import base64
import io
import json
import sys

from PIL import Image

MAX_BYTES = 8 * 1024**2
MAX_PIXELS = 4 * 1024**2
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


def title_png(data):
    with Image.open(io.BytesIO(data), formats=["PNG"]) as image:
        width, height = image.size
        if min(width, height) < 24 or max(width, height) > 4096 or width * height > MAX_PIXELS:
            raise ValueError("題字画像の寸法は各辺24～4096px、420万画素以内です")
        if getattr(image, "n_frames", 1) != 1:
            raise ValueError("静止画の透過PNGを指定してください")
        image.verify()
    with Image.open(io.BytesIO(data), formats=["PNG"]) as image:
        logo = image.convert("RGBA")
    alpha = logo.getchannel("A")
    pixels = alpha.histogram()
    visible = alpha.point(lambda value: 255 if value >= 96 else 0).getbbox()
    if (pixels[0] < width * height * .02 or sum(pixels[96:]) < 24
            or not visible or min(visible[2] - visible[0], visible[3] - visible[1]) < 2):
        raise ValueError("題字が見える、背景が透明なPNGを指定してください")
    logo.info.clear()
    return logo


def main():
    request = json.load(sys.stdin)
    if request["mode"] == "canvas":
        logo = Image.new("RGB", (512, 512), (214, 214, 214))
    elif request["mode"] == "normalize":
        data = base64.b64decode(request["image"], validate=True)
        if len(data) > MAX_BYTES:
            raise ValueError("題字画像は8 MiB以内です")
        logo = title_png(data)
    else:
        raise ValueError("題字画像の操作を確認してください")
    with io.BytesIO() as output:
        logo.save(output, format="PNG", optimize=True)
        if output.tell() > MAX_BYTES:
            raise ValueError("書き出した透過PNGが8 MiBを超えています")
        return base64.b64encode(output.getvalue()).decode("ascii")


if __name__ == "__main__":
    try:
        image = main()
    except (ValueError, OSError, SyntaxError, KeyError, Image.DecompressionBombError) as error:
        message = str(error) if isinstance(error, ValueError) else "正しい透過PNGを指定してください"
        print(json.dumps({"error": message}, ensure_ascii=False))
        sys.exit(1)
    print(json.dumps({"image": image}))
