"""Stage 1: remaster gauntlet textures + project the exact W3 SVG logo.
All maps stay in the ORIGINAL UV layout (geometry & UVs untouched).
usage: python tex_build.py <workdir> <srcdir> <outdir>
  workdir: tex0.png (orig albedo), tex1.png (orig ORM), coverage.png, bake/*.npy (from bake_maps_bpy.py)
"""
import sys, os, re, json, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

W, SRC, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(OUT, exist_ok=True)
cfg = json.load(open(os.path.join(SRC, 'config.json')))
B = os.path.join(W, 'bake')


def lin2srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


A = np.asarray(Image.open(os.path.join(W, 'tex0.png')).convert('RGB')).astype(np.float32) / 255
M = np.asarray(Image.open(os.path.join(W, 'coverage.png'))) > 0
N = A.shape[0]
pos = np.load(B + '/pos.npy')[..., :3]
nrm = np.load(B + '/nrm.npy')[..., :3]
pos[..., 0] *= -1; pos[..., 2] *= -1; nrm[..., 0] *= -1; nrm[..., 2] *= -1   # display orientation (back of hand +Z)
ao = np.clip(np.load(B + '/ao.npy')[..., 0], 0, 1)
curv = np.load(B + '/curv.npy')[..., 0]
Mf = M.astype(np.float32)


def mblur(x, s):
    if x.ndim == 3:
        return np.stack([mblur(x[..., i], s) for i in range(x.shape[2])], -1)
    return ndi.gaussian_filter(x * Mf, s) / np.maximum(ndi.gaussian_filter(Mf, s), 1e-4)


# ---------- classify original paint ----------
L = A @ np.array([0.2126, 0.7152, 0.0722], np.float32)
sat = A.max(-1) - A.min(-1)
gold = (A[..., 0] > 0.42) & (A[..., 0] - A[..., 2] > 0.22) & (A[..., 1] > 0.28)
bronze = (~gold) & (A[..., 0] - A[..., 2] > 0.035) & (A[..., 0] > 0.10) & (sat > 0.05)
gold_s = np.clip(mblur(gold.astype(np.float32), 1.0), 0, 1)
bronze_s = np.clip(mblur(bronze.astype(np.float32), 1.5), 0, 1) * (1 - gold_s)

# ---------- detail: high-pass keeps engraved panel lines, drops baked low-frequency highlights ----------
Ls = mblur(L, 1.4)  # pre-smooth: suppress lossy-compression blocks of the source atlas before high-pass
Lb = mblur(L, 5.0)
detail = np.clip((Ls - Lb) / (Lb + 0.06), -1, 1)
# soft-threshold: keep strong engraved lines, drop low-amplitude compression blocks of the source atlas
detail_raw = detail
detail = np.sign(detail) * np.maximum(np.abs(detail) - 0.20, 0) / 0.80
# grooves only (dark engraved lines), median-filtered: immune to the source's compression blocks
groove = ndi.median_filter(np.maximum(-detail_raw - 0.30, 0) / 0.70, size=3)
tone = np.clip(mblur(L, 24.0) / 0.12, 0, 1.4)

# ---------- procedural 3D noise sampled on the surface (seamless across UV charts) ----------
rng = np.random.default_rng(7)
_g = rng.normal(size=(64, 64, 64, 3)).astype(np.float32); _g /= np.linalg.norm(_g, axis=-1, keepdims=True)
_rot = np.linalg.qr(rng.normal(size=(3, 3)))[0].astype(np.float32)  # random rotation: no axis-aligned lattice look


def vnoise(p):
    """3D gradient (Perlin) noise in [0,1]."""
    p = p @ _rot
    i = np.floor(p).astype(np.int64); f = (p - i).astype(np.float32)
    w = f * f * f * (f * (f * 6 - 15) + 10)
    def c(dx, dy, dz):
        g = _g[(i[..., 0] + dx) % 64, (i[..., 1] + dy) % 64, (i[..., 2] + dz) % 64]
        return (g * (f - np.array([dx, dy, dz], np.float32))).sum(-1)
    x00 = c(0, 0, 0) + w[..., 0] * (c(1, 0, 0) - c(0, 0, 0)); x10 = c(0, 1, 0) + w[..., 0] * (c(1, 1, 0) - c(0, 1, 0))
    x01 = c(0, 0, 1) + w[..., 0] * (c(1, 0, 1) - c(0, 0, 1)); x11 = c(0, 1, 1) + w[..., 0] * (c(1, 1, 1) - c(0, 1, 1))
    y0 = x00 + w[..., 1] * (x10 - x00); y1 = x01 + w[..., 1] * (x11 - x01)
    return np.clip((y0 + w[..., 2] * (y1 - y0)) * 0.9 + 0.5, 0, 1)


def fbm(p, octaves=4):
    s = 0; a = 0.5; t = 0
    for o in range(octaves):
        s = s + a * vnoise(p * (2 ** o)); t += a; a *= 0.5
    return s / t


P = pos[M]
n_broad = np.zeros((N, N), np.float32); n_broad[M] = fbm(P * 28.0, 4)
n_fine = np.zeros((N, N), np.float32); n_fine[M] = fbm(P * 260.0, 3)
n_brush = np.zeros((N, N), np.float32); n_brush[M] = fbm(P * np.array([900.0, 25.0, 900.0], np.float32), 2)
c = curv - 0.5
edge = sstep(0.015, 0.10, c) * M
cav = sstep(0.015, 0.10, -c) * M

