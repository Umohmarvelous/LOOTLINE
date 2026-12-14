# Terrain & village — Phase 1: asset list and proposed map (for approval)

Nothing below is built into the game yet. This is the proposal the terrain prompt asks for before merging.

## Proposed map (top-down, north up, 600 m × 600 m)

![Proposed map](img/map_layout_v1.png)

- **Centre:** flat village around the **Acacia Tree**, with a ring road (58 m radius, 4 m wide) and 7 streets out from the tree.
- **North:** the **Royal district** on raised ground (+3.5 m), with the rolling hills from `terrain.glb` on its rim. Three royal houses (R1–R3).
- **East:** **Elder/Priest district** (E1–E4, the Priest house P1) next to the **shrine**.
- **South:** **Common houses + market** (C7–C13 and the market stalls). More common houses (C1–C6, C14) ring the centre.
- **West:** the **river** in a low muddy channel, with the **Deep Well** and two **baobabs** on its bank.
- **Edges:** hills and mountains rise all round (background only, not walkable).
- **Ajire's hut** (A0, the opening film) on the south-east edge of the village. He starts outside its door.
- **Obelisks** (Eleni spawns, purple) sit on walkable ground near the edges, never inside the village.
- **Yellow dashes = the Line:** Ajire's hut → Acacia Tree → every house → the Deep Well. Flat and walkable all the way.
- Every building stands on its own flattened pad. Streets are at least 4 m wide.

## How the terrains are merged

| Piece | File | What it gives the map |
|---|---|---|
| Base | `3D Desert Terrain free low-poly 3d model.glb` | Real ground shape (dry riverbeds, ridges). Cropped to 1,500 m, scaled to 600 m, relief softened. |
| Royal district | `terrain.glb` | Its rolling hills shape the raised Royal ground. |
| Shaping (code) | — | Flat village, carved river, mountain rim, flat pads under every building. |

- Result: **one ground mesh of 28,800 triangles** (121 × 121 points, 5 m apart), one material and one height collider. Seams can't exist because it's one mesh.
- The desert file's colour texture is **Google satellite imagery**, which is not licensed for games, and it's a grey canyon anyway. **We use only its shape** and paint the ground with our own textures: red-brown earth, dark dirt streets, golden dry grass, cracked mud by the river. These come from the dry_ground, mud_cracked, sand and rocks_ground scans, shrunk to 1K.

## Asset list (measured with gltf-transform)

| File | Triangles | Size as modelled | Use | Plan |
|---|---|---|---|---|
| 3D Desert Terrain | 299,520 | 4.9 × 2.4 km | **map base** | shape only, → part of the 28.8k ground |
| terrain.glb | 498,002 | 10 × 5 m | **Royal hills** | shape only |
| Free_Terrain_002 | 2,000,000 | 10 × 10 m, 8K texture, 147 MB | texture source at most | not shipped as a mesh |
| dry_ground_01 / mud_cracked_dry_03 / sand_01 / forrest_sand_01 / rocks_ground_01 | 107,390 each | 1.5–4 m samples | **ground textures** | textures only, 1K |
| hut1 / hut2 / hut3 / hut4 | 36,696 / 13,122 / 19,712 / 21,065 | ~1 m (scale ×7–9) | common, elder, opening huts | interior faces removed, outside untouched |
| stylized_desert_house | 1,510 (+4K textures) | 6.7 m | royal houses | textures to 1K |
| village elements 1–13 | 324–16,020; **#8 = 747,282** | cm units | fences, stalls, props | #8: flat over-cut cubes merged (no visual change) |
| Medieval Clay Pots / Village Sign / Stone_10 | 650–2,076 | cm units | props | as is |
| TreeF4 M1–M3 | 185k / 444k / 762k | 22–45 m | optional hero acacia | replaced by Meshy trees (3–5k each) |
| plants kit | 13,011 (70 pieces) | 25 m sheet | shrubs, undergrowth | instanced |
| Grass packs (2, duplicates) | 58,108 | 3.9 m | grass clumps | one clump type, ≤2,000 instances |
| grass_medium_02 | 7,842 (4K tex) | 1.3 m | grass | textures to 1K |
| River rock set (50) | 201,463 | 1.5 m | river stones | decimate per rock |
| rock_boulder_cracked / namaqualand boulder / cliff / stones | 70k–194k | 1–20 m | border rocks | decimate + normal map |
| stylized_rocks_formation | 2,592 | — | border rocks (CC BY, Gebus) | as is |
| coast_rocks_03 | 813,464 | 21 × 28 m | not used | — |
| tree_stump_01 | 41,046 | 1.5 m | prop | decimate |
| pine_sapling_small | 398,144 | — | **excluded** (not African) | — |
| untitled.glb | 7,708,638 | — | **excluded** (unknown) | — |

