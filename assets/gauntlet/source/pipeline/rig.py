"""Stage 3: procedural hand rig for the (single fused) gauntlet mesh.
 - joints from config.json (x,y measured on gridded ortho renders), z solved from the mesh cross-section
 - skin weights: nearest finger capsule chain (3D distance), arc-length segmentation with smooth joint blends,
   gold socket rings + forearm forced rigid to the Hand bone, seam duplicates share weights,
   light Laplacian smoothing on the welded vertex graph (no tearing at UV seams / webbing)
 - 'PowerUp' animation: staggered natural curl (pinky leads, thumb last), MCP > PIP > DIP lag, ends in a fist
usage: python rig.py <srcdir> <orig.glb> <out.npz>
"""
import sys, os, json, numpy as np
from scipy import sparse
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from glbio import read_glb
from PIL import Image
import io

SRC, ORIG, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
cfg = json.load(open(os.path.join(SRC, 'config.json'))); rc = cfg['rig']
j, acc, img = read_glb(ORIG); pr = j['meshes'][0]['primitives'][0]
P = acc(pr['attributes']['POSITION']).astype(np.float64); P[:, 0] *= -1; P[:, 2] *= -1
UV = acc(pr['attributes']['TEXCOORD_0']); I = acc(pr['indices']).reshape(-1, 3)
key = np.round(P, 6); U, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
nU = len(U)

# ---------------- joints ----------------
def solve_z(x, y, rx=0.012, ry=0.006):
    m = (np.abs(U[:, 0] - x) < rx) & (np.abs(U[:, 1] - y) < ry)
    if m.sum() < 5: m = (np.abs(U[:, 0] - x) < rx * 2) & (np.abs(U[:, 1] - y) < ry * 2)
    z = U[m, 2]; return float((z.max() + z.min()) / 2)

chains = {}
for name, ch in rc['chains'].items():
    pts = np.array([[x, y, solve_z(x, y)] for x, y in ch['pts']])
    tipdir = pts[3] - pts[2]; pts[3] = pts[3] + tipdir / np.linalg.norm(tipdir) * 0.02  # extend past tip
    chains[name] = pts
hand_head = np.array([rc['hand_head'][0], rc['hand_head'][1], solve_z(*rc['hand_head'], rx=0.03, ry=0.01)])

# ---------------- bones ----------------
names = ['Root', 'Hand']; parents = [-1, 0]; heads = [np.zeros(3), hand_head]
for cn, pts in chains.items():
    for k in range(3):
        names.append(f'{cn}_{k + 1}'); parents.append(1 if k == 0 else len(names) - 2); heads.append(pts[k])
heads = np.array(heads); B = len(names)

# ---------------- weights ----------------
W = np.zeros((nU, B), np.float64)
best_score = np.full(nU, np.inf); best_chain = np.full(nU, -1); best_s = np.zeros(nU); best_s0 = np.zeros(nU)
chain_names = list(chains.keys())
for ci, cn in enumerate(chain_names):
    pts = chains[cn]; R = rc['chains'][cn]['radius']
    seglen = np.linalg.norm(np.diff(pts, axis=0), axis=1); cum = np.r_[0, np.cumsum(seglen)]
    dmin = np.full(nU, np.inf); sarc = np.zeros(nU)
    for k in range(3):
        a, b = pts[k], pts[k + 1]; ab = b - a
        t = np.clip(((U - a) @ ab) / (ab @ ab), 0, 1)
        d = np.linalg.norm(U - (a + t[:, None] * ab), axis=1)
        better = d < dmin; dmin[better] = d[better]; sarc[better] = cum[k] + t[better] * seglen[k]
    d0 = (pts[1] - pts[0]) / seglen[0]
    s0 = (U - pts[0]) @ d0
    # vertices below the base joint plane: distance to the base point region, param negative
    below = s0 < 0
    sarc[below] = s0[below]
    score = dmin / R
    hb = rc['blend_halfwidth'] * (3.5 if cn == 'Thumb' else 1.0)
    cand = (score < 1.0) & (s0 > -hb)
    upd = cand & (score < best_score)
    best_score[upd] = score[upd]; best_chain[upd] = ci; best_s[upd] = sarc[upd]; best_s0[upd] = s0[upd]

def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

W[:, 1] = 1.0  # Hand by default (forearm + palm are rigid on the hand)
for ci, cn in enumerate(chain_names):
    m = best_chain == ci
    if not m.any(): continue
    pts = chains[cn]; seglen = np.linalg.norm(np.diff(pts, axis=0), axis=1); L1, L2 = seglen[0], seglen[0] + seglen[1]
    hb = rc['blend_halfwidth']; hb0 = hb * (3.5 if cn == 'Thumb' else 1.0)
    s = best_s[m]
    w_f = sstep(-hb0, hb0 * 1.3, s)                 # hand -> finger at the base joint
    w2 = sstep(L1 - hb, L1 + hb, s); w3 = sstep(L2 - hb, L2 + hb, s)
    b1 = names.index(f'{cn}_1'); b2 = b1 + 1; b3 = b1 + 2
    Wm = np.zeros((m.sum(), B))
    Wm[:, 1] = 1 - w_f
    Wm[:, b1] = w_f * (1 - w2); Wm[:, b2] = w_f * w2 * (1 - w3); Wm[:, b3] = w_f * w2 * w3
    W[m] = Wm

