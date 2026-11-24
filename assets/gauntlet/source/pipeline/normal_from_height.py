"""Stage 2: tangent-space normal map from the height field, computed analytically per texel.
Tangent frames come from the baked position map (dP/du, dP/dv), i.e. exactly the UV parameterisation, and are
encoded with the glTF convention (+X = increasing u, +Y = image up = decreasing v), which is what three.js'
GLTFLoader expects when it derives tangents in the shader (no TANGENT attribute).
Adds a fine 3D-noise micro surface. (Replaces a Blender Bump bake, whose per-triangle differentials produced facets.)
usage: python normal_from_height.py <workdir> <texdir>
"""
import sys, os, numpy as np
from PIL import Image
from scipy import ndimage as ndi

W, T = sys.argv[1], sys.argv[2]
B = os.path.join(W, 'bake')
M = np.asarray(Image.open(os.path.join(W, 'coverage.png'))) > 0
pos = np.load(B + '/pos.npy')[..., :3].astype(np.float32)
nrm = np.load(B + '/nrm.npy')[..., :3].astype(np.float32)
nrm /= np.maximum(np.linalg.norm(nrm, axis=-1, keepdims=True), 1e-6)
h16 = np.asarray(Image.open(os.path.join(T, 'gauntlet_height16.png'))).astype(np.float32) / 65535.0
H_SCALE = float(os.environ.get('HEIGHT_SCALE', '0.0010'))     # model units for height 0..1 (engraved lines)
MICRO = float(os.environ.get('MICRO_SCALE', '0.00006'))       # micro hammered surface amplitude

# micro surface from smooth 3D gradient noise sampled at texel positions
rng = np.random.default_rng(11)
_g = rng.normal(size=(64, 64, 64, 3)).astype(np.float32); _g /= np.linalg.norm(_g, axis=-1, keepdims=True)
_rot = np.linalg.qr(rng.normal(size=(3, 3)))[0].astype(np.float32)
def gnoise(p):
    p = p @ _rot; i = np.floor(p).astype(np.int64); f = (p - i).astype(np.float32); w = f * f * f * (f * (f * 6 - 15) + 10)
    def c(dx, dy, dz):
        g = _g[(i[..., 0] + dx) % 64, (i[..., 1] + dy) % 64, (i[..., 2] + dz) % 64]
        return (g * (f - np.array([dx, dy, dz], np.float32))).sum(-1)
    x00 = c(0, 0, 0) + w[..., 0] * (c(1, 0, 0) - c(0, 0, 0)); x10 = c(0, 1, 0) + w[..., 0] * (c(1, 1, 0) - c(0, 1, 0))
    x01 = c(0, 0, 1) + w[..., 0] * (c(1, 0, 1) - c(0, 0, 1)); x11 = c(0, 1, 1) + w[..., 0] * (c(1, 1, 1) - c(0, 1, 1))
    y0 = x00 + w[..., 1] * (x10 - x00); y1 = x01 + w[..., 1] * (x11 - x01)
    return y0 + w[..., 2] * (y1 - y0)
micro = np.zeros(M.shape, np.float32)
P = pos[M]; micro[M] = gnoise(P * 300.0) * 0.7 + gnoise(P * 700.0) * 0.3
h = h16 * H_SCALE + micro * MICRO

# finite differences restricted to the same UV chart (continuity test in 3D)
def diff(a, axis):
    fwd = np.roll(a, -1, axis) - a; bwd = a - np.roll(a, 1, axis)
    return fwd, bwd
step = np.median(np.linalg.norm(np.roll(pos, -1, 1)[M] - pos[M], axis=-1))
thr = step * 6
def valid(axis):
    pf, pb = diff(pos, axis)
    Mf = np.roll(M, -1, axis) & M & (np.linalg.norm(pf, axis=-1) < thr)
    Mb = np.roll(M, 1, axis) & M & (np.linalg.norm(pb, axis=-1) < thr)
    return pf, pb, Mf, Mb
def dd(a, pf_, pb_, Mf, Mb):
    w = Mf.astype(np.float32) + Mb.astype(np.float32)
    return (np.where(Mf[..., None] if a.ndim == 3 else Mf, pf_, 0) + np.where(Mb[..., None] if a.ndim == 3 else Mb, pb_, 0)) / np.maximum(w, 1)[..., None] if a.ndim == 3 else \
           (np.where(Mf, pf_, 0) + np.where(Mb, pb_, 0)) / np.maximum(w, 1)
pfx, pbx, Mfx, Mbx = valid(1); pfy, pby, Mfy, Mby = valid(0)
Tu = dd(pos, pfx, pbx, Mfx, Mbx)          # dP per +1 column (increasing u)
Tv = dd(pos, pfy, pby, Mfy, Mby)          # dP per +1 row (increasing v, image down)
hfx, hbx = diff(h, 1); hfy, hby = diff(h, 0)
hu = dd(h, hfx, hbx, Mfx, Mbx); hv = dd(h, hfy, hby, Mfy, Mby)
# world-space surface gradient: g = [Tu Tv] G^-1 [hu hv]
a11 = (Tu * Tu).sum(-1); a12 = (Tu * Tv).sum(-1); a22 = (Tv * Tv).sum(-1)
det = a11 * a22 - a12 * a12; ok = M & (det > (step ** 4) * 1e-3)
inv11 = np.where(ok, a22 / np.where(ok, det, 1), 0); inv12 = np.where(ok, -a12 / np.where(ok, det, 1), 0); inv22 = np.where(ok, a11 / np.where(ok, det, 1), 0)
cu = inv11 * hu + inv12 * hv; cv = inv12 * hu + inv22 * hv
g = Tu * cu[..., None] + Tv * cv[..., None]
g -= nrm * (g * nrm).sum(-1, keepdims=True)
gmag = np.linalg.norm(g, axis=-1, keepdims=True); g = g * np.minimum(1, 1.5 / np.maximum(gmag, 1e-9))  # clamp extreme slopes
npert = nrm - g; npert /= np.maximum(np.linalg.norm(npert, axis=-1, keepdims=True), 1e-6)
# tangent frame (glTF): X along +u, Y toward image-up (= -v)
Tn = Tu - nrm * (Tu * nrm).sum(-1, keepdims=True); Tn /= np.maximum(np.linalg.norm(Tn, axis=-1, keepdims=True), 1e-9)
Up = np.cross(nrm, Tn); sgn = np.sign((Up * -Tv).sum(-1, keepdims=True)); sgn[sgn == 0] = 1; Up *= sgn
ts = np.stack([(npert * Tn).sum(-1), (npert * Up).sum(-1), (npert * nrm).sum(-1)], -1)
ts[~ok] = (0, 0, 1)
ts /= np.maximum(np.linalg.norm(ts, axis=-1, keepdims=True), 1e-6)
_, (iy, ix) = ndi.distance_transform_edt(~ok, return_indices=True)
ts = ts[iy, ix]
Image.fromarray(((ts * 0.5 + 0.5) * 255 + 0.5).clip(0, 255).astype(np.uint8)).save(os.path.join(T, 'gauntlet_normal.png'))
print('normal map written; texel step', float(step), 'mean tilt deg', float(np.degrees(np.arccos(np.clip(ts[M][:, 2], -1, 1))).mean()))