**Missing (Meshy):** acacia, baobab and savanna trees, the Deep Well, the shrine.

## Budgets
- Ground ≤30k triangles ✔ (28,800).
- On screen: ≤150k (Low) and ≤300k (High) triangles, under 100 draw calls.
- Textures 1K max (KTX2). Under 40 MB before the first frame.

## Next (after your OK)
1. Build the ground mesh in the game, painted with the ground textures, and render it from the ground and from above.
2. Place the huts, houses, trees, rocks and grass on it, then render the village (style A / B / mix) for the design doc.

---

# Terrain Phase 2: built 14 Dec 2026

**The look in these renders is a placeholder.** On 14 Dec the owner withdrew the hand-painted style in favour of realistic, rich
tonal shading mixed with stylised PBR (The After Market, Borderlands, Fortnite). Shading and colour wait for the owner's style
pick. What is up for review here is the geometry and the placement. Pictures: `docs/img/terrain2/`.

| Piece | Result |
|---|---|
| Ground mesh | A 1201² surface (0.5 m, 2,880,000 triangles) from the approved height function, simplified with meshoptimizer to **28,999 triangles** (14,760 vertices). Simplifier error 0.28 m. The mesh stays within 1.13 m of the surface inside the village and 4.0 m in the crags. |
| Normal-map bake | A 1K world-space normal + AO map from the high-res surface puts the lost detail back. Before/after: `terrain_before.jpg` (2.89M tris) vs `terrain_after.jpg` (29k + map): near-identical. |
| Collider | One 601² height grid (1 m), rasterised from the ground mesh itself, so feet match the picture. 0.72 MB. |
| Ground textures | Five layers from the Poly Haven scans (earth, savanna, mud, rock, street), 1K KTX2, stacked into two texture arrays. A 1K splat map mixes them (village earth, savanna outside, mud at the river, rock on steep ground, streets). |
| Mountains | A ring mesh of 5,991 triangles, stitched exactly to the ground's border, out to 2.1 km. Triplanar so cliffs don't streak. |
| River | A ribbon of 4,200 triangles at the water level. Muddy water shader with its depth from the collider, flowing south. |
| Houses | Interior stripping with a GPU visibility test (3,384 outside views per hut, eye height close to the walls up to overhead). It removes only **1–6%** (hut1 36,696 → 34,432; hut2 13,122 → 12,983; hut3 19,712 → 19,118; hut4 21,065 → 20,425) because the interiors show through the doors and anything seen from outside stays. The saving comes from a distance LOD beyond 70 m at 26–28% (hut1 9,639; hut2 3,635; hut3 5,352; hut4 8,223). **Owner's option:** a dark card in each doorway would hide the interior and let stripping remove about 45%. |
| Royal house | stylized_desert_house: built-in sand plane removed, 15 meshes merged into one, metal 1 → 0, 4K → 1K KTX2: 1,508 triangles, 1.2 MB. |
| Village | All 23 houses at their layout.json spots, on their pads, with doors facing the Acacia Tree. Acacia (centre), Deep Well, shrine, 7 baobabs, 70 acacias along the streets and on the savanna. Grass: ≤2,000 clumps in one draw call, following the camera, none on streets or house aprons. |
| Meshy | Acacia, baobab, well, shrine: see `docs/meshy/LEDGER.md` (96 credits). Zero-length normals in Meshy's meshes (3–19 per model) made NaN pixels that blacked out frames through bloom. They are repaired on import, and a guard pass stops any asset from doing it again. |

