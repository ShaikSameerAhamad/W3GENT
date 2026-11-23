// W3GENT gauntlet — object-only Three.js preview (cinematic pass).
// Scroll scrubs the baked 'PowerUp' clip, following the approved storyboard:
//   1 POWERLESS  open hand
//   2 APPROACH   the four stones descend slowly from above while the fingers curl with the scroll
//   3 ALIGN      stones hover in a row above the knuckles, hand almost closed
//   4 LOCK       stones seat together at the exact moment the hand closes into a strong fist (impact + squeeze)
//   5 POWERED    the stones' own coloured light floods the armour; the W3 logo glows white
// Look: dark warm studio (custom HDR environment, no white room reflections), soft key shadows, SELECTIVE bloom
// (only stones / logo / embers glow — the armour never hazes), filmic grade with vignette and fine grain.
// The stones' visible materials are never modified (provided v0.2 assets). Their glow comes from a bloom-only
// emissive pass and coloured lights. Every scroll-driven value is a pure function of the scrubbed time (reversible).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const MODEL = new URLSearchParams(location.search).get('model') || './models/W3GENT_Gauntlet_PowerUp.web.glb';
const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const BG = new THREE.Color(0x040405);
scene.background = BG;

// ---------- cinematic environment: black stage, warm orange softboxes behind, dim warm top, faint cool fill ----------
function studioEnv() {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x010101);
  const panel = (w, h, hex, k, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m);
  };
  panel(2.2, 7, 0xff6a1a, 2.6, [-4.2, 0.8, -2.2]);   // left rim softbox
  panel(2.2, 7, 0xff8a34, 2.6, [4.2, 0.4, -2.0]);    // right rim softbox
  panel(5, 1.6, 0xffcf9e, 0.55, [0.8, 4.5, 2.5]);    // soft warm top light
  panel(4, 3, 0x41506a, 0.18, [-3.5, -1.2, 3.0]);    // faint cool fill (keeps blacks from going muddy)
  return s;
}
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(studioEnv(), 0.02).texture;
scene.environmentIntensity = 0.9;

// ---------- lights ----------
const rimL = new THREE.DirectionalLight(0xff7a26, 3.6); rimL.position.set(-2, 0.6, -1.2);
const rimR = new THREE.DirectionalLight(0xff9038, 3.6); rimR.position.set(2, 0.4, -1.0);
const key = new THREE.DirectionalLight(0xffd6ae, 0.9); key.position.set(0.8, 1.6, 2.2);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -0.6, right: 0.6, top: 0.7, bottom: -0.7, near: 0.5, far: 6 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.shadow.radius = 4;
const fill = new THREE.DirectionalLight(0x8ea3c8, 0.12); fill.position.set(-1, -0.3, 1.5);
scene.add(rimL, rimR, key, fill);

const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
const controls = new OrbitControls(camera, canvas);
controls.enableZoom = false; controls.enablePan = false; controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minPolarAngle = Math.PI * 0.2; controls.maxPolarAngle = Math.PI * 0.8;

// ---------- helpers ----------
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const GLOW = glowTexture();

// ---------- load ----------
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const gltf = await loader.loadAsync(MODEL);
const root = gltf.scene; scene.add(root);
const clip = gltf.animations.find((a) => a.name === 'PowerUp') || gltf.animations[0];
const mixer = new THREE.AnimationMixer(root);
const action = mixer.clipAction(clip); action.setLoop(THREE.LoopOnce); action.clampWhenFinished = true; action.play();
const DURATION = clip.duration;

const BLOOM = 1;                                   // layer for objects that may glow
let logoMesh = null;
root.traverse((o) => {
  if (!o.isMesh) return;
  o.frustumCulled = false;
  if (o.name === 'Logo_Decal' || o.parent?.name === 'Logo_Decal') { logoMesh = o; o.receiveShadow = true; return; }
  o.castShadow = true; o.receiveShadow = true;
});
if (!logoMesh) root.traverse((o) => { if (o.isMesh && o.material?.name?.includes('Logo')) logoMesh = o; });

