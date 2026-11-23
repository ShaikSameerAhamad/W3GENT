"""Exact W3 SVG -> conformal decal for the forearm plate.
The SVG polygons are rasterised (supersampled) into a dedicated high-res RGBA + bevel normal texture, and the
decal mesh is a copy of the plate's own triangles (offset 0.4 mm along the normal) with a planar UV projection.
So the logo follows the plate curvature exactly and stays crisp at any zoom, independent of the atlas texel density.
"""
import re, io, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

PAD = 0.03  # transparent margin in decal UV space


def svg_polygons(svg_text):
    return [np.array([[float(v) for v in pt.split(',')] for pt in m.split()]) for m in re.findall(r'points="([^"]+)"', svg_text)]


def raster(svg_text, width=2048, ss=4, bevel_frac=0.012, rgb=(214, 214, 218)):
    polys = svg_polygons(svg_text)
    allp = np.vstack(polys); x0, y0 = allp.min(0); x1, y1 = allp.max(0)
    aspect = (y1 - y0) / (x1 - x0)
    inner_w = width * (1 - 2 * PAD); height = int(round(inner_w * aspect / (1 - 2 * PAD)))
    inner_h = height * (1 - 2 * PAD)
    sx = inner_w / (x1 - x0); sy = inner_h / (y1 - y0)
    big = Image.new('L', (width * ss, height * ss), 0); d = ImageDraw.Draw(big)
    for p in polys:
        d.polygon([((PAD * width + (px - x0) * sx) * ss, (PAD * height + (py - y0) * sy) * ss) for px, py in p], fill=255)
    alpha = np.asarray(big.resize((width, height), Image.LANCZOS)).astype(np.float32) / 255
    # bevel height from distance-to-edge (inside the glyphs)
    inside = np.asarray(big.resize((width * 2, height * 2), Image.BILINEAR)) > 127
    dist = ndi.distance_transform_edt(inside) / 2.0
    dist = np.asarray(Image.fromarray(dist.astype(np.float32)).resize((width, height), Image.BILINEAR))
    bev = bevel_frac * width
    h = np.clip(dist / bev, 0, 1); h = h * h * (3 - 2 * h)
    h = ndi.gaussian_filter(h, 0.8)
    gy, gx = np.gradient(h)            # gy: d/drow (image down), gx: d/dcol (image right)
    k = bev * 0.9
    nx = -gx * k; ny = gy * k          # glTF/OpenGL normal map: +X right, +Y up (rows grow downward)
    nz = np.ones_like(nx); ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nmap = np.stack([nx / ln, ny / ln, nz / ln], -1) * 0.5 + 0.5
    nmap[alpha < 0.01] = (0.5, 0.5, 1.0)
    rgba = np.zeros((height, width, 4), np.uint8)
    shade = 0.93 + 0.07 * h  # slightly brighter face, darker bevel
    rgba[..., 0] = np.clip(rgb[0] * shade, 0, 255); rgba[..., 1] = np.clip(rgb[1] * shade, 0, 255); rgba[..., 2] = np.clip(rgb[2] * shade, 0, 255)
    # bleed colour into transparent area to avoid dark fringes when filtering
    rgba[..., 3] = (alpha * 255 + 0.5).astype(np.uint8)
    return rgba, (nmap * 255 + 0.5).astype(np.uint8), aspect


def build_decal_mesh(P, N, I, center, width, aspect, min_nz=0.35, min_z=0.08, offset=0.0004):
    """P,N: display-orientation vertices/normals. Returns (pos, nrm, uv, idx) for the decal surface."""
    cx, cy = center; lw = width; lh = width * aspect
    tri = I.reshape(-1, 3)
    TP = P[tri]; cen = TP.mean(1); tn = N[tri].mean(1)
    # logo-frame coords incl. padding
    W = lw / (1 - 2 * PAD); H = lh / (1 - 2 * PAD)
    u = (cen[:, 0] - (cx - W / 2)) / W; v = ((cy + H / 2) - cen[:, 1]) / H
    sel = (u > -0.08) & (u < 1.08) & (v > -0.08) & (v < 1.08) & (tn[:, 2] > min_nz) & (cen[:, 2] > min_z)
    # keep only the outermost layer (the source mesh has a coincident inner shell on the plate)
    cells = np.floor(cen[:, :2] / 0.002).astype(np.int64)
    key = cells[:, 0] * 100000 + cells[:, 1]
    zmax = {}
    for k_, z_, s_ in zip(key, cen[:, 2], sel):
        if s_ and z_ > zmax.get(k_, -9): zmax[k_] = z_
    keep = np.array([s_ and (zmax[k_] - z_ < 0.0015) for k_, z_, s_ in zip(key, cen[:, 2], sel)])
    t = tri[keep]
    used, inv = np.unique(t.ravel(), return_inverse=True)
    dp = P[used] + N[used] * offset; dn = N[used]
    uv = np.stack([(dp[:, 0] - (cx - W / 2)) / W, ((cy + H / 2) - dp[:, 1]) / H], -1)
    return dp.astype(np.float32), dn.astype(np.float32), uv.astype(np.float32), inv.astype(np.uint32)
