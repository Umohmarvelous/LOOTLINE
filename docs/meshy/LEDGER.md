# Meshy spend log

Owner approved 14 Dec 2026, 09:08 WAT: **image route, 96 credits expected, stop and ask before 140.**
Balance before the first call: **2,185** (1,170 monthly + 1,015 permanent).

Route per model: concept image (`nano-banana-pro`, 9) → image-to-3D, smart topology `meshy-t2.5` + texture `meshy-n1` (5 + 10 = 15).
The acacia goes first and is checked beside its concept before the other three are bought.
Every row is written **before** its call; the task id and result are filled in after.

| # | Time (WAT) | Asset | Step | Model | Credits | Total | Task id | Result |
|---|---|---|---|---|---|---|---|---|
| 1 | 14 Dec 09:10 | acacia | concept image | nano-banana-pro | 9 | 9 | 01a2739a-2210-71a1-b578-7ac66eb6b007 | ✅ `art/meshy/acacia/01_concept.png`. Layered flat canopy, twisted hollow trunk. Accepted. |
| 2 | 14 Dec 09:16 | acacia | image-to-3D | meshy-t2.5 smart topology, 5,000 tris + meshy-n1 | 15 | 24 | 01a273a1-60e0-73bc-9d63-7a718f782322 | First call hit a network error; task list empty and balance 2,176 showed nothing was created or charged, so it was sent once more. ✅ 4,584 tris, 2K colour. Grey background fringe on leaf edges, leaves too yellow → fixed on import (`tools/import_meshy.mjs`): 1K KTX2, 0.84 MB. |

**Gate (09:38):** acacia packed, loaded through the game's loader, rendered beside its concept (`docs/meshy/acacia_gate.png`). Accepted. Batch opens.
Change for the batch: concept backgrounds are light blue instead of grey, so background fringes key out cleanly (the baobab's bark is grey).

| # | Time (WAT) | Asset | Step | Model | Credits | Total | Task id | Result |
|---|---|---|---|---|---|---|---|---|
| 3 | 14 Dec 09:39 | baobab | concept image | nano-banana-pro | 9 | 33 | 01a273ab-c14d-743c-83eb-c2dbd1967a41 | ✅ bottle trunk with folds, root-like crown. Accepted. |
| 4 | 14 Dec 09:39 | well | concept image | nano-banana-pro | 9 | 42 | 01a273ab-c3ba-755c-9d1a-c05ca12de082 | ✅ laterite wall, forked posts, pulley, bucket. Accepted. |
| 5 | 14 Dec 09:39 | shrine | concept image | nano-banana-pro | 9 | 51 | 01a273ab-c80d-72d0-8402-1d77a0e8ab62 | ✅ open sides, conical thatch, zigzag posts, pots and cloth. Accepted. |
| 6 | 14 Dec 09:42 | baobab | image-to-3D | meshy-t2.5, 5,000 tris + meshy-n1 | 15 | 66 | 01a273ac-dd5a-716d-bb6b-178fb14b8fac | ✅ 5,147 tris. Imported: 12 m tall, 0.97 MB. |
| 7 | 14 Dec 09:42 | well | image-to-3D | meshy-t2.5, 4,000 tris + meshy-n1 | 15 | 81 | 01a273ac-e523-75d2-9de0-1ffd471d524f | ✅ 4,054 tris. Imported: 3.6 m tall, 0.93 MB. |
| 8 | 14 Dec 09:42 | shrine | image-to-3D | meshy-t2.5, 5,000 tris + meshy-n1 | 15 | 96 | 01a273ac-e908-72c9-adb3-8f1394333973 | ✅ 4,655 tris. Imported: 4.6 m tall, 1.02 MB. |

**Reconciled 09:58:** Meshy balance 2,089 = 2,185 − 96. Log total 96. Matches. No retries were needed; spend stopped at the approved 96 (cap 140).

Files per asset in `art/meshy/<asset>/`: `01_concept.png` (Meshy text-to-image), `02_meshy_raw.glb` (Meshy image-to-3D, texture embedded),
`02_meshy_preview.png` (Meshy's own render). The game file is `public/assets/models/<asset>.glb`, made by `node tools/import_meshy.mjs <asset>`
with the settings in `art/meshy/assets.json`.

## Prompts

Shared style (from BRIEF §10): *hand-painted, high-contrast textures, dark crevices, worn lighter edges, warm savanna palette,
saturated colour only on focal points.* Every image: one object, whole object in frame, three-quarter view from slightly above,
plain light grey background, soft even light, no ground, no shadow, no text.

### acacia
Concept art of a single stylized game asset: an African umbrella thorn acacia tree. A short, thick, twisted dark brown trunk
splits low into four or five gnarled, leaning branches that fan out and hold one very wide, flat-topped umbrella canopy of small
olive-green leaves, about twice as wide as the tree is tall, made of two or three thick flat layers with gaps between them.
The trunk and branches are clearly visible under the canopy. Hand-painted texture style with high contrast: dark crevices in the
bark, lighter worn edges, warm sunlit savanna colours: dark walnut-brown bark, muted olive-green leaves with dry golden highlights.
Three-quarter side view from slightly above, the whole tree in frame and centred, isolated on a plain flat light grey background,
soft even light, no ground, no cast shadow, no text, no frame.

### baobab
Concept art of a single stylized game asset: an African baobab tree in the dry season. An enormous, swollen, bottle-shaped
trunk with smooth grey-brown bark and deep vertical folds and wrinkles, topped by a crown of short, thick, twisting bare branches
that spread out like roots, with only a few small clusters of olive-green leaves at the branch tips. Hand-painted texture style
with high contrast: dark crevices in the bark folds, lighter worn edges, warm sunlit savanna colours: ash grey-brown bark with warm
ochre tones, muted olive leaves. Three-quarter side view from slightly above, the whole tree in frame and centred, isolated on a
plain flat solid light blue background, soft even light, no ground, no cast shadow, no text, no frame.

### well
Concept art of a single stylized game asset: an old West African village deep well. A round, waist-high wall about three metres
across, built of stacked rough red-brown laterite stones with mud mortar, with a dark open shaft in the middle. Two forked,
weathered wooden posts stand on either side of the wall and hold a wooden crossbeam with a simple pulley, a hanging hemp rope and
a wooden bucket resting on the rim. Hand-painted texture style with high contrast: dark crevices between the stones, lighter worn
edges, warm sunlit colours: red-brown laterite, ochre mud, sun-bleached grey-brown wood. Three-quarter view from slightly above,
the whole well in frame and centred, isolated on a plain flat solid light blue background, soft even light, no ground, no cast
shadow, no text, no frame.

### shrine
Concept art of a single stylized game asset: a small, open-sided West African village ancestor shrine. A low, square, red-brown
mud-brick platform about three metres wide with a raised altar block, sheltered by a steep conical roof of thick dry golden thatch
held up by four dark carved wooden posts with simple geometric zigzag patterns. On the altar sit clay pots, calabash bowls and a
folded red and white cloth. Hand-painted texture style with high contrast: dark crevices, lighter worn edges, warm sunlit colours:
red-brown earth, golden straw, dark wood, saturated red only on the cloth. Three-quarter view from slightly above, the whole
shrine in frame and centred, isolated on a plain flat solid light blue background, soft even light, no ground, no cast shadow,
no text, no frame.