// logo: white glow after power-up (emissive from its own map) + bloom-only version
const logoMat = logoMesh.material;
logoMat.emissive = new THREE.Color(1, 1, 1); logoMat.emissiveMap = logoMat.map; logoMat.emissiveIntensity = 0; logoMat.needsUpdate = true;
// logo: lit from within + a tight glow hugging the letters (shares the tight bloom radius, low gain = no wide halo)
logoMesh.layers.enable(BLOOM);
const logoBloomMat = new THREE.MeshBasicMaterial({ map: logoMat.map, transparent: true, depthWrite: false, color: new THREE.Color(0, 0, 0) });
const plateCenter = new THREE.Box3().setFromObject(logoMesh).getCenter(new THREE.Vector3());
const logoLight = new THREE.PointLight(0xf2f4ff, 0, 0.09, 2); logoLight.position.copy(plateCenter).add(new THREE.Vector3(0, 0, 0.05)); scene.add(logoLight);

// ---------- stones: authored look + coloured light + bloom-only emissive glow ----------
const stones = [];
const stoneNodes = []; root.traverse((n) => { if (/^Stone_\d+_[a-z]+$/.test(n.name)) stoneNodes.push(n); });
stoneNodes.sort((a, b) => a.name.localeCompare(b.name)).forEach((node) => {
  const ud = node.userData || {};
  const color = new THREE.Color(ud.color || '#ffffff');
  const track = clip.tracks.find((t) => t.name === `${node.name}.position`);
  const interp = track.createInterpolant(new Float32Array(3));
  const sample = (t) => new THREE.Vector3().fromArray(interp.evaluate(Math.min(Math.max(t, 0), DURATION)));
  const seat = sample(DURATION);
  const normal = sample(ud.attach_time - 0.3).sub(seat).normalize();
  const parts = [];
  node.traverse((o) => {
    if (!o.isMesh) return;
    o.layers.enable(BLOOM); o.castShadow = true;
    const m = o.material;   // untouched authored material (visible pass)
    const bm = new THREE.MeshBasicMaterial({ map: m.emissiveMap || m.map, color: m.emissive.clone() });
    parts.push({ mesh: o, bloomMat: bm, base: m.emissive.clone() });
  });
  // coloured light from each stone = two spotlights at the socket aimed AWAY from the stone face:
  // 'light' sweeps down the back of the hand, 'spill' sweeps up over the knuckles/fingers.
  // The stone sits outside both cones, so it keeps its authored colour instead of being washed out.
  const mkSpot = (dir, reach) => {
    const sp = new THREE.SpotLight(color, 0, reach, 0.72, 0.85, 2);
    sp.position.copy(seat).addScaledVector(normal, 0.022);
    sp.target.position.copy(seat).addScaledVector(normal, 0.05).add(dir); scene.add(sp, sp.target); return sp;
  };
  const light = mkSpot(new THREE.Vector3(0, -0.3, 0), 0.6);
  const spill = mkSpot(new THREE.Vector3(0, 0.3, -0.05), 0.45);
  stones.push({ node, color, seat, normal, parts, light, spill, t0: ud.start_time, ta: ud.attach_time });
});
const LOCK = Math.max(...stones.map((s) => s.ta));
const POWER_END = Math.min(DURATION - 0.2, LOCK + 1.9);
const knuckles = stones.reduce((a, s) => a.add(s.seat), new THREE.Vector3()).multiplyScalar(1 / stones.length);

// embers rising from the fist (POWERED) — warm, tiny, glow through bloom
const EMBERS = 140, emberGeo = new THREE.BufferGeometry(), eSeed = new Float32Array(EMBERS * 4);
for (let i = 0; i < EMBERS; i++) eSeed.set([(Math.random() - 0.5) * 0.26, (Math.random() - 0.5) * 0.12, Math.random(), 0.5 + Math.random()], i * 4);
emberGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(EMBERS * 3), 3));
const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ size: 0.006, map: GLOW, color: 0xffb070, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
embers.layers.enable(BLOOM); scene.add(embers);

