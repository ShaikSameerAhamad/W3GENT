"""FK + linear-blend skinning in numpy (verification / analysis helper for rig.py output)."""
import numpy as np


def qmul(a, b):
    x1, y1, z1, w1 = a; x2, y2, z2, w2 = b
    return np.array([w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
                     w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2])


def qmat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def bone_matrices(heads, parents, local_q):
    """returns per-bone skinning matrices (3x3 R, t) mapping bind-pose points to posed points"""
    B = len(heads); Rg = [None] * B; Tg = [None] * B
    for b in range(B):
        p = parents[b]; R = qmat(local_q[b])
        if p < 0:
            Rg[b] = R; Tg[b] = heads[b].copy()
        else:
            Rg[b] = Rg[p] @ R; Tg[b] = Rg[p] @ (heads[b] - heads[p]) + Tg[p]
    # skin: x' = Rg (x - head) + Tg
    return [(Rg[b], Tg[b] - Rg[b] @ heads[b]) for b in range(B)]


def skin(P, joints, weights, mats):
    out = np.zeros_like(P)
    for k in range(4):
        w = weights[:, k]
        for b in np.unique(joints[:, k]):
            m = (joints[:, k] == b) & (w > 0)
            if not m.any(): continue
            R, t = mats[b]
            out[m] += w[m, None] * (P[m] @ R.T + t)
    return out
