# W3GENT Gauntlet: refined asset, power-up animation and Three.js preview

All work was done in code (Python/numpy, headless Blender `bpy` 4.2 for bakes and the .blend export, glTF-Transform, three.js r170). Nothing was sculpted or edited by hand.

## Deliverables (`deliverables/`)
| File | What it is |
|---|---|
| `W3GENT_Gauntlet_PowerUp.glb` | Master file, lossless (27.5 MB). Skinned gauntlet with 17 bones, the exact W3 logo decal, the four v0.2 stones, and the 10 s `PowerUp` clip. |
| `W3GENT_Gauntlet_PowerUp.web.glb` | Three.js delivery file (17.4 MB). Gauntlet uses meshopt compression and quantization. Stones are stored losslessly. Load it with `GLTFLoader().setMeshoptDecoder(MeshoptDecoder)`. |
| `W3GENT_Gauntlet_Static.glb` | The remastered gauntlet only: open hand, no rig, no stones. |
| `W3GENT_Gauntlet_PowerUp.blend` | Editable Blender file: armature, actions, materials, all 30 textures packed. |

The original is untouched in `source/original/gauntlet_original_UNTOUCHED.glb`. It was verified byte-identical to the downloaded sample.

## What changed
- **Orientation:** the source mesh faced palm-forward. The whole asset was rotated 180° about Y. It is now a RIGHT hand, back of the hand toward +Z (the default three.js view), thumb on the viewer's left. Geometry, armor and the four sockets are otherwise unchanged (same 237,805 vertices and same UVs).
- **Logo:** the distorted baked logo was erased from the texture. The exact `logo.svg` polygons are rendered on a conformal decal. The decal is a copy of the plate's own triangles, offset 0.4 mm, with a 2048 px texture and a bevel normal map. It stays crisp at any zoom.
- **Materials:** the source was about 5 % black albedo on metallic = 1, so it looked like plastic. It now uses gunmetal steel, gold socket rings and bronze trims. Edge wear and cavity grime come from a Blender-baked curvature map and AO. A seamless 3D-noise micro surface and an analytic tangent-space normal map are also added. The normal map is stored lossless, because lossy WebP showed blocks in reflections.
- **Rig:** 17 bones. Weights come from finger capsule chains with smooth joint blends. The socket rings are rigid on the hand. The fist angles were **fitted automatically** against a palm collision test (≤0.3 % contact).
- **Stones:** the provided v0.2 GLBs are embedded **verbatim**: geometry, PNG textures and materials, checked byte-for-byte by `verify_stones.mjs` in both GLBs. They are placed only through parent nodes (centering, uniform scale, animation). The four powered stones keep the same armor and size.

## Animation (`PowerUp`, 10 s, scrub by time)
| Time | Phase | What happens |
|---|---|---|
| 0–1 s | Powerless | Open hand. |
| ~1–6.6 s | Approach | The stones descend slowly from above. The fingers curl steadily in step. |
| 6.6–7.6 s | Align | The stones hover in a row over the knuckles. |
| 7.6 s | Lock | All four stones seat at the moment the hand closes into a full fist, with a short squeeze. |
| 7.6–10 s | Powered | Powered hold. |

## Preview (`preview/`)
Object-only page with no UI or text. Scroll scrubs the animation in both directions and drag rotates the view.

Cinematic look:
- dark warm studio environment (custom HDR softboxes, no white room reflections) with soft key-light shadows
- each stone lights the armour in its own colour through spotlights aimed away from the stone, so the stones stay fully saturated
- selective bloom: only the stones, the logo and embers glow; the armour never hazes
- the W3 logo lights up white once powered: self-lit letters with a soft glow hugging their edges (no wide halo)
- lock impact (camera jolt, light pulse) and rising embers; filmic grade with vignette and fine grain

No lines or curves. Stone materials are never altered at runtime; their glow comes from a bloom-only emissive pass.

Serve the folder over HTTP (ES modules), for example `npx serve preview` or `python -m http.server` inside `preview/`. Everything is vendored locally, so it works offline.

## Rebuild
`source/pipeline/run_pipeline.sh <workroot>`. The script header lists the required layout. All tunables are in `config.json`:
- joints and fist angles
- logo placement
- material values
- socket positions
- timeline

## Known limitations
- The source is a single fused AI-generated mesh. The finger "bones" are a procedural rig, not artist-built hinges. At the knuckle hinges the armor plates bend slightly, and they do not separate as real mechanical joints would.
- The fist is collision-fitted, so the thick armored fingers stop slightly short of a fully tucked fist. A tighter fist would push into the palm.
- `bpy` 4.2 may segfault while exiting after it has saved. The pipeline checks the output files instead of the exit code.