// ---------- post: selective bloom + filmic grade ----------
const rtOpts = { type: THREE.HalfFloatType };
const bloomComposer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, rtOpts));
bloomComposer.renderToScreen = false;
bloomComposer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.28, 0.0);   // tight radius: brightens the stones, little spill
bloomComposer.addPass(bloomPass);

const mixPass = new ShaderPass(new THREE.ShaderMaterial({
  uniforms: { baseTexture: { value: null }, bloomTexture: { value: bloomComposer.renderTarget2.texture } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv; void main(){ gl_FragColor = texture2D(baseTexture, vUv) + texture2D(bloomTexture, vUv); }',
}), 'baseTexture');
mixPass.needsSwap = true;
const gradePass = new ShaderPass(new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.42 }, uGrain: { value: 0.022 }, uAspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uVignette, uGrain, uAspect; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(c, c * vec3(0.93, 0.98, 1.06), (1.0 - smoothstep(0.0, 0.35, l)) * 0.35);  // cool, deep shadows
      c = mix(c, c * vec3(1.05, 1.0, 0.93), smoothstep(0.45, 1.0, l) * 0.35);           // warm highlights
      c = (c - 0.5) * 1.06 + 0.5;                                                        // gentle contrast
      vec2 d = (vUv - 0.5) * vec2(uAspect, 1.0);
      c *= 1.0 - uVignette * smoothstep(0.25, 0.95, length(d));
      c += (hash(vUv * 1024.0 + fract(uTime) * 61.0) - 0.5) * uGrain;
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
}));
const finalComposer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, rtOpts));
finalComposer.addPass(new RenderPass(scene, camera));
finalComposer.addPass(mixPass);
finalComposer.addPass(new OutputPass());
finalComposer.addPass(gradePass);

const darkMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
const bloomLayer = new THREE.Layers(); bloomLayer.set(BLOOM);
const stash = [];
function renderBloom(stoneGain, logoGain) {
  scene.traverse((o) => {
    if (o.isMesh && !o.layers.test(bloomLayer)) { stash.push([o, 'material', o.material]); o.material = darkMat; }
    else if ((o.isSprite || o.isPoints) && !o.layers.test(bloomLayer)) { stash.push([o, 'visible', o.visible]); o.visible = false; }
  });
  for (const s of stones) for (const p of s.parts) {
    p.bloomMat.color.copy(p.base).multiplyScalar(stoneGain);
    stash.push([p.mesh, 'material', p.mesh.material]); p.mesh.material = p.bloomMat;
  }
  logoBloomMat.color.setScalar(logoGain);
  stash.push([logoMesh, 'material', logoMesh.material]); logoMesh.material = logoBloomMat;
  scene.background = null;
  bloomComposer.render();
  scene.background = BG;
  while (stash.length) { const [o, k, v] = stash.pop(); o[k] = v; }
}

// ---------- framing ----------
const box = new THREE.Box3().setFromObject(root);
const center = box.getCenter(new THREE.Vector3());
function frame(t) {
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const fullDist = Math.max(0.6 / tanH, 0.36 / (tanH * camera.aspect));
  const near = smooth(stones[0].t0 + 2, LOCK, t) * (1 - 0.45 * smooth(LOCK + 0.3, POWER_END, t));
  const target = new THREE.Vector3(center.x, lerp(center.y, knuckles.y - 0.12, near * 0.8), 0);
  const dt = t - LOCK; const shake = dt > 0 ? 0.006 * Math.exp(-dt * 8) * Math.sin(dt * 70) : 0;   // impact
  return { target, dist: fullDist * lerp(1, 0.72, near), shake };
}

// ---------- scroll -> progress (smoothed, fully reversible) ----------
let targetP = 0, shownP = 0, forcedP = null;
const readScroll = () => { const max = document.documentElement.scrollHeight - innerHeight; targetP = max > 0 ? clamp01(scrollY / max) : 0; };
addEventListener('scroll', readScroll, { passive: true });

