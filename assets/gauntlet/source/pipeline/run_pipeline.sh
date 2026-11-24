#!/usr/bin/env bash
# W3GENT gauntlet build pipeline (fully code-driven, no manual Blender work).
# Usage: bash run_pipeline.sh <workroot> [--skip-bake]
#   <workroot>/models/orig.glb              original gauntlet (copy of source/original/gauntlet_original_UNTOUCHED.glb)
#   <workroot>/models/stones_v02/*.glb      the four provided v0.2 stone GLBs (used verbatim)
#   <workroot>/tools/bpyenv                 python venv with bpy==4.2.0 (headless Blender) for bakes + .blend export
#   node_modules with @gltf-transform/{core,extensions,functions}@4.1.1 and meshoptimizer@0.22.0 next to the .mjs scripts
set -euo pipefail
R="$1"; SRC="$(cd "$(dirname "$0")" && pwd)"; BPY="$R/tools/bpyenv/Scripts/python"
STONES="$R/models/stones_v02"; OUT="$R/build/out"
mkdir -p "$R/work/bake" "$R/build/tex" "$OUT"
if [[ "${2:-}" != "--skip-bake" ]]; then
  python -I "$SRC/extract_textures.py" "$R/models/orig.glb" "$R/work"                       # albedo/ORM + UV coverage
  # bpy 4.2 may segfault while shutting down AFTER finishing; success is judged by the outputs
  "$BPY" "$SRC/bake_maps_bpy.py" "$R/models/orig.glb" "$R/work/bake" 2048 64 || test -f "$R/work/bake/ao.npy"   # position/normal/curvature/AO
fi
python -I "$SRC/tex_build.py" "$R/work" "$SRC" "$R/build/tex"                                # PBR remaster + energy mask
python -I "$SRC/normal_from_height.py" "$R/work" "$R/build/tex"                              # analytic tangent-space normals
python -I "$SRC/rig.py" "$SRC" "$R/models/orig.glb" "$R/build/rig.npz"                       # skeleton + skin weights
python -I "$SRC/fit_fist.py" "$SRC" "$R/models/orig.glb" "$R/build/rig.npz"                  # collision-aware fist angles -> config.json
python -I "$SRC/rig.py" "$SRC" "$R/models/orig.glb" "$R/build/rig.npz"                       # animation with fitted angles
python -I "$SRC/stone_anim.py" "$SRC" "$STONES"                                              # socket fit + flight keys
python -I "$SRC/build_glb.py" "$SRC" "$R/models/orig.glb" "$R/build/tex" "$STONES" "$OUT/W3GENT_Gauntlet_Static.glb"
python -I "$SRC/build_glb.py" "$SRC" "$R/models/orig.glb" "$R/build/tex" "$STONES" "$OUT/W3GENT_Gauntlet_PowerUp.glb" --rig "$R/build/rig.npz" --stones-on
node "$SRC/optimize.mjs" "$OUT/W3GENT_Gauntlet_PowerUp.glb" "$OUT/W3GENT_Gauntlet_PowerUp.web.glb"
node "$SRC/restore_stone_indices.mjs" "$OUT/W3GENT_Gauntlet_PowerUp.web.glb" "$STONES" "$SRC/config.json"
F="W3GENT_Discover_blue_Stone.glb W3GENT_Connect_green_Stone.glb W3GENT_Create_violet_Stone.glb W3GENT_Act_amber_Stone.glb"
node "$SRC/verify_stones.mjs" "$OUT/W3GENT_Gauntlet_PowerUp.glb" "$STONES" $F
node "$SRC/verify_stones.mjs" "$OUT/W3GENT_Gauntlet_PowerUp.web.glb" "$STONES" $F
"$BPY" "$SRC/export_blend_bpy.py" "$OUT/W3GENT_Gauntlet_PowerUp.glb" "$OUT/W3GENT_Gauntlet_PowerUp.blend" || test -f "$OUT/W3GENT_Gauntlet_PowerUp.blend"
