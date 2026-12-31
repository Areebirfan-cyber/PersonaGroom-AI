# Installed 3D Human Character Assets

Both active avatars are real, **fully clothed**, rigged, **MIT-licensed** human `.glb` models from the **Microsoft Rocketbox Avatar Library** (`Copyright (c) 2020 Microsoft, MIT License` — see `LICENSES.md`), converted to web-optimized glTF 2.0 (`.glb`) with Meshopt geometry compression and embedded WebP PBR textures via `codepawl/rocketbox-avatars-glb`.

- **`public/models/male.glb`** (`business-male-02.glb`, 1.9 MB)
  - Full tailored dark charcoal/navy 3-button suit, crisp white collared shirt, tie, and dress shoes.
  - 80-bone `Bip01` skeleton (body, head, eyes, jaw, brows, lips, all 5 fingers per hand).
  - 5 embedded WebP PBR maps (`m008_body`, `m008_head`, `m008_opacity` alpha-cutout hair).
  - Auto-scaled to `1.78m`, grounded flat at `y = 0`, facing `+Z`.
- **`public/models/female.glb`** (`business-female-01.glb`, 2.4 MB)
  - Modest tailored black blazer over a buttoned white collared shirt, full-length tailored black trousers, and shoes.
  - 80-bone `Bip01` skeleton (body, head, eyes, jaw, brows, lips, all 5 fingers per hand).
  - 5 embedded WebP PBR maps (`f014_body`, `f014_head`, `f014_opacity` alpha-cutout hair).
  - Auto-scaled to `1.66m`, grounded flat at `y = 0`, facing `+Z`.

## Source & License
- Upstream Library: https://github.com/microsoft/Microsoft-Rocketbox (MIT License)
- GLB Web Conversion: https://huggingface.co/datasets/codepawl/rocketbox-avatars-glb (`objects/` Meshopt + WebP tier)
- Citation: Gonzalez-Franco et al., *The Rocketbox library and the utility of freely available rigged avatars*, Frontiers in Virtual Reality 2020 (`doi:10.3389/frvir.2020.561558`).
- Full license text ships in `public/models/LICENSES.md`.

## Clothing & Modularity Note
These Rocketbox avatars use baked photographic PBR body/clothing textures (`m008_body`, `f014_body`) rather than separate per-garment meshes (`kurta`, `shalwar`, `waistcoat`, etc.). Consequently, they always stay fully clothed with realistic textures and support live camera views, 360° orbit/auto-spin, zoom, natural breathing/walk animation, gender switching, save snapshots, and custom **Import GLB** replacement—while per-garment color/fabric swaps and Pakistani outfit silhouette switches require separate skeleton-matched modular `.glb` clothing meshes.
