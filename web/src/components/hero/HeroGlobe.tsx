"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { loading } from "@/lib/loading";

/**
 * Hero liquid globe (handoff p.07, LOCKED):
 *  - one enlarged hemisphere rising from the bottom of the hero; the rest stays cropped outside the viewport
 *  - position and apparent size are stable (no rotation, no props)
 *  - only the interior ivory / vermilion liquid flows, in a seamless infinite loop
 * Built from the approved v0.4 marble globe material (albedo / micro-normal / emission maps).
 */
const LOOP_SECONDS = 28; // one seamless cycle of the interior flow
const R = 1.32;

function flowPatch(mat: THREE.Material, uniforms: { uFlow: { value: number } }, emissive = true) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFlow = uniforms.uFlow;
    const warp = `
      vec2 flowUv(vec2 uv) {
        // local, periodic liquid motion around the approved front hemisphere (never scrolls to the inferred back);
        // every term is periodic in uFlow, so the loop is seamless
        float t = uFlow * 6.2831853;
        uv.x += 0.028 * sin(t) + 0.010 * sin(uv.y * 9.42 + t * 2.0);
        uv.y += 0.012 * sin(uv.x * 12.566 + t * 2.0) + 0.006 * sin(uv.x * 25.13 - t * 3.0);
        return uv;
      }`;
    sh.fragmentShader = `uniform float uFlow;\n${warp}\n` + sh.fragmentShader;
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <map_fragment>",
      `#ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, flowUv( vMapUv ) );
        diffuseColor *= sampledDiffuseColor;
      #endif`,
    );
    if (emissive)
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#ifdef USE_EMISSIVEMAP
          vec4 emissiveColor = texture2D( emissiveMap, flowUv( vEmissiveMapUv ) );
          totalEmissiveRadiance *= emissiveColor.rgb;
        #endif`,
      );
  };
}

/** smooth gloss: a soft fresnel rim only (no specular hot-spots) */
function glossRim() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec3 vN; varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal);
      gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vW;
      void main(){ vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - clamp(dot(N,V),0.0,1.0), 3.2);
        gl_FragColor = vec4(vec3(1.0,0.86,0.74), 0.22 * fres);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** warm atmosphere halo behind the limb of the globe */
function atmosphere() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vN; varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal);
      gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vW;
      void main(){ vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
        float rim = pow(clamp(0.62 + dot(N, V), 0.0, 1.0), 5.0);
        gl_FragColor = vec4(vec3(1.0, 0.36, 0.12) * rim * 0.9, rim);
      }`,
  });
}

/** dark warm studio for soft reflections (no white panels -> no hot-spots) */
function warmStudio() {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x030303);
  const panel = (w: number, h: number, hex: number, k: number, pos: [number, number, number]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  panel(8, 3, 0xffd9b8, 0.35, [0, 5, 2]);
  panel(3, 6, 0xff7a3a, 0.6, [-5, 0, 1]);
  panel(3, 6, 0xff8a4a, 0.5, [5, 0, 1]);
  return s;
}

export default function HeroGlobe({ reducedMotion }: { reducedMotion: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      loading.done("globe");
      return; // no WebGL: the CSS glow placeholder stays
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.domElement.setAttribute("aria-hidden", "true");
    renderer.domElement.className = "block h-full w-full";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 40);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(warmStudio(), 0.04).texture;
    pm.dispose();
    // soft, broad lighting: reads the marble without specular hot-spots
    scene.add(new THREE.AmbientLight(0xffffff, 1.35));
    const key = new THREE.DirectionalLight(0xffeedd, 0.9); key.position.set(-2, 5, 4); scene.add(key);
    const amber = new THREE.DirectionalLight(0xff6f26, 0.8); amber.position.set(4, 1, 2); scene.add(amber);

    const rig = new THREE.Group();
    scene.add(rig);
    const uniforms = { uFlow: { value: 0 } };
    const loader = new THREE.TextureLoader();
    const load = (name: string, color: boolean) =>
      loader.loadAsync(`/textures/globe/${name}`).then((t) => {
        if (color) t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.ClampToEdgeWrapping;
        t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        return t;
      });

    let disposed = false;
    Promise.all([load("marble_albedo.webp", true), load("micro_normal.webp", false), load("emission.webp", true)]).then(
      async ([albedo, normal, emission]) => {
        if (disposed) return;
        // upload + compile off the critical path so the first frame doesn't block scrolling
        loading.set("globe", 0.6);
        [albedo, normal, emission].forEach((t) => renderer.initTexture(t));
        const onyx = new THREE.MeshPhysicalMaterial({
          map: albedo, normalMap: normal, normalScale: new THREE.Vector2(0.1, 0.1),
          metalness: 0.0, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.45, ior: 1.46, envMapIntensity: 0.35,
          specularIntensity: 0.25,
          emissive: new THREE.Color("#ff550f"), emissiveMap: emission, emissiveIntensity: 0.65,
        });
        flowPatch(onyx, uniforms);
        const ember = new THREE.MeshBasicMaterial({
          map: emission, color: new THREE.Color("#ff621c"), opacity: 0.18, transparent: true,
          blending: THREE.AdditiveBlending, depthWrite: false,
        });
        flowPatch(ember, uniforms, false);
        rig.add(new THREE.Mesh(new THREE.SphereGeometry(R, 160, 120), onyx));
        rig.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.004, 160, 120), ember));
        rig.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.012, 160, 120), glossRim()));
        const halo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.12, 96, 64), atmosphere());
        rig.add(halo);
        // the approved (reference-matched) hemisphere is +Z: face it straight at the camera
        rig.rotation.set(0.06, 0, 0);
        await renderer.compileAsync(scene, camera);
        renderer.render(scene, camera); // first frame drawn while the loader is still up
        loading.done("globe");
        if (!disposed) setReady(true);
      },
    );

    // framing: enlarged hemisphere wider than the viewport, top edge at ~60% of the hero height, rest cropped below
    const resize = () => {
      const w = Math.max(el.clientWidth, 1), h = Math.max(el.clientHeight, 1), aspect = w / h;
      camera.aspect = aspect;
      const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const k = aspect >= 1 ? 1.22 : 1.95; // sphere diameter as a fraction of viewport width (wider than the screen)
      const visW = (2 * R) / k, visH = visW / aspect;
      camera.position.set(0, 0, visH / (2 * tanH) + R);
      const topFrac = aspect >= 1 ? 0.69 : 0.66;
      rig.position.y = visH / 2 - topFrac * visH - R;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(el);
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!visible || document.hidden) return;
      if (!reducedMotion) uniforms.uFlow.value = (((now - start) / 1000) % LOOP_SECONDS) / LOOP_SECONDS;
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => mat.dispose());
        }
      });
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, [reducedMotion]);

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {/* placeholder glow while the globe loads / if WebGL is unavailable */}
      <div
        className={`absolute inset-x-0 bottom-0 h-[55%] transition-opacity duration-1000 ${ready ? "opacity-0" : "opacity-100"}`}
        style={{ background: "radial-gradient(60% 90% at 50% 100%, rgba(233,74,35,0.28), rgba(10,13,17,0) 70%)" }}
      />
      <div ref={host} className={`absolute inset-0 transition-opacity duration-[1400ms] ${ready ? "opacity-100" : "opacity-0"}`} />
    </div>
  );
}
