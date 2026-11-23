// Verifies that the stones inside a built gauntlet GLB are byte-identical to the provided stone GLBs
// (vertex positions, UVs, indices, image bytes, material parameters), and reports skin/animation integrity.
// usage: node verify_stones.mjs <gauntlet.glb> <stonesDir> <file1.glb> ... <file4.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import path from 'path';

const [, , target, dir, ...files] = process.argv;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(target);
const R = doc.getRoot();
const eqArr = (a, b) => a && b && a.length === b.length && a.every((v, i) => v === b[i]);
const eqBytes = (a, b) => a.byteLength === b.byteLength && Buffer.from(a).equals(Buffer.from(b));
let allOk = true;
const stoneNodes = R.listNodes().filter((n) => /^Stone_\d+_[a-z]+$/.test(n.getName())).sort((a, b) => a.getName().localeCompare(b.getName()));
for (let i = 0; i < files.length; i++) {
  const src = await io.read(path.join(dir, files[i]));
  const srcMeshes = src.getRoot().listNodes().filter((n) => n.getMesh());
  const tgtMeshes = []; stoneNodes[i].traverse((n) => { if (n.getMesh()) tgtMeshes.push(n); });
  const report = [];
  srcMeshes.forEach((sn, k) => {
    const tn = tgtMeshes.find((x) => x.getName() === sn.getName());
    const sp = sn.getMesh().listPrimitives()[0], tp = tn.getMesh().listPrimitives()[0];
    const geo = ['POSITION', 'TEXCOORD_0'].every((s) => eqArr(Array.from(sp.getAttribute(s).getArray()), Array.from(tp.getAttribute(s).getArray())))
      && eqArr(Array.from(sp.getIndices().getArray()), Array.from(tp.getIndices().getArray()))
      && JSON.stringify(sp.listSemantics().sort()) === JSON.stringify(tp.listSemantics().sort());
    const sm = sp.getMaterial(), tm = tp.getMaterial();
    const params = ['getBaseColorFactor', 'getEmissiveFactor', 'getMetallicFactor', 'getRoughnessFactor', 'getAlphaMode', 'getDoubleSided', 'getNormalScale']
      .every((f) => JSON.stringify(sm[f]()) === JSON.stringify(tm[f]()));
    const texs = ['getBaseColorTexture', 'getEmissiveTexture', 'getNormalTexture', 'getMetallicRoughnessTexture', 'getOcclusionTexture']
      .every((f) => { const a = sm[f](), b = tm[f](); return (!a && !b) || (a && b && eqBytes(a.getImage(), b.getImage()) && a.getMimeType() === b.getMimeType()); });
    const ok = geo && params && texs; allOk &&= ok;
    report.push(`${sn.getName()}: geometry ${geo ? 'identical' : 'DIFFERENT'}, material ${params ? 'identical' : 'DIFFERENT'}, textures ${texs ? 'byte-identical' : 'DIFFERENT'}`);
  });
  console.log(`${stoneNodes[i].getName()} <- ${files[i]}\n  ` + report.join('\n  '));
}
const skins = R.listSkins();
const anim = R.listAnimations();
console.log(`skins: ${skins.length} (joints ${skins[0]?.listJoints().length}); skinned meshes: ${R.listNodes().filter((n) => n.getSkin()).length}; animations: ${anim.map((a) => a.getName() + '[' + a.listChannels().length + ' ch]').join(', ')}`);
console.log(allOk ? 'STONES: ALL IDENTICAL' : 'STONES: MISMATCH');
process.exit(allOk ? 0 : 1);
