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
