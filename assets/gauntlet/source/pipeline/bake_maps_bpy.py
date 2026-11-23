"""Bake helper maps from the ORIGINAL gauntlet (headless Blender / bpy).
Outputs (float32 .npy, HxWx4, row 0 = top of the glTF texture):
  pos.npy  object-space position per texel (glTF axes, original orientation)
  nrm.npy  object-space smooth normal per texel
  ao.npy   ambient occlusion
  curv.npy Cycles pointiness (convex > 0.5 > concave)
usage: python bake_maps_bpy.py <in.glb> <outdir> <res> <ao_samples>
"""
import sys, os, time, numpy as np, bpy
src, out, res, aos = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src, merge_vertices=True)
ob = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
for o in bpy.context.scene.objects: o.select_set(False)
ob.select_set(True); bpy.context.view_layer.objects.active = ob
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
sc.cycles.samples = 1; sc.render.bake.margin = 6
mat = bpy.data.materials.new('bake'); mat.use_nodes = True; nt = mat.node_tree
ob.data.materials.clear(); ob.data.materials.append(mat)
for n in list(nt.nodes): nt.nodes.remove(n)
outn = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission')
geo = nt.nodes.new('ShaderNodeNewGeometry'); tex = nt.nodes.new('ShaderNodeTexImage')
nt.links.new(em.outputs[0], outn.inputs[0])
img = bpy.data.images.new('bake', res, res, alpha=True, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
tex.image = img; nt.nodes.active = tex; tex.select = True
def grab(name):
    a = np.array(img.pixels[:], dtype=np.float32).reshape(res, res, 4)[::-1]  # blender rows bottom-up -> top-down
    np.save(os.path.join(out, name + '.npy'), a); print('saved', name, a[..., :3].min(), a[..., :3].max(), flush=True)
def bake_emit(socket, name):
    for l in list(nt.links):
        if l.to_node == em: nt.links.remove(l)
    if socket is not None: nt.links.new(socket, em.inputs['Color'])
    img.pixels.foreach_set(np.zeros(res*res*4, np.float32))
    t = time.time(); bpy.ops.object.bake(type='EMIT'); print(name, 'baked in', round(time.time()-t, 1), 's', flush=True); grab(name)
# Blender converts glTF Y-up to Z-up: blender (x, y, z) = gltf (x, -z, y). Convert back after.
bake_emit(geo.outputs['Position'], 'pos_blender')
bake_emit(geo.outputs['Normal'], 'nrm_blender')
bake_emit(geo.outputs['Pointiness'], 'curv')
sc.cycles.samples = aos; sc.world = bpy.data.worlds.new('w') if sc.world is None else sc.world; sc.world.light_settings.distance = float(os.environ.get('AO_DIST', '0.035'))
t = time.time(); img.pixels.foreach_set(np.zeros(res*res*4, np.float32))
bpy.ops.object.bake(type='AO'); print('AO baked in', round(time.time()-t, 1), 's', flush=True); grab('ao')
for nm in ('pos', 'nrm'):
    a = np.load(os.path.join(out, nm + '_blender.npy')); b = a.copy()
    b[..., 0] = a[..., 0]; b[..., 1] = a[..., 2]; b[..., 2] = -a[..., 1]
    np.save(os.path.join(out, nm + '.npy'), b); os.remove(os.path.join(out, nm + '_blender.npy'))
print('DONE')
