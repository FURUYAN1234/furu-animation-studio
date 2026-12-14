"""Full-frame continuity candidates for every production mode."""

import subprocess
from bisect import bisect_right

import numpy as np

FPS = 24


def visual_events(frames, boundaries):
    """Find frames to review, including a brief change confined to a region."""
    events = []
    black = np.mean(frames <= 19, axis=(1, 2)) >= .985
    onset = None
    for i, dark in enumerate([*black, False]):
        if dark and onset is None:
            onset = i
        elif not dark and onset is not None:
            events.append({'kind': 'black', 'frame': onset, 'endFrame': i - 1})
            onset = None
    if len(frames) >= 5:
        tiles = frames.astype(np.int16).reshape(len(frames), 3, 18, 4, 24)
        for i in range(2, len(frames) - 2):
            # Do not interpret an intentional cut as an intra-shot fault.
            if black[i] or bisect_right(boundaries, i - 2) != bisect_right(boundaries, i + 2):
                continue
            change_in = np.abs(tiles[i] - tiles[i - 1]).mean(axis=(1, 3))
            for last in (i, i + 1):
                change_out = np.abs(tiles[last] - tiles[last + 1]).mean(axis=(1, 3))
                returns = np.abs(tiles[i - 1] - tiles[last + 1]).mean(axis=(1, 3))
                if np.any((change_in > 32) & (change_out > 32) & (returns < 8)):
                    events.append({'kind': 'flash', 'frame': i, 'endFrame': last})
                    break
        # A local change can persist through the cut, so a return to the earlier image is not required.
        for i in range(3, len(frames) - 2):
            cut = bisect_right(boundaries, i)
            if black[i] or bisect_right(boundaries, i - 3) != cut or bisect_right(boundaries, i + 2) != cut:
                continue
            delta = np.abs(tiles[i] - tiles[i - 1]).mean(axis=(1, 3))
            before = np.abs(tiles[i - 1] - tiles[i - 3]).mean(axis=(1, 3))
            after = np.abs(tiles[i + 2] - tiles[i]).mean(axis=(1, 3))
            stable_change = (delta > 24) & (before < 12) & (after < 12)
            if np.count_nonzero(delta < 11) >= 9 and np.any(stable_change):
                events.append({'kind': 'localChange', 'frame': i, 'endFrame': i})
    result = []
    for event in sorted(events, key=lambda event: event['frame']):
        frame = event['frame']
        if result and result[-1]['kind'] == event['kind'] and result[-1]['endFrame'] + 1 >= frame:
            result[-1]['endFrame'] = max(result[-1]['endFrame'], event['endFrame'])
            continue
        result.append({**event, 'cut': bisect_right(boundaries, frame), 'time': round(frame / FPS, 3)})
    return result


def scan_movie(movie, boundaries, expected_frames=None):
    raw = subprocess.check_output(['ffmpeg', '-nostdin', '-v', 'error', '-threads', '2', '-i', str(movie),
                                   '-map', '0:v:0', '-an', '-vf', 'scale=96:54,format=gray', '-threads', '1',
                                   '-pix_fmt', 'gray', '-f', 'rawvideo', 'pipe:1'], timeout=150)
    frames = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 54, 96)
    if not len(frames) or (expected_frames is not None and len(frames) != expected_frames):
        raise ValueError('全フレームを検査できませんでした。')
    return visual_events(frames, boundaries)


