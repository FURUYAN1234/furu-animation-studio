"""Track a user-selected subject using the installed SAM 2.1 checkpoint."""

import json
import subprocess
import sys
from pathlib import Path

from installer import HOME, emit

MODEL = HOME / "models/sams/sam2.1_hiera_base_plus.pt"
MODEL_SHA = "a2345aede8715ab1d5d31b4a509fb160c5a4af1970f199d9054ccfb746c004c5"
CONFIG = "configs/sam2.1/sam2.1_hiera_b+.yaml"


def track(source, start, frames, anchors, directory):
    from scene_worker import content_hash, local_video
    local_video(source)
    if not MODEL.is_file() or content_hash(MODEL) != MODEL_SHA:
        raise ValueError("人物追跡に使う公式SAM 2.1 Hiera Base Plusのモデルを確認してください")
    try:
        import torch
        import numpy as np
        from PIL import Image, ImageFilter
        from sam2.build_sam import build_sam2_video_predictor
    except ImportError as error:
        raise ValueError("人物追跡にはComfyUIのPythonにSAM 2.1が必要です") from error
    device = "cuda" if torch.cuda.is_available() and torch.cuda.mem_get_info()[0] >= 3*1024**3 else "cpu"
    if device == "cpu":
        torch.set_num_threads(4)
    video = directory / "tracking-frames"
    masks = directory / "tracking-masks"
    video.mkdir()
    masks.mkdir()
    ffmpeg = ["ffmpeg", "-v", "error", "-nostdin"]
    subprocess.run([*ffmpeg, "-protocol_whitelist", "file,pipe", "-ss", str(start), "-i", str(source), "-an",
                    "-vf", "fps=24,scale=w='min(960,iw)':h=-2,setsar=1",
                    "-q:v", "2", "-threads", "2", "-frames:v", str(frames),
                    "-start_number", "0", str(video / "%06d.jpg")], check=True)
    if len(list(video.glob("*.jpg"))) != frames:
        raise ValueError("人物追跡用のフレーム数が一致しません")
    predictor = build_sam2_video_predictor(CONFIG, str(MODEL), device=device, apply_postprocessing=False)
    with torch.inference_mode(), torch.autocast(
        device, dtype=torch.bfloat16, enabled=device=="cuda" and torch.cuda.is_bf16_supported()
    ):
        state = predictor.init_state(str(video), offload_video_to_cpu=True, offload_state_to_cpu=True)
        width, height = state["video_width"], state["video_height"]
        for anchor in anchors:
            box = np.asarray(anchor["box"], dtype=np.float32) * [width, height, width, height]
            predictor.add_new_points_or_box(state, frame_idx=anchor["frame"], obj_id=1, box=box)
        seed_frame = anchors[0]["frame"]
        saved = set()
        for reverse in (False, True) if seed_frame else (False,):
            for index, ids, logits in predictor.propagate_in_video(state, start_frame_idx=seed_frame, reverse=reverse):
                if index in saved:
                    continue
                if list(ids) != [1] or not 0 <= index < frames:
                    raise ValueError("追跡中に人物またはフレームの対応が変わりました")
                matte = logits[0, 0].float()
                if not torch.isfinite(matte).all():
                    raise ValueError("人物マスクに無効な値が含まれています")
                binary = (matte > 0).byte().cpu().numpy() * 255
                Image.fromarray(binary).filter(ImageFilter.GaussianBlur(.65)).save(masks / f"{index:06d}.png")
                saved.add(index)
                if len(saved) == 1 or len(saved) % 24 == 0:
                    emit(stage=f"人物追跡 • {len(saved)} / {frames} フレーム")
        if len(saved) != frames:
            raise ValueError("全フレームの人物マスクが揃っていません")
    target = directory / "tracking-matte.mkv"
    subprocess.run([*ffmpeg, "-framerate", "24", "-start_number", "0", "-i", str(masks / "%06d.png"),
                    "-frames:v", str(frames), "-c:v", "ffv1", "-pix_fmt", "gray", str(target)], check=True)
    return {"model": "SAM 2.1 Hiera Base Plus", "checkpoint": MODEL_SHA, "device":device,"frames": frames, "anchors": anchors,
            "output": content_hash(target)}


if __name__ == "__main__":
    try:
        evidence = track(Path(sys.argv[1]), float(sys.argv[2]), int(sys.argv[3]), json.load(sys.stdin), Path(sys.argv[4]))
        emit(tracking=evidence)
    except (ValueError, OSError, RuntimeError, subprocess.SubprocessError) as error:
        emit(error=str(error)[:220])
        sys.exit(1)