# gold socket rings stay rigid on the hand
A = np.asarray(Image.open(io.BytesIO(img(0)[0])).convert('RGB')).astype(np.float32) / 255
h_, w_ = A.shape[:2]
c = A[np.clip((UV[:, 1] * h_).astype(int), 0, h_ - 1), np.clip((UV[:, 0] * w_).astype(int), 0, w_ - 1)]
gold = (c[:, 0] > 0.42) & (c[:, 0] - c[:, 2] > 0.22) & (c[:, 1] > 0.28)
goldU = np.zeros(nU, bool); np.logical_or.at(goldU, inv, gold)
near_sock = np.zeros(nU, bool)
for s_ in cfg['sockets']:
    near_sock |= np.linalg.norm(U - np.array(s_['center']), axis=1) < 0.05
rigid = goldU & near_sock
W[rigid] = 0; W[rigid, 1] = 1

# Laplacian smoothing on the welded graph (only where weights vary: joints & webbing)
E = np.vstack([inv[I[:, [0, 1]]], inv[I[:, [1, 2]]], inv[I[:, [2, 0]]]])
E = E[E[:, 0] != E[:, 1]]
Adj = sparse.coo_matrix((np.ones(len(E) * 2), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(nU, nU)).tocsr()
Adj.data[:] = 1; deg = np.asarray(Adj.sum(1)).ravel(); deg[deg == 0] = 1
for it in range(3):
    Ws = (Adj @ W) / deg[:, None]
    W = 0.5 * W + 0.5 * Ws
    W[rigid] = 0; W[rigid, 1] = 1
# top-4 influences, normalised
idx = np.argsort(-W, axis=1)[:, :4]
wt = np.take_along_axis(W, idx, 1); wt[wt < 1e-3] = 0; wt /= wt.sum(1, keepdims=True)
joints = idx[inv].astype(np.uint8); weights = wt[inv].astype(np.float32)
print('bones', B, 'finger-weighted verts', int((W[:, 2:].sum(1) > 0.01).sum()), 'of', nU, 'rigid ring verts', int(rigid.sum()))

# ---------------- animation ----------------
from handpose import finger_local_q, thumb_local_q, ease, finger_frame, qrot, qaxis
back_n = {'Index': np.array(cfg['sockets'][0]['normal']), 'Middle': np.array(cfg['sockets'][1]['normal']),
          'Ring': np.array(cfg['sockets'][2]['normal']), 'Pinky': np.array(cfg['sockets'][3]['normal'])}
fps = rc['fps']; Tdur = rc['clip_duration']; times = np.arange(0, Tdur + 1e-9, 1.0 / fps)
rot = np.zeros((len(times), B, 4)); rot[..., 3] = 1
for cn, pts in chains.items():
    ch = rc['chains'][cn]; b1 = names.index(f'{cn}_1')
    if cn != 'Thumb':
        nb, flex, _ = finger_frame(pts, back_n[cn])
        assert qrot(qaxis(flex, 0.5), (pts[1] - pts[0]) / np.linalg.norm(pts[1] - pts[0])) @ nb < (pts[1] - pts[0]) @ nb / np.linalg.norm(pts[1] - pts[0]), cn
    tl = cfg['timeline']
    for ti, t in enumerate(times):
        # slow, continuous curl that tracks the stones' approach and is complete exactly at the lock moment
        p = np.clip((t - ch['start']) / (ch['end'] - ch['start']), 0, 1)
        p = 0.55 * p + 0.45 * (p * p * (3 - 2 * p))                 # steady with the scroll, firm finish
        # brief clench 'squeeze' right after the lock, then settle at the fitted fist
        sq = rc.get('squeeze', 0.0) * np.interp(t, [tl['lock_time'], tl['squeeze_peak'], tl['squeeze_end']], [0, 1, 0])
        e = tuple(min(1.0, x) * (1 + sq) for x in (ease(p), ease(p * 1.12 - 0.12), ease(p * 1.25 - 0.25)))
        if cn == 'Thumb':
            q = thumb_local_q(pts, ch['fist_dirs'], e)
        else:
            q = finger_local_q(pts, back_n[cn], ch['fist_deg'], ch['spread_fix'], e)
        rot[ti, b1:b1 + 3] = q
np.savez(OUT, joints=joints, weights=weights, bone_names=np.array(names), bone_parents=np.array(parents),
         bone_heads=heads.astype(np.float32), bone_rest_q=np.tile([0, 0, 0, 1.0], (B, 1)).astype(np.float32),
         times=times.astype(np.float32), rotations=rot.astype(np.float32),
         chain_names=np.array(list(chains.keys())), chain_pts=np.array([chains[k] for k in chains]).astype(np.float64))
print('joints:'); [print(f'  {n:10s} {np.round(h, 4).tolist()}') for n, h in zip(names, heads)]
print('saved', OUT, 'frames', len(times))