const tmp = new THREE.Vector3();
let stoneGain = 0, logoGain = 0;
function applyProgress(p, now) {
  const t = p * DURATION * 0.99999;
  action.time = t; mixer.update(0);
  const dtL = t - LOCK, locked = dtL >= 0;
  const impact = locked ? Math.exp(-dtL * 3.0) : 0;
  const power = smooth(LOCK, POWER_END, t);
  const beat = 0.5 + 0.5 * Math.sin(now * 2.2);
  for (const s of stones) {
    const moving = t > s.t0 && t < s.ta;
    const near = smooth(s.t0 + 1.5, s.ta, t);
    // coloured light from each stone — this is what lights the armour once powered
    s.light.intensity = locked ? 0.9 + 1.2 * impact + 0.25 * power * beat : 0;
    s.spill.intensity = locked ? 0.6 + 0.9 * impact + 0.15 * power * beat : 0;
  }
  stoneGain = t < stones[0].t0 ? 0 : (locked ? 1.15 + 0.8 * impact + 0.12 * power * beat : 0.45 + 0.35 * smooth(stones[0].t0, LOCK, t));
  const logoOn = smooth(LOCK + 0.5, POWER_END, t);
  logoGain = 0.42 * logoOn * (0.94 + 0.06 * beat);   // soft edge glow only
  logoMat.emissiveIntensity = 1.5 * logoOn;   // self-lit, but the bevel + metal reflections still read
  logoLight.intensity = 0.007 * logoOn;   // faint light kiss on the plate right around the logo
  bloomPass.strength = 0.6 + 0.25 * power + 0.3 * impact;
  // the white/neutral key steps back as the stones take over the lighting
  key.intensity = lerp(0.9, 0.45, power); key.color.setHex(0xffd6ae);
  rimL.intensity = lerp(3.6, 2.4, power); rimR.intensity = lerp(3.6, 2.4, power);
  scene.environmentIntensity = lerp(0.9, 0.6, power);
  embers.material.opacity = 0.55 * power;
  const ep = emberGeo.getAttribute('position');
  for (let i = 0; i < EMBERS; i++) {
    const life = (eSeed[i * 4 + 2] + now * 0.2 * eSeed[i * 4 + 3]) % 1;
    ep.setXYZ(i, knuckles.x + eSeed[i * 4] * (1 + life * 0.6) + Math.sin(now * 1.3 + i) * 0.01,
      knuckles.y - 0.05 + life * 0.42, knuckles.z * 0.4 + eSeed[i * 4 + 1]);
  }
  ep.needsUpdate = true;
  return t;
}

// ---------- loop ----------
const userDir = new THREE.Vector3();
function resize() {
  const w = innerWidth, h = innerHeight, pr = renderer.getPixelRatio();
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  bloomComposer.setPixelRatio(pr); finalComposer.setPixelRatio(pr);
  bloomComposer.setSize(w, h); finalComposer.setSize(w, h);
  gradePass.uniforms.uAspect.value = w / h;
}
addEventListener('resize', resize); resize(); readScroll();
const f0 = frame(0); camera.position.set(f0.target.x, f0.target.y + 0.02, f0.dist); controls.target.copy(f0.target); controls.update();
const clock = new THREE.Clock();
function tick() {
  const now = clock.getElapsedTime();
  shownP = forcedP !== null ? forcedP : lerp(shownP, targetP, 0.1);
  if (forcedP === null && Math.abs(shownP - targetP) < 1e-4) shownP = targetP;
  const t = applyProgress(shownP, now);
  const f = frame(t);
  userDir.copy(camera.position).sub(controls.target).normalize();
  controls.target.copy(f.target).add(tmp.set(f.shake, f.shake * 0.6, 0));
  camera.position.copy(controls.target).addScaledVector(userDir, f.dist);
  controls.update();
  gradePass.uniforms.uTime.value = now;
  renderBloom(stoneGain, logoGain);
  finalComposer.render();
  requestAnimationFrame(tick);
}
tick();
document.getElementById('fade').classList.add('gone');

// hook for automated visual verification
window.__w3 = { setProgress: (p) => { forcedP = p === null ? null : clamp01(p); }, get progress() { return shownP; }, duration: DURATION, lock: LOCK, ready: true, dbg: { bloomPass, stones, key, rimL, rimR, scene, renderer } };
