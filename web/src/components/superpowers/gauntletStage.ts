import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import gsap from "gsap";

/**
 * Section 03 stage. One WebGL scene, two acts, driven by a single scroll progress p (0..1):
 *   SHOWCASE  p < ASSEMBLY_START : one stone at a time (Discover -> Connect -> Create -> Act), on the right
 *   ASSEMBLY  p >= ASSEMBLY_START: the back of the hand rises, the approved 'PowerUp' clip is scrubbed:
 *             stones descend while the fingers curl, lock = strong fist, then power-up light. Brief hold at the end.
 * The stones are the provided v0.2 assets embedded verbatim in the gauntlet GLB: their materials are never
 * modified. Glow = bloom-only emissive pass (selective bloom) + coloured spotlights aimed away from the stones.
 * Everything is a pure function of p (+ an ambient pulse), so reverse scrolling rewinds exactly.
 */

const MESHOPT_URL = "/vendor/meshopt_decoder.module.js";

export const TIMELINE = {
  intro: [0, 0.06] as const,
  powers: [0.06, 0.54] as const, // four equal windows
  assemblyStart: 0.54,
  riseEnd: 0.62,
  clip: [0.58, 0.95] as const, // scroll window mapped to the full PowerUp clip
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** yield to the browser (idle time when available) so heavy setup never blocks scrolling */
const idle = () =>
  new Promise<void>((r) =>
    "requestIdleCallback" in window ? window.requestIdleCallback(() => r(), { timeout: 250 }) : setTimeout(r, 16),
  );

type BloomPart = { mesh: THREE.Mesh; bloomMat: THREE.MeshBasicMaterial; base: THREE.Color };
type Stone = {
  node: THREE.Object3D; color: THREE.Color; seat: THREE.Vector3; normal: THREE.Vector3;
  light: THREE.SpotLight; spill: THREE.SpotLight; t0: number; ta: number;
};
type Showcase = { group: THREE.Group; inner: THREE.Object3D; back: THREE.PointLight; size: number };

function studioEnv() {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x010101);
  const panel = (w: number, h: number, hex: number, k: number, pos: [number, number, number]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  panel(2.2, 7, 0xff6a1a, 2.6, [-4.2, 0.8, -2.2]);
  panel(2.2, 7, 0xff8a34, 2.6, [4.2, 0.4, -2.0]);
  panel(5, 1.6, 0xffcf9e, 0.55, [0.8, 4.5, 2.5]);
  panel(4, 3, 0x41506a, 0.18, [-3.5, -1.2, 3.0]);
  return s;
}

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.3, "rgba(255,255,255,0.5)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class GauntletStage {
  readonly ready: Promise<void>;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
  private bg = new THREE.Color(0x0a0d11);
  private bloomComposer!: EffectComposer;
  private finalComposer!: EffectComposer;
  private bloomPass!: UnrealBloomPass;
  private gradePass!: ShaderPass;
  private darkMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  private bloomLayer = new THREE.Layers();
  private rimL = new THREE.DirectionalLight(0xff7a26, 3.6);
  private rimR = new THREE.DirectionalLight(0xff9038, 3.6);
  private key = new THREE.DirectionalLight(0xffd6ae, 0.9);
  private root?: THREE.Object3D;
  private action?: THREE.AnimationAction;
  private mixer?: THREE.AnimationMixer;
  private duration = 10;
  private stones: Stone[] = [];
  private parts: BloomPart[] = [];
  private showcase: Showcase[] = [];
  private logoMesh?: THREE.Mesh;
  private logoMat?: THREE.MeshStandardMaterial;
  private logoBloomMat?: THREE.MeshBasicMaterial;
  private logoLight = new THREE.PointLight(0xf2f4ff, 0, 0.09, 2);
  private embers!: THREE.Points;
  private emberSeed = new Float32Array(0);
  private lock = 7.6;
  private powerEnd = 9.5;
  private center = new THREE.Vector3();
  private knuckles = new THREE.Vector3();
  private target = 0;
  private shown = 0;
  private stoneGain = 0;
  private logoGain = 0;
  private raf = 0;
  private running = false;
  private clock = new THREE.Clock();
  private ro: ResizeObserver;
  private mobile = false;

  /** progress reporter (0..1) for the intro loader: download 0–70 %, decode 75 %, GPU warm-up 75–100 % */
  private report: (v: number) => void;

  constructor(private host: HTMLElement, modelUrl: string, onProgress?: (v: number) => void) {
    this.report = onProgress ?? (() => {});
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    const r = this.renderer;
    this.maxPR = Math.min(window.devicePixelRatio || 1, 1.5);
    r.setPixelRatio(Math.min(this.maxPR, 1.25));
    this.maxPR = Math.min(this.maxPR, 1.25);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.95;
    r.outputColorSpace = THREE.SRGBColorSpace;
    // no live shadow map: ambient occlusion is baked into the gauntlet textures, and a shadow pass would
    // re-skin the 237k-vertex hand every frame for a barely visible effect
    r.shadowMap.enabled = false;
    r.domElement.className = "block h-full w-full";
    r.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(r.domElement);

    this.scene.background = this.bg;
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(studioEnv(), 0.02).texture;
    pm.dispose();
    this.scene.environmentIntensity = 0.9;
    this.rimL.position.set(-2, 0.6, -1.2);
    this.rimR.position.set(2, 0.4, -1.0);
    this.key.position.set(0.8, 1.6, 2.2);
    this.key.castShadow = false;
    this.key.shadow.mapSize.set(1024, 1024);
    Object.assign(this.key.shadow.camera, { left: -0.6, right: 0.6, top: 0.7, bottom: -0.7, near: 0.5, far: 6 });
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.012;
    const fill = new THREE.DirectionalLight(0x8ea3c8, 0.12);
    fill.position.set(-1, -0.3, 1.5);
    this.scene.add(this.rimL, this.rimR, this.key, fill, this.logoLight);
    this.bloomLayer.set(1);
    this.setupPost();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.ready = this.load(modelUrl);
  }

  private setupPost() {
    const r = this.renderer;
    const rt = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    this.bloomComposer = new EffectComposer(r, rt());
    this.bloomComposer.renderToScreen = false;
    this.bloomComposer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.28, 0.0);
    this.bloomComposer.addPass(this.bloomPass);
    const vs = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
    // ONE final full-screen pass: scene + bloom, ACES tone mapping, sRGB, filmic grade, vignette and grain
    // (replaces separate mix / output / grade passes -> two fewer full-resolution passes per frame)
    this.gradePass = new ShaderPass(
      new THREE.ShaderMaterial({
        uniforms: {
          baseTexture: { value: null },
          bloomTexture: { value: this.bloomComposer.renderTarget2.texture },
          uExposure: { value: 0.95 },
          uTime: { value: 0 }, uVignette: { value: 0.38 }, uGrain: { value: 0.018 }, uAspect: { value: 1 },
        },
        vertexShader: vs,
        fragmentShader: `uniform sampler2D baseTexture; uniform sampler2D bloomTexture;
          uniform float uExposure, uTime, uVignette, uGrain, uAspect; varying vec2 vUv;
          vec3 w3RrtOdtFit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
          vec3 w3Aces(vec3 color){
            const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
            const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
            color *= uExposure / 0.6; color = IN * color; color = w3RrtOdtFit(color); color = OUT * color; return clamp(color, 0.0, 1.0);
          }
          vec3 w3ToSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
          float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          void main(){
            vec3 c = texture2D(baseTexture, vUv).rgb + texture2D(bloomTexture, vUv).rgb;
            c = w3ToSRGB(w3Aces(c));
            float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
            c = mix(c, c * vec3(0.93, 0.98, 1.06), (1.0 - smoothstep(0.0, 0.35, l)) * 0.35);
            c = mix(c, c * vec3(1.05, 1.0, 0.93), smoothstep(0.45, 1.0, l) * 0.35);
            c = (c - 0.5) * 1.06 + 0.5;
            vec2 d = (vUv - 0.5) * vec2(uAspect, 1.0);
            c *= 1.0 - uVignette * smoothstep(0.25, 0.95, length(d));
            c += (hash(vUv * 1024.0 + fract(uTime) * 61.0) - 0.5) * uGrain;
            gl_FragColor = vec4(max(c, 0.0), 1.0);
          }`,
      }),
      "baseTexture",
    );
    this.finalComposer = new EffectComposer(r, rt());
    this.finalComposer.addPass(new RenderPass(this.scene, this.camera));
    this.finalComposer.addPass(this.gradePass);
  }

  private async load(url: string) {
    // meshopt geometry is decompressed in background workers (keeps the main thread free while the visitor scrolls).
    // The decoder is served un-bundled from /public: its worker code is built from Function#toString and breaks
    // if a minifier renames its internals.
    const { MeshoptDecoder } = (await import(/* webpackIgnore: true */ MESHOPT_URL)) as {
      MeshoptDecoder: { ready: Promise<void>; useWorkers: (n: number) => void; supported: boolean; decodeGltfBuffer: unknown };
    };
    await MeshoptDecoder.ready;
    const { useWorkers: startDecoderWorkers } = MeshoptDecoder; // not a React hook (name collision with the lint rule)
    startDecoderWorkers(2);
    const gltf = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder as unknown as Parameters<GLTFLoader["setMeshoptDecoder"]>[0])
      .loadAsync(url, (e) => {
        if (e.lengthComputable && e.total > 0) this.report(0.7 * (e.loaded / e.total));
      });
    this.report(0.75);
    await idle();
    const root = gltf.scene;
    this.root = root;
    this.scene.add(root);
    const clip = gltf.animations.find((a) => a.name === "PowerUp") ?? gltf.animations[0];
    this.duration = clip.duration;
    this.mixer = new THREE.AnimationMixer(root);
    this.action = this.mixer.clipAction(clip);
    this.action.setLoop(THREE.LoopOnce, 1);
    this.action.clampWhenFinished = true;
    this.action.play();

    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.frustumCulled = false;
      if (m.name === "Logo_Decal" || m.parent?.name === "Logo_Decal") {
        this.logoMesh = m;
        m.receiveShadow = true;
        return;
      }
      m.castShadow = true;
      m.receiveShadow = true;
    });

    // logo: self-lit white after power-up + tight glow hugging the letters
    if (this.logoMesh) {
      const lm = this.logoMesh.material as THREE.MeshStandardMaterial;
      this.logoMat = lm;
      lm.emissive = new THREE.Color(1, 1, 1);
      lm.emissiveMap = lm.map;
      lm.emissiveIntensity = 0;
      lm.needsUpdate = true;
      this.logoMesh.layers.enable(1);
      this.logoBloomMat = new THREE.MeshBasicMaterial({ map: lm.map, transparent: true, depthWrite: false, color: 0x000000 });
      const pc = new THREE.Box3().setFromObject(this.logoMesh).getCenter(new THREE.Vector3());
      this.logoLight.position.copy(pc).add(new THREE.Vector3(0, 0, 0.05));
    }

    const nodes: THREE.Object3D[] = [];
    root.traverse((n) => { if (/^Stone_\d+_[a-z]+$/.test(n.name)) nodes.push(n); });
    nodes.sort((a, b) => a.name.localeCompare(b.name));
    for (const node of nodes) {
      const ud = node.userData as { color?: string; start_time: number; attach_time: number };
      const color = new THREE.Color(ud.color ?? "#ffffff");
      const track = clip.tracks.find((t) => t.name === `${node.name}.position`)!;
      const interp = track.createInterpolant();
      const sample = (t: number) => new THREE.Vector3().fromArray(interp.evaluate(Math.min(Math.max(t, 0), this.duration)) as Float32Array);
      const seat = sample(this.duration);
      const normal = sample(ud.attach_time - 0.3).sub(seat).normalize();
      node.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        this.registerBloom(m);
      });
      const spot = (dir: THREE.Vector3, reach: number) => {
        const sp = new THREE.SpotLight(color, 0, reach, 0.72, 0.85, 2);
        sp.position.copy(seat).addScaledVector(normal, 0.022);
        sp.target.position.copy(seat).addScaledVector(normal, 0.05).add(dir);
        this.scene.add(sp, sp.target);
        return sp;
      };
      this.stones.push({
        node, color, seat, normal, t0: ud.start_time, ta: ud.attach_time,
        light: spot(new THREE.Vector3(0, -0.3, 0), 0.6), spill: spot(new THREE.Vector3(0, 0.3, -0.05), 0.45),
      });
    }
    this.lock = Math.max(...this.stones.map((s) => s.ta));
    this.powerEnd = Math.min(this.duration - 0.2, this.lock + 1.9);
    this.knuckles = this.stones.reduce((a, s) => a.add(s.seat), new THREE.Vector3()).multiplyScalar(1 / this.stones.length);
    this.center = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3());

    // SHOWCASE: clones of the same stones (shared, unmodified materials) presented one at a time
    for (const s of this.stones) {
      const inner = s.node.clone(true);
      inner.position.set(0, 0, 0);
      inner.quaternion.identity();
      inner.scale.setScalar(1);
      // centre the clone
      const b = new THREE.Box3().setFromObject(inner);
      const c = b.getCenter(new THREE.Vector3());
      const size = b.getSize(new THREE.Vector3()).length();
      const pivot = new THREE.Group();
      inner.position.sub(c);
      pivot.add(inner);
      inner.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = false; this.registerBloom(m); } });
      const group = new THREE.Group();
      group.add(pivot);
      // the back light lives in the scene (always "visible", intensity 0 when unused): if it sat in the toggled group,
      // the scene's light count would change as stones cross-fade and three.js would recompile every shader (~0.5 s stall)
      const back = new THREE.PointLight(s.color, 0, 3, 2);
      this.scene.add(back);
      group.visible = false;
      this.scene.add(group);
      this.showcase.push({ group, inner: pivot, back, size });
    }

    // embers (POWERED)
    const N = 140;
    this.emberSeed = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) this.emberSeed.set([(Math.random() - 0.5) * 0.26, (Math.random() - 0.5) * 0.12, Math.random(), 0.5 + Math.random()], i * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.embers = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.006, map: glowTexture(), color: 0xffb070, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.embers.layers.enable(1);
    this.scene.add(this.embers);
    this.apply(this.shown, 0);
    await this.precompile();
  }

  private registerBloom(m: THREE.Mesh) {
    m.layers.enable(1);
    const mat = m.material as THREE.MeshStandardMaterial;
    this.parts.push({ mesh: m, bloomMat: new THREE.MeshBasicMaterial({ map: mat.emissiveMap ?? mat.map, color: mat.emissive.clone() }), base: mat.emissive.clone() });
  }

  /** scroll progress at which the stones lock (for DOM choreography) */
  get lockProgress() {
    return TIMELINE.clip[0] + (this.lock / this.duration) * (TIMELINE.clip[1] - TIMELINE.clip[0]);
  }

  setProgress(p: number, immediate = false) {
    this.target = clamp01(p);
    if (immediate) this.shown = this.target;
  }

  /** start/stop the render loop (only while the section is near the viewport) */
  setActive(on: boolean) {
    if (on === this.running) return;
    this.running = on;
    // rendered on the SAME ticker that drives Lenis + ScrollTrigger (added after them), so every frame draws the
    // scroll position of that very frame — a separate requestAnimationFrame loop could run before the scroll
    // update on alternate frames and show the previous position (visible judder)
    if (on) gsap.ticker.add(this.tick);
    else gsap.ticker.remove(this.tick);
  }
  private tick = () => this.frame();

  /** rolling average frame interval (ms), for diagnostics + adaptive quality */
  fpsMs = 16;
  private lastNow = 0;

  /**
   * GPU warm-up spread over idle time so nothing blocks scrolling:
   *  1) upload textures one per idle slot, 2) compile every shader variant asynchronously (visible pass AND the
   *  bloom/dark swap variants, incl. the skinned ones), 3) one warm render of shadows + composers in idle time.
   */
  private warming = false;
  private async precompile() {
    this.warming = true;
    const vis = this.showcase.map((s) => s.group.visible);
    this.root!.visible = true;
    this.showcase.forEach((s) => (s.group.visible = true));

    const textures = new Set<THREE.Texture>();
    const collect = (m: THREE.Material) => {
      for (const v of Object.values(m)) if (v && (v as THREE.Texture).isTexture) textures.add(v as THREE.Texture);
    };
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) (Array.isArray(m.material) ? m.material : [m.material]).forEach(collect);
    });
    this.parts.forEach((p) => collect(p.bloomMat));
    let i = 0;
    for (const t of textures) {
      await idle();
      this.renderer.initTexture(t);
      this.report(0.75 + 0.15 * (++i / textures.size));
    }

    await idle();
    await this.renderer.compileAsync(this.scene, this.camera);
    // bloom-pass variants (dark skinned material, emissive-only stone materials, logo)
    this.swapForBloom();
    await this.renderer.compileAsync(this.scene, this.camera);
    this.restoreSwap();

    await idle();
    this.renderBloom();
    this.finalComposer.render();
    this.showcase.forEach((s, i) => (s.group.visible = vis[i]));
    this.apply(this.shown, 0);
    this.warming = false;
    this.report(1);
  }

  private lastShadowP = -1;
  private idleFrame = 0;
  private maxPR = 1.25;
  private slowFrames = 0;
  private fastFrames = 0;
  /** adaptive resolution: drop the pixel ratio on slow GPUs, raise it again when there's headroom */
  private adaptQuality() {
    const pr = this.renderer.getPixelRatio();
    if (this.fpsMs > 36) { this.slowFrames++; this.fastFrames = 0; } else if (this.fpsMs < 14) { this.fastFrames++; this.slowFrames = 0; }
    // only step down when genuinely struggling (< ~28 fps for 1.5 s); never below 1.0 unless it is very slow
    const floor = this.fpsMs > 50 ? 0.75 : 1.0;
    if (this.slowFrames > 45 && pr > floor) { this.setPR(Math.max(floor, pr - 0.25)); this.slowFrames = 0; }
    else if (this.fastFrames > 240 && pr < this.maxPR) { this.setPR(Math.min(this.maxPR, pr + 0.25)); this.fastFrames = 0; }
  }
  private setPR(pr: number) {
    this.renderer.setPixelRatio(pr);
    this.resize();
  }
  private frame() {
    if (this.warming) return;
    const now = this.clock.getElapsedTime();
    if (this.lastNow) this.fpsMs = this.fpsMs * 0.95 + (now - this.lastNow) * 1000 * 0.05;
    this.lastNow = now;
    // Lenis already smooths the scroll; following it directly keeps the 3D scene in lock-step with the DOM
    // (nav highlight, heading fade) at any frame rate — a second, per-frame easing here made the scene trail.
    this.shown = this.target;
    // full frame rate while the scroll moves the scene; when it holds still only the ambient pulse changes,
    // so render every other frame (halves GPU load and leaves headroom for the page's own scrolling/compositing)
    const moving = Math.abs(this.shown - this.lastShadowP) > 1e-5;
    this.lastShadowP = this.shown;
    this.idleFrame = moving ? 0 : this.idleFrame + 1;
    if (!moving && this.idleFrame % 2 === 1) return;
    if (this.root) this.apply(this.shown, now);
    this.adaptQuality();
    this.gradePass.uniforms.uTime.value = now;
    this.renderBloom();
    this.finalComposer.render();
  }

  /**
   * Landing-page framing (handoff p.14–15): the camera frames the BACK of the hand at the knuckles with the stones
   * arriving from above and the forearm cropped. After the lock it pulls back to reveal the whole powered gauntlet
   * (and its glowing W3 logo) while the section heading fades out.
   */
  private shot(t: number) {
    const tanH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const reveal = smooth(this.lock + 0.35, this.powerEnd, t);
    const tight = smooth((this.stones[0]?.t0 ?? 1) + 3, this.lock, t) * (1 - reveal); // gentle push-in toward the lock
    const extent = lerp(lerp(0.78, 0.66, tight), 1.18, reveal) * (this.mobile ? 1.12 : 1);
    const widthNeed = this.mobile ? 0.42 : 0.3;
    const dist = Math.max(extent / 2 / tanH, widthNeed / (tanH * this.camera.aspect));
    const ty = lerp(this.knuckles.y + 0.07, this.center.y + 0.02, reveal);
    const dt = t - this.lock;
    const shake = dt > 0 ? 0.005 * Math.exp(-dt * 8) * Math.sin(dt * 70) : 0;
    return { tx: this.center.x, ty, dist, shake, shift: lerp(this.mobile ? 0.1 : 0.13, 0.0, reveal) };
  }

  private viewShift = -1;
  private setShift(shift: number) {
    if (Math.abs(shift - this.viewShift) < 1e-4) return;
    this.viewShift = shift;
    const w = Math.max(this.host.clientWidth, 1), h = Math.max(this.host.clientHeight, 1);
    this.camera.setViewOffset(w, h, 0, -h * shift, w, h);
    this.camera.updateProjectionMatrix();
  }

  private apply(p: number, now: number) {
    const T = TIMELINE;
    const beat = 0.5 + 0.5 * Math.sin(now * 2.2);
    const assembling = p >= T.assemblyStart;
    this.root!.visible = assembling;

    // ---------------- SHOWCASE (one stone at a time) ----------------
    const [a0, a1] = T.powers;
    const win = (a1 - a0) / 4;
    const tanH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const camDist = 2.2;
    const visH = 2 * camDist * tanH, visW = visH * this.camera.aspect;
    this.showcase.forEach((s, i) => {
      const w0 = a0 + i * win, w1 = w0 + win;
      const enter = smooth(w0, w0 + win * 0.28, p);
      const exit = i === 3 ? smooth(T.assemblyStart - 0.02, T.assemblyStart, p) : smooth(w1 - win * 0.18, w1 + win * 0.06, p);
      const vis = enter * (1 - exit);
      s.group.visible = !assembling && vis > 0.001;
      if (!s.group.visible) { s.back.intensity = 0; return; }
      const fit = (visH * (this.mobile ? 0.3 : 0.42)) / s.size; // apparent size
      const baseX = this.mobile ? 0 : visW * 0.2;
      const baseY = this.mobile ? -visH * 0.12 : -visH * 0.03;
      // enter rising from below, exit drifting up and away
      const y = baseY + (1 - enter) * -visH * 0.18 + exit * visH * 0.16;
      s.group.position.set(baseX, y, 0);
      s.group.scale.setScalar(fit * (0.75 + 0.25 * vis));
      const local = (p - w0) / win;
      s.inner.rotation.set(0.12 * Math.sin(local * 2.0) - 0.08, -0.55 + 0.75 * local + 0.08 * Math.sin(now * 0.6), 0.05 * Math.sin(now * 0.4));
      // same offset as before, now expressed in world space (the light is no longer a child of the group)
      s.back.position.set(0.15 * s.size, 0.1 * s.size, -0.6 * s.size).multiply(s.group.scale).add(s.group.position);
      s.back.intensity = 1.2 * vis;
    });

    // ---------------- ASSEMBLY + POWER-UP (approved clip) ----------------
    const t = clamp01((p - T.clip[0]) / (T.clip[1] - T.clip[0])) * this.duration * 0.99999;
    this.action!.time = t;
    this.mixer!.update(0);
    const rise = smooth(T.assemblyStart, T.riseEnd, p);
    this.root!.position.y = lerp(-0.85, 0, rise);
    const dtL = t - this.lock, locked = dtL >= 0 && assembling;
    const impact = locked ? Math.exp(-dtL * 3.0) : 0;
    const power = assembling ? smooth(this.lock, this.powerEnd, t) : 0;
    for (const s of this.stones) {
      s.light.intensity = locked ? 0.9 + 1.2 * impact + 0.25 * power * beat : 0;
      s.spill.intensity = locked ? 0.6 + 0.9 * impact + 0.15 * power * beat : 0;
    }
    const t0 = this.stones[0].t0;
    const showcaseGain = 0.22; // large single stone: modest glow so its authored texture stays readable
    this.stoneGain = !assembling ? showcaseGain : t < t0 ? 0.35 : locked ? 1.15 + 0.8 * impact + 0.12 * power * beat : 0.45 + 0.35 * smooth(t0, this.lock, t);
    const logoOn = assembling ? smooth(this.lock + 0.5, this.powerEnd, t) : 0;
    this.logoGain = 0.42 * logoOn * (0.94 + 0.06 * beat);
    if (this.logoMat) this.logoMat.emissiveIntensity = 1.5 * logoOn;
    this.logoLight.intensity = 0.007 * logoOn;
    this.bloomPass.strength = assembling ? 0.6 + 0.25 * power + 0.3 * impact : 0.45;
    this.key.intensity = lerp(0.9, 0.45, power);
    this.rimL.intensity = lerp(3.6, 2.4, power);
    this.rimR.intensity = lerp(3.6, 2.4, power);
    this.scene.environmentIntensity = lerp(0.9, 0.6, power);

    const em = this.embers.material as THREE.PointsMaterial;
    em.opacity = 0.55 * power;
    const ep = this.embers.geometry.getAttribute("position") as THREE.BufferAttribute;
    const k = this.knuckles, sd = this.emberSeed;
    for (let i = 0; i < ep.count; i++) {
      const life = (sd[i * 4 + 2] + now * 0.2 * sd[i * 4 + 3]) % 1;
      ep.setXYZ(i, k.x + sd[i * 4] * (1 + life * 0.6) + Math.sin(now * 1.3 + i) * 0.01, k.y - 0.05 + life * 0.42, k.z * 0.4 + sd[i * 4 + 1]);
    }
    ep.needsUpdate = true;

    // camera
    if (assembling) {
      const f = this.shot(t);
      this.setShift(f.shift);
      this.camera.position.set(f.tx + f.shake, f.ty + 0.02 + f.shake * 0.6, f.dist);
      this.camera.lookAt(f.tx + f.shake, f.ty + f.shake * 0.6, 0);
    } else {
      this.setShift(this.mobile ? 0.1 : 0.13);
      this.camera.position.set(0, 0, camDist);
      this.camera.lookAt(0, 0, 0);
    }
  }

  private stash: [THREE.Object3D, "material" | "visible", unknown][] = [];
  private swapForBloom() {
    const st = this.stash;
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !o.layers.test(this.bloomLayer)) { st.push([o, "visible", o.visible]); o.visible = false; }
      else if (((o as THREE.Sprite).isSprite || (o as THREE.Points).isPoints) && !o.layers.test(this.bloomLayer)) { st.push([o, "visible", o.visible]); o.visible = false; }
    });
    for (const p of this.parts) {
      p.bloomMat.color.copy(p.base).multiplyScalar(this.stoneGain);
      st.push([p.mesh, "material", p.mesh.material]);
      p.mesh.material = p.bloomMat;
    }
    if (this.logoMesh && this.logoBloomMat) {
      this.logoBloomMat.color.setScalar(this.logoGain);
      st.push([this.logoMesh, "material", this.logoMesh.material]);
      this.logoMesh.material = this.logoBloomMat;
    }
  }
  private restoreSwap() {
    const st = this.stash;
    while (st.length) {
      const [o, k, v] = st.pop()!;
      (o as unknown as Record<string, unknown>)[k] = v;
    }
  }
  private renderBloom() {
    this.swapForBloom();
    this.scene.background = null;
    this.bloomComposer.render();
    this.scene.background = this.bg;
    this.restoreSwap();
  }

  private resize() {
    const w = Math.max(this.host.clientWidth, 1), h = Math.max(this.host.clientHeight, 1);
    this.mobile = w / h < 0.85;
    const pr = this.renderer.getPixelRatio();
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const shift = this.viewShift < 0 ? (this.mobile ? 0.1 : 0.13) : this.viewShift;
    this.viewShift = -1;
    this.setShift(shift); // content rendered lower in the frame so it sits under the fixed heading
    this.bloomComposer.setPixelRatio(pr * 0.5); // bloom at half resolution (it is blurred anyway)
    this.finalComposer.setPixelRatio(pr);
    this.bloomComposer.setSize(w, h);
    this.finalComposer.setSize(w, h);
    this.gradePass.uniforms.uAspect.value = w / h;
    if (!this.running && this.root) this.frame();
  }

  dispose() {
    this.setActive(false);
    this.ro.disconnect();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    this.renderer.dispose();
    this.host.removeChild(this.renderer.domElement);
  }
}
