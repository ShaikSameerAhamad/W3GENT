# W3GENT Marble Globe — REAL Three.js object (v0.4)

**This is the sphere only, not a landing page, image slideshow or video.** The actual geometry and shading are rendered by Three.js every frame. Drag with the mouse or touch to inspect other angles. Passive rotation is 84 seconds per revolution.

## Run

1. Install Node.js if needed.
2. Extract this ZIP and open the **W3GENT_Marble_Globe_3D_v04** directory.
3. Open a terminal in that directory.
4. `npm install`
5. `npm run dev`
6. Open the local URL printed by Vite.

## What's included

- `src/main.js` — editable actual 3D object and scene; geometry, clearcoat material, transparent reflection shell, studio lighting, slow animation, and mouse-orbit controls.
- `W3GENT_Marble_Globe_3D.glb` — portable 3D sphere with the marble texture, normal texture, and orange-emission texture embedded. Open it in any standard GLB viewer or import it into Three.js. Rotation/lighting in the demo are separate from the GLB model.
- `public/textures/marble_albedo.webp` — reference-guided 360-degree equirectangular texture.
- `public/textures/micro_normal.webp` — tiny surface relief derived from the marble veining.
- `public/textures/emission.webp` — warm subsurface glow in orange cracks.
- `reference/reference.png` — the approved orange/white/black sample supplied earlier in this conversation. **Not displayed as a website background.**
- `generate_textures.py` — optional reproducible UV baking from the source image (requires Python, Pillow, NumPy, SciPy). It isn't needed to run the project.

## Accuracy limitation

A single 2D illustration provides a view of **one hemisphere**. The visible front was reconstructed directly from the approved reference's large sphere, rather than merely approximated with generic colored bands. The hidden back is **a matched, artistically inferred continuation** from the smaller views in the same supplied artwork; it cannot be 100% physically recovered from a picture. This is a genuinely rotatable textured 3D sphere with realtime reflections, but the picture does not provide a truly volumetric, refractive liquid model.

## Performance

Pre-baked material maps occupy well under 0.5 MB combined; loaded textures, geometry, and Three.js require GPU memory. No video, particle system, heavy HDR image, or 3D model downloads. Device pixel ratio capped at 1.65, reduced-motion preference respected, pauses animation offscreen, and low-cost lighting.

## Integrating into the landing page later

Keep the Three.js scene/object and import into your app, or wrap the `sphereRig` group inside React Three Fiber. The object is exposed at `window.W3GENT_MARBLE_GLOBE` for experimenting in this prototype; no site sections or text are included here.

## Local validation notes

The geometry, the UV projections at multiple rotations, the WebP maps, the JavaScript source syntax, and the GLB container were checked in this environment. The complete Three.js/Vite rendering could **not** be launched here because the environment could not download npm packages. Please check the interactive render on your machine before treating the material as final.
