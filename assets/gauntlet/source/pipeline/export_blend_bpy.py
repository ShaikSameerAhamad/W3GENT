"""Export an editable .blend (headless Blender 4.2) from the built PowerUp GLB: armature, skinned mesh, logo decal,
stones, PBR materials (textures packed) and the 'PowerUp' action. Then re-opens the file and prints a sanity report.
usage: python export_blend_bpy.py <in.glb> <out.blend>
"""
import sys, bpy
src, out = sys.argv[1], sys.argv[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
sc.render.fps = 12
acts = list(bpy.data.actions)
if acts:
    fr = [int(a.frame_range[1]) for a in acts]; sc.frame_start = 0; sc.frame_end = max(fr)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=out, compress=True)
bpy.ops.wm.open_mainfile(filepath=out)
objs = bpy.data.objects
print('objects', len(objs), 'meshes', len([o for o in objs if o.type == 'MESH']), 'armatures', [o.name for o in objs if o.type == 'ARMATURE'])
print('bones', sum(len(o.data.bones) for o in objs if o.type == 'ARMATURE'), 'actions', [a.name for a in bpy.data.actions][:12])
print('images packed', sum(1 for i in bpy.data.images if i.packed_file), 'of', len(bpy.data.images))
print('saved', out)
