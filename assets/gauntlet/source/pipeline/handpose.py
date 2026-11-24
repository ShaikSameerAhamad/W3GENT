"""Shared hand-pose maths (used by rig.py for the animation and by fit_fist.py for collision fitting)."""
import numpy as np


def qaxis(ax, ang):
    ax = np.asarray(ax, float); ax = ax / np.linalg.norm(ax); s = np.sin(ang / 2)
    return np.r_[ax * s, np.cos(ang / 2)]


def qmul(a, b):
    x1, y1, z1, w1 = a; x2, y2, z2, w2 = b
    return np.array([w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
                     w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2])


def qinv(q): return np.r_[-q[:3], q[3]]


def qrot(q, v):
    u = q[:3]; s = q[3]; return 2 * (u @ v) * u + (s * s - u @ u) * v + 2 * s * np.cross(u, v)


def qbetween(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); c = np.cross(a, b); d = a @ b
    if d < -0.9999: return qaxis(np.cross(a, [1, 0, 0]) if abs(a[0]) < 0.9 else np.cross(a, [0, 1, 0]), np.pi)
    q = np.r_[c, 1 + d]; return q / np.linalg.norm(q)


def qslerp_id(q, t):
    """slerp from identity to q"""
    w = np.clip(q[3], -1, 1); ang = 2 * np.arccos(abs(w))
    if ang < 1e-8: return np.array([0, 0, 0, 1.0])
    ax = q[:3] / np.linalg.norm(q[:3]) * (1 if w >= 0 else -1)
    return qaxis(ax, ang * t)


def ease(x):
    x = np.clip(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10)


def finger_frame(pts, back_n):
    nb = back_n / np.linalg.norm(back_n)
    d = pts[1] - pts[0]; d = d / np.linalg.norm(d)
    flex = np.cross(d, -nb); flex /= np.linalg.norm(flex)
    dp = d - nb * (d @ nb); dp /= np.linalg.norm(dp)
    up = np.array([0, 1.0, 0]) - nb * nb[1]; up /= np.linalg.norm(up)
    spread = np.arctan2(np.cross(up, dp) @ nb, up @ dp)
    return nb, flex, spread


def finger_local_q(pts, back_n, deg, spread_fix, e=(1, 1, 1)):
    """local rotations (bone1, bone2, bone3) for a long finger at curl amounts e (0..1 each)"""
    nb, flex, spread = finger_frame(pts, back_n)
    th = np.radians(deg)
    q1 = qmul(qaxis(nb, -spread * spread_fix * e[0]), qaxis(flex, th[0] * e[0]))
    return q1, qaxis(flex, th[1] * e[1]), qaxis(flex, th[2] * e[2])


def thumb_local_q(pts, targets, e=(1, 1, 1)):
    """thumb: each bone aims its rest direction at a target world direction in the fist (shortest arc),
    converted to local rotations; e scales each bone's local rotation (slerp from identity)."""
    rest = [pts[k + 1] - pts[k] for k in range(3)]
    G = []; prev = np.array([0, 0, 0, 1.0]); L = []
    for k in range(3):
        cur_dir = qrot(prev, rest[k])
        qg = qmul(qbetween(cur_dir, np.asarray(targets[k], float)), prev)
        ql = qmul(qinv(prev), qg)
        L.append(ql); prev = qg
    return tuple(qslerp_id(L[k], e[k]) for k in range(3))
