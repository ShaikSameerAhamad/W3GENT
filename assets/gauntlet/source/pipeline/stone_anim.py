"""Stage 3b: stone socket fit + approach/attach keyframes (written to stone_anim.json, consumed by build_glb.py).
Each stone keeps its own geometry (only recentred + uniformly scaled to seat in its ring), flies in from outside the
frame along a curved path, slows to a hover in front of its socket, then seats along the socket normal with a tiny
settle. Orientation tumbles and resolves to: stone front (+Z) = socket normal, stone up = world up.
usage: python stone_anim.py <srcdir> <stonesdir>
"""
import sys, os, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from glbio import read_glb
from handpose import qaxis, qmul, ease

SRC, STONES = sys.argv[1], sys.argv[2]
cfg = json.load(open(os.path.join(SRC, 'config.json'))); rc = cfg['rig']
sa = cfg['stones_anim']; tl = cfg['timeline']
fps = rc['fps']; T = tl['clip_duration']; times = np.arange(0, T + 1e-9, 1.0 / fps)


def mat2q(R):
    t = np.trace(R)
    if t > 0:
        s = np.sqrt(t + 1) * 2; return np.array([(R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s, 0.25 * s])
    i = np.argmax(np.diag(R)); j_, k_ = (i + 1) % 3, (i + 2) % 3
    s = np.sqrt(1 + R[i, i] - R[j_, j_] - R[k_, k_]) * 2; q = np.zeros(4)
    q[i] = 0.25 * s; q[j_] = (R[j_, i] + R[i, j_]) / s; q[k_] = (R[k_, i] + R[i, k_]) / s; q[3] = (R[k_, j_] - R[j_, k_]) / s
    return q


def bez(p0, p1, p2, p3, u):
    return ((1 - u) ** 3) * p0 + 3 * ((1 - u) ** 2) * u * p1 + 3 * (1 - u) * u * u * p2 + u ** 3 * p3


out = {'times': times.tolist(), 'stones': []}
rng = np.random.default_rng(3)
for si, sk in enumerate(cfg['sockets']):
    j, acc, _ = read_glb(os.path.join(STONES, sk['stone']))
    V = np.vstack([acc(j['meshes'][n['mesh']]['primitives'][0]['attributes']['POSITION']) for n in j['nodes'] if 'mesh' in n]).astype(float)
    center = (V.max(0) + V.min(0)) / 2; Vc = V - center
    rmax = np.percentile(np.hypot(Vc[:, 0], Vc[:, 1]), 99.5)
    s = sa['seat_radius'] / rmax
    n = np.array(sk['normal'], float); n /= np.linalg.norm(n); c = np.array(sk['center'], float)
    up = np.array([0, 1.0, 0]) - n * n[1]; up /= np.linalg.norm(up); x = np.cross(up, n)
    qf = mat2q(np.stack([x, up, n], 1)); qf /= np.linalg.norm(qf)
    p_final = c + n * sa['seat_depth']
    up_w = np.array([0, 1.0, 0])
    p_align = c + n * sa['align_out'] + up_w * sa['align_lift']          # 'ALIGN': row hovering above the knuckles
    p0 = c + up_w * sa['start_above'][si] + n * sa['start_forward']      # above the frame
    t0 = sa['start_times'][si]; tal = tl['align_time'] + 0.12 * si; tlk0 = tl['lock_time'] - 0.55; ta = tl['lock_time']
    spin_axis = rng.normal(size=3); spin_axis /= np.linalg.norm(spin_axis)
    c1 = p0 + (p_align - p0) * 0.35 + n * 0.12; c2 = p_align + up_w * 0.22 + n * 0.05
    tr, ro = [], []
    for t in times:
        if t <= t0: p = p0; u_all = 0.0
        elif t <= tal:                                    # slow descent (eased) on a soft curve
            u = (t - t0) / (tal - t0); u = 0.5 * u + 0.5 * u * u * (3 - 2 * u); p = bez(p0, c1, c2, p_align, u); u_all = u   # steady, slow descent
        elif t <= tlk0:                                   # aligned hover with a faint bob
            p = p_align + up_w * 0.003 * np.sin((t - tal) / max(tlk0 - tal, 1e-3) * np.pi); u_all = 1.0
        elif t <= ta:                                     # LOCK: decisive insertion with a tiny overshoot
            u = (t - tlk0) / (ta - tlk0); k = 1 - (1 - u) ** 3
            p = p_align + (p_final - p_align) * k - n * 0.002 * np.sin(np.pi * u) ** 2 * (u > 0.55); u_all = 1.0
        else: p = p_final; u_all = 1.0
        ang = 2 * np.pi * sa['spin_turns'][si] * (1 - u_all) ** 1.4
        q = qmul(qf, qaxis(spin_axis, ang))
        if ro and np.dot(q, ro[-1]) < 0: q = -q
        tr.append([float(v) for v in p]); ro.append(q)
    out['stones'].append({'id': sk['id'], 'center_offset': (-center).tolist(), 'scale': float(s),
                          'translation': tr, 'rotation': [[float(v) for v in q] for q in ro],
                          'attach_time': ta, 'align_time': tal, 'start_time': t0, 'color': sk['color']})
    print(f"{sk['id']}: scale {s:.5f} (rmax {rmax:.3f}) attach t={ta}s seat {np.round(p_final, 4).tolist()}")
json.dump(out, open(os.path.join(SRC, 'stone_anim.json'), 'w'))
json.dump(cfg, open(os.path.join(SRC, 'config.json'), 'w'), indent=2)