**Known issues (not fixed yet)**
- ~~Triangles per frame: 1.0–1.2M~~: fixed in the look pass below (74k–158k).
- From above, the seven straight radial streets read as a wheel.
- At ground level the village feels empty: houses stand ~40 m apart. Compound props (pots, fences, granaries) and border rocks
  would fill it. They wait for the owner's yes and the style pick.
- ~~Download: the ten ground layer files are ~1.2 MB each (12.4 MB)~~: 8.6 MB after the look pass (colour layers ETC1S).

Tools: `tools/bake_terrain.mjs` (`--meshes` skips the 4-minute map bakes), `tools/ground_textures.mjs`, `tools/slim_huts.mjs`,
`tools/import_house.mjs`, `tools/import_meshy.mjs`, `tools/bake_density.mjs`. Renders: `node tools/shoot.mjs "shot=overview" out.png`.

---

# Terrain Phase 2 in the chosen look: built 14 Dec 2026

The owner picked **version 1, "Blood sunset"** of the locked look (BRIEF §10: E2 + crushed blacks + the IFE dark sunset) from three
in-game versions. Target frames: `docs/plan/img/style/F1–F4.jpg`. The look lives in `src/world/sky.ts` (`LOOK`) and the whole
world is built by `src/world/world.ts` (`createWorld`), shared by the look-dev views and the game.

| Piece | Result |
|---|---|
| Sky | Sun disc (hot core, red limb) 7.5° up at bearing 318°, wide and tight glow, broken dark cloud with lit rims, red gaps toward the sun, near-black maroon zenith. The sky (without the disc) is also the image-based light. |
| Tone and grade | A hue-preserving tone curve replaces ACES: ACES's toe, then the grade's contrast, clipped every dark channel and turned dark red-browns pure red. The grade works on luminance (soft crush + S-curve), so near-black shadows keep their red-brown. Bloom, SMAA, grain, vignette. |
| Haze | A depth pass: thin near the village, thick on the far ridges, red-orange toward the sun, dark grey-red away from it. |
| Backdrop | Outside the map: tall flat mesas and rock spires either side of the sunset bearing; the far ridges under the sun are lowered to a fifth so the disc clears the map's own rim (about 4–5° up from the village). The playable map is unchanged. |
| Ground and walls | The red-earth grade the owner approved is baked into the five ground layers (`tools/ground_textures.mjs`, tint in linear light) and the hut palette (`src/world/paint.ts`). Colour layers are now ETC1S (0.33–0.43 MB each); download 12.3 → 8.6 MB. |
| Firelight | Every doorway has a hearth-glow card (one instanced draw) found by raycasting each hut model; hut3's on its raised platform; the royal house's door is a closed panel, so its door is set by hand. Six point lights move to the doorways nearest the camera (no shadows; to be tiered in Phase 4: High 6, Low 0). |
| Royal houses | Their door is on the model's +X side, so with the old door angle (0°) they stood 90° off. Now 90°: doors face the Acacia. They are small (3.7 m wide): a bigger option is on the plan page for the owner. |
| Embers and dust | 1,600 motes in a box that wraps around the camera, one draw call: embers with a hot core and faint halo, dust lit toward the sun. |
| LODs | `tools/lods.mjs` adds levels that reuse each model's vertices (only new indices): acacia 4,584 / 1,100 / 362; baobab 5,147 / 1,234 / 404; hut1 lod2 1,547; hut2 1,488; hut3 1,231; hut4 keeps lod1 (8,223) as its far level (many small parts: the simplifier can only drop whole parts). Bands: houses 35 / 95 m, trees 40 / 120 m. |
| Culling | Off-screen houses and trees are skipped per instance (`src/world/lodset.ts`). |
| Shadows | Cached (`src/world/shadows.ts`): the map is redrawn only when its centre (60 m ahead of the camera) snaps to a new 32 m cell, from mid-detail stand-ins on their own layer. Normal frames draw no shadow pass. Buildings and trees only. |
| Shrine | The pale thatch fringe from the concept's backdrop is keyed out (low-saturation cool greys too); a thin dark rim remains. |
| Numbers | **74k–158k triangles a frame** in the plan-page views (was 1.05–1.2M), 32–44 draw calls. |

