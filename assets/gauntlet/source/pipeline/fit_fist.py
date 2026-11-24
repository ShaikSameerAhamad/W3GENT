"""Collision-aware fist fitting.
Voxelises the rigid hand/palm (solid, per-slice hole fill), then for each finger searches MCP/PIP/DIP angles that
give the deepest natural curl with (almost) no vertices inside the palm. Writes the result into config.json.
Then checks the thumb target directions against palm + curled fingers and reports penetration.
usage: python fit_fist.py <srcdir> <orig.glb> <rig.npz>
"""
import sys, os, json, numpy as np
from scipy import ndimage as ndi
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from glbio import read_glb
from pose import bone_matrices, skin
from handpose import finger_local_q, thumb_local_q

SRC, ORIG, RIG = sys.argv[1:4]
cfg = json.load(open(os.path.join(SRC, 'config.json'))); rc = cfg['rig']
j, acc, _ = read_glb(ORIG); pr = j['meshes'][0]['primitives'][0]
P = acc(pr['attributes']['POSITION']).astype(np.float64); P[:, 0] *= -1; P[:, 2] *= -1
I = acc(pr['indices']).reshape(-1, 3)
r = np.load(RIG); names = list(r['bone_names']); parents = r['bone_parents']; heads = r['bone_heads'].astype(float)
J = r['joints']; Wt = r['weights']
whand = np.where(J == 1, Wt, 0).sum(1)

# palm proxy: front (-Z, palm side) and back surface heightfields of the rigid hand, per 2 mm XY cell
CELL = 0.002; lo = np.array([-0.26, -0.06]); nx, ny = int(0.52 / CELL), int(0.33 / CELL)
hv = P[whand > 0.95]
ij = np.floor((hv[:, :2] - lo) / CELL).astype(int); ok = (ij[:, 0] >= 0) & (ij[:, 0] < nx) & (ij[:, 1] >= 0) & (ij[:, 1] < ny)
zf = np.full((nx, ny), np.inf); zb = np.full((nx, ny), -np.inf)
np.minimum.at(zf, (ij[ok, 0], ij[ok, 1]), hv[ok, 2]); np.maximum.at(zb, (ij[ok, 0], ij[ok, 1]), hv[ok, 2])
occ = np.isfinite(zf); occ2 = ndi.binary_closing(occ, iterations=2)
_, (ix, iy) = ndi.distance_transform_edt(~occ, return_indices=True)
zf = np.where(occ2, zf[ix, iy], np.inf); zb = np.where(occ2, zb[ix, iy], -np.inf)
TOL = 0.004; PALM_YMAX = 0.165   # palm proper (below the knuckle bar)
def inside(Q, extra=None):
    ij = np.floor((Q[:, :2] - lo) / CELL).astype(int)
    ok = (ij[:, 0] >= 0) & (ij[:, 0] < nx) & (ij[:, 1] >= 0) & (ij[:, 1] < ny)
    res = np.zeros(len(Q), bool)
    a, b = ij[ok, 0], ij[ok, 1]
    res[ok] = (Q[ok, 2] > zf[a, b] + TOL) & (Q[ok, 2] < zb[a, b] - TOL) & (Q[ok, 1] < PALM_YMAX)
    return res
palm_core = None
print('palm cells', int(occ2.sum()))
back_n = {'Index': cfg['sockets'][0]['normal'], 'Middle': cfg['sockets'][1]['normal'], 'Ring': cfg['sockets'][2]['normal'], 'Pinky': cfg['sockets'][3]['normal']}
chains = {str(cn): pts for cn, pts in zip(r['chain_names'], r['chain_pts'])}
# tip point for frame (only first two points are used by finger_frame)
def posed(sel, localq):
    lq = np.tile([0, 0, 0, 1.0], (len(names), 1));
    for b, q in localq.items(): lq[b] = q
    mats = bone_matrices(heads, parents, lq)
    return skin(P[sel], J[sel], Wt[sel], mats)

fist_pts = []
for cn in ['Index', 'Middle', 'Ring', 'Pinky']:
    b1 = names.index(f'{cn}_1')
    fw = np.where((J >= b1) & (J <= b1 + 2), Wt, 0).sum(1); sel = fw > 0.3
    pts = chains[cn]; ch = rc['chains'][cn]
    far = np.linalg.norm(P[sel] - pts[0], axis=1) > 0.035   # joint-region overlap at the knuckle is expected
    base_in = inside(P[sel]) | ~far; print(f'  {cn} rest-pose verts inside slab: {base_in.mean()*100:.1f}% (ignored)')
    best = None
    for t1 in range(55, 100, 5):
        for t2 in range(60, 115, 5):
            t3 = round(0.62 * t2)
            q = finger_local_q(pts, np.array(back_n[cn]), [t1, t2, t3], ch['spread_fix'])
            Q = posed(sel, {b1: q[0], b1 + 1: q[1], b1 + 2: q[2]})
            pen = (inside(Q) & ~base_in).mean()
            if cn == 'Index' and t2 in (60, 85, 110): print('   ', t1, t2, t3, round(pen * 100, 2))
            score = t1 + t2 + t3 - 0.15 * abs(t1 - 0.85 * t2) - 30000 * max(pen - 0.001, 0)
            if best is None or score > best[0]: best = (score, [t1, t2, t3], pen, Q)
    print(f'{cn}: best fist_deg {best[1]} penetration {best[2] * 100:.2f}% of {sel.sum()} verts')
    ch['fist_deg'] = best[1]; fist_pts.append(best[3])

# thumb check against palm + curled fingers (nearest-point clearance)
from scipy.spatial import cKDTree
b1 = names.index('Thumb_1'); tw = np.where((J >= b1) & (J <= b1 + 2), Wt, 0).sum(1); tsel = tw > 0.3
tq = thumb_local_q(chains['Thumb'], rc['chains']['Thumb']['fist_dirs'])
TQ = posed(tsel, {b1: tq[0], b1 + 1: tq[1], b1 + 2: tq[2]})
FQ = np.vstack(fist_pts); kd = cKDTree(FQ[::3])
d, _ = kd.query(TQ[::3])
tb_in = inside(P[tsel])
print('thumb: palm penetration %.2f%%, verts within 2mm of fingers %.2f%%, min clearance %.4f' % ((inside(TQ) & ~tb_in).mean() * 100, (d < 0.002).mean() * 100, d.min()))
print('fist front (min z) of curled fingers:', round(min(Q[:, 2].min() for Q in fist_pts), 4), ' thumb z range', round(TQ[:, 2].min(), 4), round(TQ[:, 2].max(), 4))
json.dump(cfg, open(os.path.join(SRC, 'config.json'), 'w'), indent=2)
