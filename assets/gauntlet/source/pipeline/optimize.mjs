// Stage 5: Three.js delivery optimisation (glTF-Transform).
// Gauntlet part: weld, dedup, resample animation, quantize + meshopt (shape preserved; < 0.1 mm quantisation step).
// Stones: NOT welded/quantized/re-encoded. They are merged back after the lossy steps, so their vertex data and PNG
// textures are byte-identical to the provided v0.2 GLBs (EXT_meshopt_compression stores them losslessly).
// usage: node optimize.mjs <in.glb> <out.web.glb> [simplifyRatio=0.4] [simplifyError=0.0006]
// Simplification is error-bounded (max deviation ~0.6 mm on the 1-unit-tall gauntlet): visually lossless on screen,
// ~2.5x fewer vertices to skin every frame.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, resample, quantize, meshopt, mergeDocuments, simplify } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

const [, , input, output, ratioArg, errorArg] = process.argv;
const RATIO = ratioArg ? Number(ratioArg) : 0.4, ERROR = errorArg ? Number(errorArg) : 0.0006;
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const isStone = (n) => /^Stone_\d+_[a-z]+$/.test(n.getName());
const disposeTree = (n) => { for (const c of n.listChildren()) disposeTree(c); n.dispose(); };

// A: everything except stones -> lossy-safe optimisation
const A = await io.read(input);
const rootA = A.getRoot().listScenes()[0].listChildren()[0];
for (const n of [...rootA.listChildren()]) if (isStone(n)) disposeTree(n);
await A.transform(prune({ keepExtras: true }), weld(), dedup(), resample({ tolerance: 1e-5 }), prune({ keepExtras: true }),
  ...(RATIO < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio: RATIO, error: ERROR })] : []),
  quantize({ quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14, quantizeWeight: 8 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }));

// B: stones only, untouched
const B = await io.read(input);
const rootB = B.getRoot().listScenes()[0].listChildren()[0];
for (const n of [...rootB.listChildren()]) if (!isStone(n)) disposeTree(n);
await B.transform(prune({ keepExtras: true }));

// merge B into A, re-parent stones under the gauntlet root, fold stone channels into the single PowerUp clip
mergeDocuments(A, B);
const scenes = A.getRoot().listScenes();
const root = scenes[0].listChildren()[0];
const rootB2 = scenes[1].listChildren()[0];
for (const n of [...rootB2.listChildren()]) { rootB2.removeChild(n); root.addChild(n); }
rootB2.dispose(); scenes[1].dispose();
const anims = A.getRoot().listAnimations();
const main = anims.find((x) => x.getName() === 'PowerUp');
for (const an of anims) {
  if (an === main) continue;
  for (const s of an.listSamplers()) main.addSampler(s);
  for (const c of an.listChannels()) main.addChannel(c);
  an.dispose();
}
const buffers = A.getRoot().listBuffers();
for (const b of buffers.slice(1)) { for (const acc of A.getRoot().listAccessors()) if (acc.getBuffer() === b) acc.setBuffer(buffers[0]); b.dispose(); }
A.getRoot().setDefaultScene(scenes[0]);
await io.write(output, A);
console.log('wrote', output);
