"""Stage 4: assemble the W3GENT gauntlet GLB.
 - original geometry/UVs (rotated 180deg about Y so the back of the right hand faces +Z)
 - remastered PBR textures (basecolor / ORM / normal) with the exact W3 logo
 - optional skeleton + skin + 'PowerUp' animation (rig.npz from rig.py)
 - optional four stone GLBs mounted in the knuckle sockets (animated approach & attach)
usage: python build_glb.py <srcdir> <orig.glb> <texdir> <stonesdir> <out.glb> [--rig rig.npz] [--stones]
"""
import sys, os, io, json, argparse, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from glbio import read_glb, GLBWriter

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('orig'); ap.add_argument('tex'); ap.add_argument('stones'); ap.add_argument('out')
ap.add_argument('--rig'); ap.add_argument('--stones-on', action='store_true'); ap.add_argument('--webp-q', type=int, default=90)
a = ap.parse_args()
cfg = json.load(open(os.path.join(a.src, 'config.json')))
W = GLBWriter(); W.j['asset']['generator'] = 'W3GENT gauntlet build pipeline (numpy + bpy bakes)'


def webp(path_or_img, q, lossless=False):
    im = Image.open(path_or_img) if isinstance(path_or_img, str) else path_or_img
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, lossless=lossless, method=6); return b.getvalue()


# ---------------- gauntlet mesh ----------------
j, acc, img = read_glb(a.orig)
pr = j['meshes'][0]['primitives'][0]
P = acc(pr['attributes']['POSITION']).astype(np.float32); Nn = acc(pr['attributes']['NORMAL']).astype(np.float32)
UV = acc(pr['attributes']['TEXCOORD_0']).astype(np.float32); I = acc(pr['indices']).astype(np.uint32)
P[:, 0] *= -1; P[:, 2] *= -1; Nn[:, 0] *= -1; Nn[:, 2] *= -1   # proper rotation: winding unchanged
Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-8)

tex_bc = W.texture(W.image(webp(os.path.join(a.tex, 'gauntlet_basecolor.png'), a.webp_q), 'image/webp'), webp=True)
tex_orm = W.texture(W.image(webp(os.path.join(a.tex, 'gauntlet_orm.png'), 95), 'image/webp'), webp=True)
tex_n = W.texture(W.image(webp(os.path.join(a.tex, 'gauntlet_normal.png'), 100, lossless=True), 'image/webp'), webp=True)  # lossy WebP blocks show up as facets in reflections
mat_g = W.add('materials', {
    'name': 'W3GENT_Gauntlet_Gunmetal',
    'pbrMetallicRoughness': {'baseColorTexture': {'index': tex_bc}, 'metallicRoughnessTexture': {'index': tex_orm},
                             'metallicFactor': 1.0, 'roughnessFactor': 1.0},
    'normalTexture': {'index': tex_n, 'scale': 1.0},
    'occlusionTexture': {'index': tex_orm, 'strength': 1.0},
})
attrs = {'POSITION': W.accessor(P, 34962, minmax=True), 'NORMAL': W.accessor(Nn, 34962), 'TEXCOORD_0': W.accessor(UV, 34962)}
rig = np.load(a.rig, allow_pickle=True) if a.rig else None
if rig is not None:
    attrs['JOINTS_0'] = W.accessor(rig['joints'].astype(np.uint8), 34962)
    attrs['WEIGHTS_0'] = W.accessor(rig['weights'].astype(np.float32), 34962)
mesh_g = W.add('meshes', {'name': 'W3GENT_Gauntlet', 'primitives': [{'attributes': attrs, 'indices': W.accessor(I, 34963), 'material': mat_g}]})

root = W.add('nodes', {'name': 'W3GENT_Gauntlet_Root', 'children': []})
W.j['scenes'].append({'name': 'W3GENT', 'nodes': [root]})
gnode = W.add('nodes', {'name': 'Gauntlet_Mesh', 'mesh': mesh_g})
W.j['nodes'][root]['children'].append(gnode)
anim_channels, anim_samplers = [], []

