/**
 * W3GENT — reference-guided marble globe, v0.4
 * -------------------------------------------
 * ONLY a Three.js 3D sphere (and minimal studio lighting).
 * Front material is reconstructed from the approved sphere image;
 * the hidden hemisphere is a matching, but interpretive, continuation.
 * All highlights on top are rendered by a real 3D camera + material.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const stage = document.getElementById('viewer');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#070708');
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 40);
camera.position.set(0, 0, 5.1);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
renderer.setSize(stage.clientWidth, stage.clientHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.30;
stage.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.enableZoom = false;
controls.enablePan = false;
controls.minDistance = 3.5;
controls.maxDistance = 8;
controls.rotateSpeed = 0.48;
controls.enableKeys = false;

// Studio reflections: physically based lightbox environment made at runtime.
// No external HDRI or video files are required.
const pmremGenerator = new THREE.PMREMGenerator(renderer);
const studioEnv = new RoomEnvironment();
const pmrem = pmremGenerator.fromScene(studioEnv, 0.05);
scene.environment = pmrem.texture;
studioEnv.dispose();
pmremGenerator.dispose();

scene.add(new THREE.AmbientLight(0xffffff, 1.15));
const whiteKey = new THREE.DirectionalLight(0xfff7ed, 2.1);
whiteKey.position.set(-3, 5, 5);
scene.add(whiteKey);
const amberFill = new THREE.DirectionalLight(0xff6f26, 1.0);
amberFill.position.set(4, -1, 3);
scene.add(amberFill);
const rimLight = new THREE.DirectionalLight(0xffffff, 0.6);
rimLight.position.set(1, 1, -4);
scene.add(rimLight);

const sphereRig = new THREE.Group();
scene.add(sphereRig);
const materialLoader = new THREE.TextureLoader();
const assetUrl = (name) => `${import.meta.env.BASE_URL}textures/${name}`;

const loadTexture = (name, isColor = false) => new Promise((resolve, reject) => {
  materialLoader.load(assetUrl(name), (t) => {
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    resolve(t);
  }, undefined, reject);
});

const g = new THREE.SphereGeometry(1.32, 144, 112);
const outerG = new THREE.SphereGeometry(1.342, 144, 112);
let emberLayer;

function addGlowUnderObject() {
  // Non-interactive faint contact light, not part of a website or UI.
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(128, 32, 2, 128, 32, 124);
  grad.addColorStop(0, 'rgba(255,99,34,0.34)');
  grad.addColorStop(0.26, 'rgba(255,83,17,0.17)');
  grad.addColorStop(1, 'rgba(255,83,17,0)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 256, 64);
  const t = new THREE.CanvasTexture(c);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.48 }));
  glow.position.set(0, -1.42, -0.2);
  glow.scale.set(3.0, 0.48, 1);
  scene.add(glow);
}
addGlowUnderObject();

function makeGlassShell() {
  const shader = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    vertexShader: `
      varying vec3 vN;
      varying vec3 vWorldPos;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPos = world.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec3 vN;
      varying vec3 vWorldPos;
      uniform float uSoftness;
      void main() {
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 4.0);
        // Soft studio strips that slide naturally when the object/camera moves.
        vec3 H1 = normalize(normalize(vec3(-0.8, 1.15, 1.4)) + V);
        vec3 H2 = normalize(normalize(vec3( 1.8, 0.45, 1.2)) + V);
        float box1 = pow(max(dot(N, H1), 0.0), 75.0);
        float box2 = pow(max(dot(N, H2), 0.0), 135.0);
        float a = 0.16 * fresnel + 0.095 * box1 + 0.050 * box2;
        vec3 c = vec3(1.0, 0.925, 0.835) * (0.66 + 0.34 * box1);
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    uniforms: { uSoftness: { value: 1.0 } }
  });
  return new THREE.Mesh(outerG, shader);
}

async function loadSphere() {
  const [albedo, normals, emission] = await Promise.all([
    loadTexture('marble_albedo.webp', true),
    loadTexture('micro_normal.webp', false),
    loadTexture('emission.webp', true),
  ]);

  const onyx = new THREE.MeshPhysicalMaterial({
    map: albedo,
    normalMap: normals,
    normalScale: new THREE.Vector2(0.10, 0.10),
    metalness: 0.035,
    roughness: 0.17,
    clearcoat: 0.85,
    clearcoatRoughness: 0.075,
    ior: 1.46,
    envMapIntensity: 0.48,
    emissive: new THREE.Color('#ff550f'),
    emissiveMap: emission,
    emissiveIntensity: 0.50,
  });
  const core = new THREE.Mesh(g, onyx);
  core.name = 'W3GENT_OnyxMarble_ReferenceMatchedCore';
  sphereRig.add(core);

  // Secondary emissive layer: subtle glowing crack depth between mineral + glaze.
  const emberMaterial = new THREE.MeshBasicMaterial({
    map: emission,
    color: new THREE.Color('#ff621c'),
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  emberLayer = new THREE.Mesh(new THREE.SphereGeometry(1.325, 144, 112), emberMaterial);
  emberLayer.name = 'SubsurfaceAmberCracks';
  sphereRig.add(emberLayer);

  const shell = makeGlassShell();
  shell.name = 'StudioGlassClearcoatShell';
  sphereRig.add(shell);
  // Expose the object for eventual integration into the W3GENT app.
  window.W3GENT_MARBLE_GLOBE = sphereRig;
  stage.dataset.ready = 'true';
}

loadSphere().catch((err) => {
  console.error('Could not load W3GENT globe material maps:', err);
  stage.dataset.error = 'texture-load';
});

let last = performance.now();
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ROTATION_SECONDS = 84;  // deliberately heavy and majestic; no rapid wobble.
let paused = false;
renderer.domElement.addEventListener('pointerdown', () => { paused = true; });
window.addEventListener('pointerup', () => { paused = false; });

const observer = new IntersectionObserver(([e]) => { window.__w3gentOffscreen = !e.isIntersecting; });
observer.observe(stage);
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const canAnimate = !REDUCED_MOTION && !paused && !document.hidden && !window.__w3gentOffscreen;
  if (canAnimate) sphereRig.rotation.y += (Math.PI * 2 * dt) / ROTATION_SECONDS;
  // Slight internal layer movement; mineral streaks stay largely locked to the sphere.
  if (emberLayer) emberLayer.rotation.z = Math.sin(now * 0.00013) * 0.006;
  controls.update();
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

function resize() {
  const width = Math.max(stage.clientWidth, 1);
  const height = Math.max(stage.clientHeight, 1);
  camera.aspect = width / height;
  // Keep the sphere visible on narrow/tall screens. Still object-only.
  const base = 5.1;
  const sphereRadius = 1.342;
  const halfFovTan = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
  const aspect = width / height;
  // Fit both sphere width and height, including a comfortable margin.
  camera.position.z = Math.max(base, sphereRadius * 1.18 / (halfFovTan * Math.min(aspect, 1)));
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
window.addEventListener('resize', resize);
resize();

// For visual testing: typing W3GENT_MARBLE_GLOBE in DevTools returns the live 3D Group.