# ---------- exact SVG logo, projected along +Z onto the forearm plate ----------
lg = cfg['logo']
svg = open(os.path.join(SRC, lg['svg'])).read()
polys = [np.array([[float(v) for v in pt.split(',')] for pt in m.split()]) for m in re.findall(r'points="([^"]+)"', svg)]
allp = np.vstack(polys); x0, y0 = allp.min(0); x1, y1 = allp.max(0)
R = 4096; sc = R / (x1 - x0); Hh = int(np.ceil((y1 - y0) * sc))
SS = 4  # supersampled raster then downsample = exact anti-aliased vector shapes
li = Image.new('L', (R * SS, Hh * SS), 0); dr = ImageDraw.Draw(li)
for p in polys:
    dr.polygon([((px - x0) * sc * SS, (py - y0) * sc * SS) for px, py in p], fill=255)
li = li.resize((R, Hh), Image.LANCZOS)
logo_img = np.asarray(li).astype(np.float32) / 255
lw = lg['width']; lh = lw * (y1 - y0) / (x1 - x0); cx, cy = lg['center']
front = (nrm[..., 2] > lg['min_normal_z']) & (pos[..., 2] > lg['min_z']) & M
u = (pos[..., 0] - (cx - lw / 2)) / lw
v = ((cy + lh / 2) - pos[..., 1]) / lh
inside = front & (u >= -0.05) & (u <= 1.05) & (v >= -0.05) & (v <= 1.05)
logo = np.zeros((N, N), np.float32); logo_h = np.zeros((N, N), np.float32)
uu = np.clip(u[inside] * (R - 1), 0, R - 1); vv = np.clip(v[inside] * (Hh - 1), 0, Hh - 1)
logo[inside] = ndi.map_coordinates(logo_img, [vv, uu], order=1)
logo_h[inside] = ndi.map_coordinates(ndi.gaussian_filter(logo_img, 6), [vv, uu], order=1)

# erase the old distorted logo (feathered box on the plate front)
bx0, by0, bx1, by1 = lg['old_logo_erase_box']
erase = front * sstep(0, 0.004, pos[..., 0] - bx0) * sstep(0, 0.004, bx1 - pos[..., 0]) * sstep(0, 0.004, pos[..., 1] - by0) * sstep(0, 0.004, by1 - pos[..., 1])
plate_ring = front & (np.abs(pos[..., 0] - cx) < 0.065) & (np.abs(pos[..., 1] - cy) < 0.085) & (erase < 0.01) & (bronze_s < 0.1)
plate_tone = float(np.median(tone[plate_ring])) if plate_ring.any() else 0.3
tone = tone * (1 - erase) + plate_tone * erase
detail = detail * (1 - erase)
gold_s = gold_s * (1 - erase); bronze_s = bronze_s * (1 - erase)
print('logo texels', int((logo > 0.5).sum()), 'erase texels', int((erase > 0.5).sum()), 'plate tone', round(plate_tone, 3))

# ---------- compose PBR maps ----------
mc = cfg['materials']
steel = np.array(mc['steel_linear'], np.float32); steel_e = np.array(mc['steel_edge_linear'], np.float32)
k = (0.75 + 0.35 * np.clip(tone, 0, 1.2))[..., None] * (1 + mc['detail_strength'] * 0.6 * detail[..., None]) * (0.88 + 0.24 * n_broad[..., None])
alb_steel = steel * k
alb_steel = alb_steel * (1 - edge[..., None] * 0.85) + steel_e * (0.85 + 0.3 * n_fine[..., None]) * edge[..., None] * 0.85
alb_steel = alb_steel * (1 - mc['ao_in_albedo'] * (1 - ao))[..., None] * (1 - 0.35 * cav[..., None])
alb_bronze = np.array(mc['bronze_linear'], np.float32) * (0.75 + 0.5 * n_broad[..., None]) * (1 + 0.5 * detail[..., None])
alb_gold = np.array(mc['gold_linear'], np.float32) * (0.85 + 0.2 * n_fine[..., None]) * (1 - 0.25 * cav[..., None])
alb = alb_steel * (1 - gold_s - bronze_s)[..., None] + alb_bronze * bronze_s[..., None] + alb_gold * gold_s[..., None]
logo_c = np.array(lg['albedo_linear'], np.float32) * (0.92 + 0.12 * n_brush[..., None])

rough = mc['steel_roughness'] + 0.10 * (n_broad - 0.5) + 0.10 * (n_brush - 0.5) + 0.14 * cav - 0.10 * edge + 0.05 * np.abs(detail)
rough = rough * (1 - gold_s - bronze_s) + (mc['gold_roughness'] + 0.05 * (n_fine - 0.5)) * gold_s + (mc['bronze_roughness'] + 0.08 * (n_broad - 0.5)) * bronze_s
metal = 0.98 - 0.25 * cav * (1 - gold_s)
ao_out = 0.35 + 0.65 * ao
height = 0.5 - 0.25 * groove * (1 - erase) - 0.12 * cav

# ---------- dilate into empty texels (prevents seams / mip bleeding) ----------
_, (iy, ix) = ndi.distance_transform_edt(~M, return_indices=True)
def fill(x): return x[iy, ix]
alb, rough, metal, ao_out, height, logo = map(fill, (alb, rough, metal, ao_out, height, logo))

Image.fromarray((lin2srgb(alb) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, 'gauntlet_basecolor.png'))
orm = np.stack([ao_out, np.clip(rough, 0.05, 1), np.clip(metal, 0, 1)], -1)
Image.fromarray((orm * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, 'gauntlet_orm.png'))
Image.fromarray((np.clip(height, 0, 1) * 65535).astype(np.uint16)).save(os.path.join(OUT, 'gauntlet_height16.png'))
Image.fromarray((np.clip(logo, 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT, 'gauntlet_logo_mask.png'))
print('done')