# ---------------- exact W3 logo decal (conformal copy of plate triangles) ----------------
from logo_decal import raster, build_decal_mesh
lg = cfg['logo']
rgba, nmap, aspect = raster(open(os.path.join(a.src, lg['svg'])).read())
dP, dN, dUV, dI = build_decal_mesh(P, Nn, I, lg['center'], lg['width'], aspect, lg['min_normal_z'], lg['min_z'])
W.j['samplers'].append({'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}); clamp = len(W.j['samplers']) - 1
t_la = W.texture(W.image(webp(Image.fromarray(rgba, 'RGBA'), 100, lossless=True), 'image/webp'), sampler=clamp, webp=True)
t_ln = W.texture(W.image(webp(Image.fromarray(nmap, 'RGB'), 100, lossless=True), 'image/webp'), sampler=clamp, webp=True)
mat_l = W.add('materials', {'name': 'W3GENT_Logo_BrushedSilver', 'alphaMode': 'BLEND',
                            'pbrMetallicRoughness': {'baseColorTexture': {'index': t_la}, 'metallicFactor': lg.get('metallic', 0.85), 'roughnessFactor': lg['roughness']},
                            'normalTexture': {'index': t_ln, 'scale': 1.0}})
mesh_l = W.add('meshes', {'name': 'W3GENT_Logo_Decal', 'primitives': [{'attributes': {
    'POSITION': W.accessor(dP, 34962, minmax=True), 'NORMAL': W.accessor(dN, 34962), 'TEXCOORD_0': W.accessor(dUV, 34962)},
    'indices': W.accessor(dI, 34963), 'material': mat_l}]})
W.j['nodes'][root]['children'].append(W.add('nodes', {'name': 'Logo_Decal', 'mesh': mesh_l}))
print('logo decal tris', len(dI) // 3)


def add_anim(node, path, times, values, interp='LINEAR'):
    s = len(anim_samplers)
    anim_samplers.append({'input': W.accessor(np.asarray(times, np.float32), minmax=True), 'output': W.accessor(np.asarray(values, np.float32)), 'interpolation': interp})
    anim_channels.append({'sampler': s, 'target': {'node': node, 'path': path}})


if rig is not None:
    names = list(rig['bone_names']); parents = rig['bone_parents']; heads = rig['bone_heads']; rest_q = rig['bone_rest_q']
    bnodes = []
    for bi, nm in enumerate(names):
        par = parents[bi]
        t = heads[bi] - (heads[par] if par >= 0 else 0)
        # bones carry rest rotation only for orientation bookkeeping (identity here); translations are parent-relative
        bnodes.append(W.add('nodes', {'name': str(nm), 'translation': [float(x) for x in t], 'rotation': [float(x) for x in rest_q[bi]]}))
    for bi, par in enumerate(parents):
        if par >= 0: W.j['nodes'][bnodes[par]].setdefault('children', []).append(bnodes[bi])
    W.j['nodes'][root]['children'].append(bnodes[0])
    ibm = np.stack([np.eye(4, dtype=np.float32) for _ in names])
    for bi in range(len(names)): ibm[bi][:3, 3] = -heads[bi]
    ibm = np.ascontiguousarray(np.transpose(ibm, (0, 2, 1)).reshape(-1, 16))   # glTF column-major
    W.j['skins'].append({'name': 'W3GENT_Hand_Rig', 'joints': bnodes, 'skeleton': bnodes[0], 'inverseBindMatrices': W.accessor(ibm)})
    W.j['nodes'][gnode]['skin'] = 0
    times = rig['times']; rots = rig['rotations']   # (T, B, 4) local quaternions xyzw
    for bi in range(len(names)):
        q = rots[:, bi, :]
        if np.allclose(q, q[0]): continue
        add_anim(bnodes[bi], 'rotation', times, q)

# ---------------- stones (user-provided GLBs embedded VERBATIM) ----------------
# Every bufferView (geometry + PNG textures), accessor, material, texture, mesh and node of each stone GLB is copied
# byte-for-byte; only new parent nodes are added: Stone_i (animated translation/rotation, uniform scale) ->
# Stone_i_Align (constant translation that centres the stone) -> original 'world' node -> original part nodes.
import copy, struct
def read_raw(path):
    b = open(path, 'rb').read(); off = 12; ch = []
    while off < len(b):
        cl, ct = struct.unpack('<I4s', b[off:off + 8]); ch.append(b[off + 8:off + 8 + cl]); off += 8 + cl
    return json.loads(ch[0]), (ch[1] if len(ch) > 1 else b'')
def remap_tex(obj, tmap):
    if isinstance(obj, dict):
        for k, v in obj.items():
            if isinstance(v, dict) and 'index' in v and k.endswith('Texture'): v['index'] = tmap[v['index']]
            remap_tex(v, tmap)
    elif isinstance(obj, list):
        for v in obj: remap_tex(v, tmap)
if a.stones_on:
    ST = json.load(open(os.path.join(a.src, 'stone_anim.json')))
    for si, sk in enumerate(cfg['sockets']):
        sj, sbin = read_raw(os.path.join(a.stones, sk['stone']))
        bvmap = {}
        for i, bv in enumerate(sj.get('bufferViews', [])):
            o = bv.get('byteOffset', 0)
            while len(W.bin) % 4: W.bin.append(0)
            nbv = {'buffer': 0, 'byteOffset': len(W.bin), 'byteLength': bv['byteLength']}
            for k in ('byteStride', 'target'):
                if k in bv: nbv[k] = bv[k]
            W.bin += sbin[o:o + bv['byteLength']]
            bvmap[i] = W.add('bufferViews', nbv)
        amap = {}
        for i, ac in enumerate(sj.get('accessors', [])):
            ac = copy.deepcopy(ac)
            if 'bufferView' in ac: ac['bufferView'] = bvmap[ac['bufferView']]
            amap[i] = W.add('accessors', ac)
        smap = {i: W.add('samplers', copy.deepcopy(sm)) for i, sm in enumerate(sj.get('samplers', []))}
        imap = {}
        for i, im in enumerate(sj.get('images', [])):
            im = copy.deepcopy(im)
            if 'bufferView' in im: im['bufferView'] = bvmap[im['bufferView']]
            imap[i] = W.add('images', im)
        tmap = {}
        for i, t in enumerate(sj.get('textures', [])):
            t = copy.deepcopy(t)
            if 'source' in t: t['source'] = imap[t['source']]
            if 'sampler' in t: t['sampler'] = smap[t['sampler']]
            tmap[i] = W.add('textures', t)
        mmap = {}
        for i, m in enumerate(sj.get('materials', [])):
            m = copy.deepcopy(m); remap_tex(m, tmap); mmap[i] = W.add('materials', m)
        meshmap = {}
        for i, me in enumerate(sj.get('meshes', [])):
            me = copy.deepcopy(me)
            for pr_ in me['primitives']:
                pr_['attributes'] = {k: amap[v] for k, v in pr_['attributes'].items()}
                if 'indices' in pr_: pr_['indices'] = amap[pr_['indices']]
                if 'material' in pr_: pr_['material'] = mmap[pr_['material']]
                for tgt in pr_.get('targets', []):
                    for k in tgt: tgt[k] = amap[tgt[k]]
            meshmap[i] = W.add('meshes', me)
        base = len(W.j['nodes']); nodes = copy.deepcopy(sj['nodes'])
        for n in nodes:
            if 'mesh' in n: n['mesh'] = meshmap[n['mesh']]
            if 'children' in n: n['children'] = [c + base for c in n['children']]
            W.j['nodes'].append(n)
        scene_roots = [r_ + base for r_ in sj['scenes'][sj.get('scene', 0)]['nodes']]
        s = ST['stones'][si]
        align = W.add('nodes', {'name': f'Stone_{si}_{sk["id"]}_Align', 'translation': s['center_offset'], 'children': scene_roots})
        snode = W.add('nodes', {'name': f'Stone_{si}_{sk["id"]}', 'children': [align],
                                'translation': s['translation'][-1], 'rotation': s['rotation'][-1], 'scale': [s['scale']] * 3,
                                'extras': {'socket': si, 'color': sk['color'], 'source_file': sk['stone'], 'source_version': cfg.get('stones_version', 'v0.2'),
                                           'attach_time': s['attach_time'], 'align_time': s['align_time'], 'start_time': s['start_time']}})
        add_anim(snode, 'translation', ST['times'], s['translation'])
        add_anim(snode, 'rotation', ST['times'], s['rotation'])
        W.j['nodes'][root]['children'].append(snode)
        for e in sj.get('extensionsUsed', []):
            W.j.setdefault('extensionsUsed', [])
            if e not in W.j['extensionsUsed']: W.j['extensionsUsed'].append(e)

if anim_channels:
    W.j['animations'].append({'name': 'PowerUp', 'channels': anim_channels, 'samplers': anim_samplers})
W.j['extras'] = {'w3gent': {'orientation': cfg['orientation']['note'], 'sockets': cfg['sockets'], 'animation': 'PowerUp: 0 = open hand, 1 = clenched fist with 4 stones attached (scrub by time)'}}
W.save(a.out)
print('wrote', a.out, os.path.getsize(a.out) // 1024, 'KB')
