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
- **Triangles per frame: 1.0–1.2M** (main + shadow pass) against the 150k (Low) / 300k (High) budget. Most of it is 71 acacias at full
  4,584 triangles each, drawn twice. Fix: tree LODs and shadows from near trees only.
- From above, the seven straight radial streets read as a wheel.
- At ground level the village feels empty: houses stand ~40 m apart. Compound props (pots, fences, granaries) and border rocks
  would fill it. They wait for the owner's yes and the style pick.
- Download: the ten ground layer files are ~1.2 MB each (12.4 MB). Re-encode them when the look is chosen.

Tools: `tools/bake_terrain.mjs` (`--meshes` skips the 4-minute map bakes), `tools/ground_textures.mjs`, `tools/slim_huts.mjs`,
`tools/import_house.mjs`, `tools/import_meshy.mjs`, `tools/bake_density.mjs`. Renders: `node tools/shoot.mjs "look=golden&shot=overview" out.png`.
