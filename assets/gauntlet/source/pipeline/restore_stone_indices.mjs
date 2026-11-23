// meshopt's TRIANGLES index codec rotates vertex order inside triangles (same triangles & winding, different bytes).
// To keep the provided stones byte-exact, this post-pass re-points each stone index accessor of the web GLB to an
// uncompressed copy of the ORIGINAL index bytes taken from the source stone GLB.
// usage: node restore_stone_indices.mjs <web.glb> <stonesDir> <config.json>
import fs from 'fs'; import path from 'path';
const [, , file, dir, cfgPath] = process.argv;
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
function readGlb(p) {
  const b = fs.readFileSync(p); let off = 12; const ch = [];
  while (off < b.length) { const len = b.readUInt32LE(off); ch.push(b.subarray(off + 8, off + 8 + len)); off += 8 + len; }
  return { json: JSON.parse(ch[0].toString('utf8')), bin: ch[1] };
}
const { json, bin } = readGlb(file);
let extra = []; let binLen = bin.length;
const pad4 = (n) => (4 - (n % 4)) % 4;
let restored = 0;
cfg.sockets.forEach((sk, si) => {
  const src = readGlb(path.join(dir, sk.stone));
  const stoneIdx = json.nodes.findIndex((n) => n.name === `Stone_${si}_${sk.id}`);
  const stack = [stoneIdx]; const meshNodes = [];
  while (stack.length) { const n = json.nodes[stack.pop()]; if (n.mesh !== undefined) meshNodes.push(n); (n.children || []).forEach((c) => stack.push(c)); }
  for (const tn of meshNodes) {
    const sn = src.json.nodes.find((n) => n.name === tn.name && n.mesh !== undefined);
    const sp = src.json.meshes[sn.mesh].primitives[0]; const tp = json.meshes[tn.mesh].primitives[0];
    const sa = src.json.accessors[sp.indices]; const sbv = src.json.bufferViews[sa.bufferView];
    const bytes = src.bin.subarray((sbv.byteOffset || 0) + (sa.byteOffset || 0), (sbv.byteOffset || 0) + (sa.byteOffset || 0) + sbv.byteLength - (sa.byteOffset || 0));
    const p = pad4(binLen); if (p) { extra.push(Buffer.alloc(p)); binLen += p; }
    json.bufferViews.push({ buffer: 0, byteOffset: binLen, byteLength: bytes.length, target: 34963 });
    extra.push(Buffer.from(bytes)); binLen += bytes.length;
    const ta = json.accessors[tp.indices];
    // fresh accessor identical to the source definition (component type, count, min/max)
    json.accessors.push({ ...sa, bufferView: json.bufferViews.length - 1, byteOffset: 0 });
    tp.indices = json.accessors.length - 1; restored++;
    void ta;
  }
});
const newBin = Buffer.concat([bin, ...extra]); const binPad = pad4(newBin.length);
const finalBin = Buffer.concat([newBin, Buffer.alloc(binPad)]);
json.buffers[0].byteLength = finalBin.length;
let js = Buffer.from(JSON.stringify(json), 'utf8'); js = Buffer.concat([js, Buffer.alloc(pad4(js.length), 0x20)]);
const header = Buffer.alloc(12); header.write('glTF', 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + 8 + js.length + 8 + finalBin.length, 8);
const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.write('JSON', 4);
const bh = Buffer.alloc(8); bh.writeUInt32LE(finalBin.length, 0); bh.write('BIN\0', 4);
fs.writeFileSync(file, Buffer.concat([header, jh, js, bh, finalBin]));
console.log(`restored ${restored} stone index buffers uncompressed in ${file}`);
