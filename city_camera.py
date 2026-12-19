"""Authored camera trajectories in the same metre-scale city used for all cuts."""

import math


# Coordinates are Blender Z-up metres. The avenue follows +Y.
# Each key carries time, camera position, look target and roll in degrees.
ROUTES = {
    "aerial": (
        (0, (-26, -46, 73), (1, 115, 43), -2),
        (.55, (-12, -14, 66), (2, 122, 41), 1),
        (1, (-3, 17, 59), (3, 131, 35), 2),
    ),
    "dive": (
        (0, (0, -23, 35), (0, 48, 11), 0),
        (.43, (2, 3, 22), (1, 52, 4), -3),
        (.78, (3.5, 23, 8), (.3, 44, 1.5), -2),
        (1, (4.3, 34, 2.2), (1, 45, 1.4), 0),
    ),
    "chase": (
        (0, (5.3, 27, 2), (0, 33, 1.45), 1),
        (.55, (4.6, 40, 1.65), (-.5, 45, 1.35), -1),
        (1, (5.4, 54, 1.9), (0, 58, 1.42), 0),
    ),
    "orbit": (
        (0, (5.55, 21.8, 2.75), (0, 31, 1.3), 4),
        (.35, (6.4, 34, 1.95), (0, 36, 1.35), 1),
        (.7, (4.2, 44, 1.6), (.7, 42, 1.38), -2),
        (1, (-1.3, 51.5, 2.7), (1, 46, 1.42), 0),
    ),
    "collapse": (
        (0, (-4.8, 26, 1.9), (3.7, 46, 3.2), 0),
        (.32, (-4.3, 32.3, 1.86), (5.1, 44.5, 2.95), 1),
        (.73, (-4.6, 37.1, 1.92), (5.4, 45, 2.75), -2),
        (1, (-3.3, 41.2, 2.36), (5.4, 48, 2.8), 0),
    ),
    "jump": (
        (0, (4.9, 50, .95), (-.7, 57, 2.0), 1),
        (.4, (4.7, 55.5, 1.1), (-.5, 61.5, 2.6), -3),
        (.73, (4.05, 60.5, 1.75), (-.4, 64.5, 2.45), -1),
        (1, (3.1, 65, 2.25), (0, 69, 1.42), 0),
    ),
    "vista": (
        (0, (-3, 64, 13.5), (2, 112, 13), -1),
        (.55, (-1.9, 70, 18.5), (3, 135, 14), 0),
        (1, (-.1, 75, 22.5), (4, 145, 15), 0),
    ),
    "hold": ((0, (0, 13, 3.6), (0, 79, 9.5), 0), (1, (0, 13, 3.6), (0, 79, 9.5), 0)),
    "truck": ((0, (-3, 19, 2), (0, 37, 3), 0), (1, (2, 19, 2), (5, 37, 3), 0)),
    "dolly": ((0, (0, 18, 2.4), (0, 85, 8), 0), (1, (0, 25, 2.4), (0, 85, 8), 0)),
}


def y_up(point):
    return (point[0], point[2], -point[1])


def ease(t, v0, v1, m0, m1):
    return (2*t**3-3*t**2+1)*v0+(t**3-2*t**2+t)*m0+(-2*t**3+3*t**2)*v1+(t**3-t**2)*m1


def sample(keys, phase):
    index = next(i for i in range(1, len(keys)) if phase <= keys[i][0])
    a, b = keys[index-1], keys[index]
    left, right = keys[max(0, index-2)], keys[min(len(keys)-1, index+1)]
    span = b[0]-a[0]
    t = (phase-a[0])/span
    def channel(k, component):
        lower = a[k][component] if k != 3 else a[k]
        upper = b[k][component] if k != 3 else b[k]
        prev = left[k][component] if k != 3 else left[k]
        following = right[k][component] if k != 3 else right[k]
        incoming = (upper-prev)*span/(b[0]-left[0])
        outgoing = (following-lower)*span/(right[0]-a[0])
        return ease(t, lower, upper, incoming, outgoing)
    return tuple(channel(1,i) for i in range(3)), tuple(channel(2,i) for i in range(3)), channel(3,0)


def city_camera(frames, move, travel, fov):
    keys = ROUTES[move]
    records = []
    for index in range(frames):
        phase = index/max(1, frames-1)
        if move in {"dolly", "truck"}:
            phase *= min(1.0, travel/12.0)
        eye, aim, roll = sample(keys, phase)
        if move not in {"hold","truck","dolly"}:
            # Travel control adjusts the camera motion rather than world scale.
            # Clamp to each authored route's collision-tested corridor.
            eye = (eye[0], eye[1]+min(2.0, travel/60)*math.sin(math.pi*phase), eye[2])
        records.append({"frame": index, "eye": y_up(eye), "target": y_up(aim),
                        "up": (0,1,0), "rollDeg": roll, "verticalFovDeg": fov})
    return records