X video (look pass): `docs/evidence/look/look_v1_flyin_1080p.mp4` (10 s) and `look_v1_doorway_1080p.mp4` (8 s); 720p copies in git.
Renders: `node tools/shoot.mjs "shot=look_door" out.png` (shots in `src/dev/lookdev.ts`; `cam=x,y,z,tx,ty,tz,fov` for any view;
`royal=2` previews the bigger royal houses).

---

# Realism pass: built 14 Dec 2026 (owner's notes after Terrain Phase 2)

Owner: the ground looked painted, the mountains smooth, the orange too strong, the huts too plain; use their own assets
(untitled.glb's grass and ground, the light trees, pines, rocks, stumps, village elements); base it on real places.

| Piece | Result |
|---|---|
| Looks | `src/world/sky.ts` LOOKS: A golden hour (default), B restrained sunset, C version 1 (to compare). L cycles in play. Tints are applied at run time, not baked. |
| Ground layers | Mostly the scans' own colour now (`tools/ground_textures.mjs`, keep 0.35–0.8); laterite earth, dry grassland, grey mud. Rock layer = the owner's namaqualand_cliff_02 colour, made seamless, normals from the image. |
| Rock shading | Rock layer projected three ways with normal mapping on steep ground and on the mountain ring (`src/world/terrain.ts`). |
| Village ground | untitled.glb's soil relief (`tools/untitled_relief.mjs`) tiled at 130 m and 46 m, plus 6 knolls (≤3.2 m) in open ground; pads blend over 14 m. Mean slope 3.5% (the royal plateau scarp is the steepest part, as approved). |
| Mountains | Ring 16,639 → 39,880 triangles (22 rings × 960), rock detail at 70 m and 23 m; mesas → granite domes (bornhardts) with exfoliation sheets; spires → block tors. |
| Grass | untitled.glb's grass clumps and daisies rendered to a card atlas (`tools/bake_grass_cards.mjs`, 93 KB); light through the blades; village density raised (`tools/bake_density.mjs`). |
| Plants | `tools/import_plants.mjs`: plants kit trees ×3, bushes ×3, pine saplings ×2 (twig needles thinned 1 in 45) → one geometry file + one atlas = one material. 95 trees, 150 bushes, 14 pines (`src/world/dressing.ts`). Meshy acacias 70 → 23. |
| Rocks and props | `tools/import_rocks.mjs`: boulder, cracked boulder, cliff, two stones, stump, dead tree (TreeF4), pot, cauldron, cart, barrel, crate, pitchfork, shovel; 3 LODs each, KTX2. Tors on knolls, 22 cliff faces on the hills, boulders, 200 stones, 16 stumps, 6 dead trees. |
| Compounds | Curved laterite wall per house opening toward the Acacia, 1–2 granaries (hut1 far level, a 60-triangle stand-in beyond 30 m), pots, a hearth pot, tools; market carts, barrels, crates (`src/world/village.ts`). |
| Doorway glows | Removed (`createWorld` fire off by default). |
| Budget | 155k–290k triangles, 51–76 draw calls in the review views; 238k / 72 at Ajire's spawn. Build 34 MB. |
