# Mythic guards — design and build notes (Phase 2, 15 Dec 2026)

The owner's request (verbatim, 15 Dec 2026):

> Add this prompt to upgrade the prompt for all african guards, remeber this is an african theme so they must all be dresses as an african warrior, and do not make this heavy it must run smoothly on the web and be light for rendering:
> "provide images for this build"Act as a Senior Creative Director and Technical Artist for a AAA gaming studio specializing in Unreal Engine 5. You are an expert in "Mythic" character design (specifically inspired by Call of Duty Mobile's Mythic rarity) and African aesthetic themes.
>
> Task: I have a collection of character models: "African Guards." I need you to conceptualize and define a "Mythic Polish" for each individual guard. I want to transform them from standard guards into legendary, god-like entities within an African setting. Each guard must have a completely unique Mythic identity, ability set, and visual effect (VFX) signature.
>
> Input Data (Subject): Base Models: African Guards (warriors, sentinels, protectors). Setting: African landscape (Savannah, Jungle, Ancient Ruins, Desert). Desired Style: CoDM Mythic Characters—high-tech meets ancient magic, extreme visual flare, glowing glyphs, elemental power, and exaggerated aura.
>
> Requirements for EACH Guard (Be extremely creative and distinct for each): 1. Physique, Rigging & Bone Structure (The "Polish"): Hyper-Realism: Enhance anatomy to peak athletic performance. Define muscle density, bone structure, and posture. Rigging: Suggest advanced rigging for fluid, heavy, and god-like movement (e.g., "cloth physics for heavy ancestral robes," "flexing muscle rigs for glowing veins," "weighted steps for seismic impacts"). The "Mythic" Vibe: The skin should not just be skin; describe it as "obsidian," "gold-infused," "living wood," or "cracked magma." 2. Aura & Presence: Describe the passive visual effect surrounding the character at all times (e.g., floating embers, heat distortion, swirling shadow particles, floating runes). 3. VFX & Glyph Light Designs (The "CoDM" Factor): Inspiration Reference: Analyze CoDM Mythic effects. They use color-coded energy, pixel-based disintegration, energy trails, and reactive tattoos/armor. Specifics: Create unique VFX for weapon (or melee) trails, kill effects, and spawn effects. Explain how "Glyph Light" appears on their armor/body (e.g., glowing neon tribal patterns that pulse to a heartbeat, or golden dust that trails their fingers). Palette: Assign a strict, unique color palette (e.g., "Cyan & Gold," "Magenta & Obsidian," "Solar Orange & Ash"). 4. Mythic Ability (The "Unique" Mechanic): Create one signature "Ultimate" or "Passive" ability based on African mythology, nature, or elemental forces. Examples: "Summoning a phantom rhino," "turning the ground into quicksand," "creating a solar flare," "phasing into shadow." 5. Unreal Engine 5 Execution Note: Briefly describe how you would create these VFX in UE5 (e.g., Niagara particles, Lumen lighting, Nanite geometry) to ensure they look like a rendered cinematic.
>
> Instructions for Claude: Create a "Mythic Profile" for the first 5 guards as a demonstration. Ensure the next guards are variations on different themes (e.g., one Earth/Stone, one Lightning/Storm, one Water/Serpent, one Fire/Sun). Do not be generic. Every guard must feel like an expensive, unique character skin. Use descriptive, evocative language. Imagine you are writing the design document for a $200 in-game skin.
>
> Output Structure per Guard: Name/Title: Theme (Element/Spirit): Physique & Rigging Polish: Aura & Glyph Design: Signature VFX (The "Mythic" Look): Unique Mythic Ability: UE5 Implementation Vision:
>
> Bonus (To ensure extreme creativity): "In your final response, create a 'Mythic Guard Concept Log' where you invent a visual description for a 'Mythic Burst' explosion that happens when each guard uses their ultimate. Make it look like an Unreal Engine 5 render—describe the light rays, the particle density, and the sound design implied by the visuals."

Owner, later the same day: do not use the female warrior from the old LootLine game; and "remember you are using the
mannequin model operator for all guard body structure".

## Owner's notes, round 2 (15 Dec) — what ships now

> "only dark yellow, red, and dark blue colours, the guards look very colorful, there's too much unrealistic glyph lights
> and colours and vfx effects, fix this. i need light looking like faked flames, on the glyph i need more glyph designs,
> on each of them, glyph should have a transparent background only the readings and the words readings must look real
> from online sources" — and: "make the glyph look like a spark like how it is in doctor stranger movie sparking wire
> like the old lootline game".

- **Colours:** only dark yellow, red and dark blue (with dark neutrals). Askari and Mganga are dark blue; Nyati red;
  Ngome dark yellow (laterite and ochre); Nyota dark yellow and red. Every light is the same flame: a dark-yellow core
  with red edges.
- **Less light:** the neon element glows, rim auras and big columns are gone. Skins have no light of their own except
  a few smouldering embers (Nyati's veins, Ngome's cracks). Bursts are a thin ring, a shower of sparks and one touch
  of the element.
- **Readings, real:** each guard carries real text in a real African script, from Article 1 of the Universal
  Declaration of Human Rights in the "UDHR in XML" project (efele.net/udhr, the Unicode UDHR texts), set in the OFL
  Noto fonts and baked into `public/assets/ui/inscriptions.png` (white on transparent) by `tools/inscriptions.mjs`:
  Askari Tifinagh (Tamazight), Nyati Vai, Mganga Adlam (Pular), Ngome the Adlam title in capitals, Nyota Yoruba
  ("Gbogbo ènìyàn ni a bí ní òmìnira; iyì àti ẹ̀tọ́ kọ̀ọ̀kan sì dọ́gba…"). Lines run round the chest, down the spine,
  along the forearms and upper arms, round the shins and across the headband, are woven into the skirt hem, and ring
  the ground under each guard. Only the strokes show.
- **Spark-wire light:** the strokes burn like a sparking wire (the Doctor Strange spell look, and the old LootLine's
  sparking glyphs): current runs along them, bright segments sputter, the light flickers like a flame, and small
  sparks shed off the guard, fly out, fall and cool from dark yellow to red.

## How it is built (and why it stays light)

- **One body for all five:** the Stichless Mannequin (arvelmay, CC BY 4.0), the old game's mannequin operator and the
  rig the Eleni share (BRIEF §12: one mannequin rig with skins). It has no texture, so the African warrior's dress is
  painted in the shader from the bind pose: a wrap skirt in each guard's own cloth (leopard hide, Ṣàngó's red and white
  stripes, indigo adire, kente blocks, a royal ivory robe), a leather belt, crossed straps, a bead collar, armbands,
  wrist cuffs, ankle beads, a headband over close braids, and glowing mythic eyes. Guards use the mannequin's
  6k-triangle level near the camera and its 3k / 1.5k levels further off.
- **Gear:** the licensed files already in the game (spear, round shield, shotel, axe, mask; CC BY, see CREDITS.md),
  tinted to each palette. No new meshes are built in code (the owner's rule).
- **Skins are a shader** (`src/fx/mythic.ts`, `mythicMannequin`): the bare skin becomes the element, the dress takes
  the palette, glyph light pulses in the element's rhythm, and a fresnel rim is the aura's edge. Spawn and death
  dissolve the body with a glowing edge; the Askari's veil dithers it. (`mythicMaterial` does the same for a textured
  model by splitting its albedo into skin, cloth and beads: ready for the Meshy models of the world polish.)
- **One draw for every aura** (a shared point cloud, moved in the vertex shader), **one for every ground glyph disc**,
  one pooled particle buffer for trails, hits and kills, and a handful of pooled rings, light shafts, fissures and
  lightning ribbons for the bursts. No lights are added (one sun only, BRIEF §12).
- About 3 draw calls and 7–9k triangles per guard up close; seven guards at most (three Askari and one of each other).

## The five Mythic Profiles

### 1. Askari — Òṣùpá, the Moon-Leopard Sentinel (pawn)

- **Theme:** Moon and shadow; the leopard spirit of the Ekpe societies, who wrote in Nsibidi.
- **Palette:** Dark Blue & Dark Yellow — blue-black obsidian `#03050c` → `#16224c`, a dark-yellow leopard-hide wrap; flame light.
- **Physique & rigging polish:** lean and coiled, a sprinter's legs and a spearman's shoulders; weight carried low on
  the balls of the feet. Skin of polished volcanic obsidian, black glass that throws a silver line of moonlight along
  every muscle edge; leopard rosettes sit under the surface like frost. Rig target (model upgrade): a spine-wave layer
  so the crouch flows like a big cat's, secondary motion on the beads and loincloth.
- **Aura & glyph design:** moon-dust falling slowly around him, never landing. Nsibidi glyph bands on the forearms pulse
  at a slow 50 bpm resting heartbeat; the rosettes breathe silver with them.
- **Signature VFX:** spear thrusts leave a silver crescent trail. Kill: the Eleni flakes away into moth-wings of
  moonlight that drift up and out. Spawn: he rises from a pool of shadow with a thin crescent ring.
- **Unique Mythic ability — Leopard's Veil (passive):** on a quiet patrol he fades into a dithered shimmer the Eleni do
  not see; his first strike out of the veil lands twice as hard, with a silver crescent flash.
- **UE5 implementation vision:** Niagara GPU sprites for the moon-dust with curl-noise drift; a material-function
  dither for the veil driven by a dynamic parameter; Lumen-lit obsidian with clear-coat for the glass sheen; crescent
  trail as a ribbon emitter sampling the spear socket.
- **On the web (what ships):** obsidian clear-gloss skin (roughness 0.2), Voronoi rosettes, glyph strip on the
  forearms, Bayer-dither veil, falling points in the shared aura draw, crescent rings from the shared pool.

### 2. Nyati — Ṣàngó's Thunder Buffalo (knight)

- **Theme:** Lightning and storm; Ṣàngó, the Yoruba orisha of thunder, whose colours are red and white.
- **Palette:** Red & Dark Yellow — storm-dark skin `#0a0707` → `#2b1a17` with smouldering red veins, a red and dark-yellow
  striped wrap; flame light.
- **Physique & rigging polish:** a bull's neck and a sprinter's hamstrings, built to land from a leap and go again.
  Storm-charred basalt split by branching veins of red lightning that flicker on the storm's irregular rhythm, never a
  steady beat. Rig target: weighted landings with a two-frame squash on the knees, the twin shotels on IK so they lead
  each leap.
- **Aura & glyph design:** static crackles in short arcs round the shoulders; red embers kicked up from his feet.
- **Signature VFX:** blade trails are jagged red-white arcs. Kill: a vertical bolt out of a clear sky and a scatter of
  red ash. Spawn: he drops in on a lightning strike.
- **Unique Mythic ability — Ṣàngó's Leap:** every L-shaped leap lands in a thunderclap: lightning strikes where he
  lands, striking and stunning every Eleni within 3.5 m.
- **UE5 implementation vision:** Niagara beam emitters for the bolts with a jittered spline, a bright emissive flash
  that Lumen bounces onto the ground, ash as mesh particles with heat-haze refraction.
- **On the web:** vein pattern from a cell-edge noise with a flicker gate, crossed-ribbon lightning (one pooled mesh
  per bolt, brightness flicker), shared rings and sparks.

### 3. Mganga — Aido-Hwedo's Tide-Priest (bishop)

- **Theme:** Water and serpent; Aido-Hwedo, the Fon rainbow serpent who holds up the world, and the healing waters of
  Mami Wata.
- **Palette:** Dark Blue (indigo) & Dark Yellow — indigo skin `#050a1c` → `#1c2d64` with a wet sheen, an indigo adire wrap;
  flame light; dark-blue water effects.
- **Physique & rigging polish:** long-limbed and calm, a priest's stillness; one hand always raised to the tide. Skin of
  living water: deep teal with caustic light running over it as if he stood under a lagoon's surface; serpent scales on
  the forearms. Rig target: cloth simulation on the wrap so it moves like it is under water.
- **Aura & glyph design:** water droplets orbit him in a slow helix and fall back; pearl glyphs light the scales.
- **Signature VFX:** his staff fires water serpents that weave as they fly, trailing spray. Kill: the target bursts
  into foam that falls as rain. Spawn: a geyser column of teal light.
- **Unique Mythic ability — Aido-Hwedo's Coil:** when three or more Eleni crowd his knot, a rainbow serpent coils round
  it for 5 s; everything inside is slowed by half and drowns slowly.
- **UE5 implementation vision:** a refractive water material with panning caustic normals, Niagara ribbon serpents
  with sine offset, Lumen reflections on the wet skin, fluid-sim splashes on hit.
- **On the web:** caustic pattern from crossed sines (no texture), wet low roughness, homing serpent bolt with a sine
  weave, coil ring as a shader band on a ground quad.

### 4. Ngome — the Granite King of the Great Walls (rook)

- **Theme:** Earth and stone; the dry-stone walls and soapstone birds of Great Zimbabwe.
- **Palette:** Dark Yellow & Red — laterite and ochre stone `#2e1408` → `#6e4a16` with dark cracks and an ember inside, a red
  and dark-yellow kente wrap; flame light.
- **Physique & rigging polish:** the broadest of them: a wall of a man, planted wide, who never takes a step back.
  Speckled granite skin carved through with glowing malachite veins and green-lit cracks; his painted wooden shield and
  stone axe are heavy enough to shake the ground. Rig target: seismic idle (micro-tremor on the root), knock-back
  immunity, a slam with a camera shake key.
- **Aura & glyph design:** pebbles orbit low round his shins; the cracks and veins glow at a deep 40 bpm.
- **Signature VFX:** strikes send a glowing fissure down his row or column. Kill: the target turns grey and crumbles to
  rubble. Spawn: he rises as the ground splits in a ring.
- **Unique Mythic ability — Walls of the Ancients:** surrounded, or below 40% health, he slams the ground: a ring of
  stone light bursts up, knocking back and stunning every Eleni within 6 m.
- **UE5 implementation vision:** Nanite rock debris for the slam, world-position-offset cracks in a runtime virtual
  texture, Niagara mesh shards with physics, emissive malachite in Lumen.
- **On the web:** granite speckle plus malachite bands and cracks in the shader, a fissure quad for the lane strike,
  shards in the shared particle buffer, a wide low light shaft for the wall.

### 5. Nyota — Ìràwọ̀, the Sun-Crowned (queen)

- **Theme:** Fire and sun. Nyota means "star" in Swahili; Ìràwọ̀ means "star" in Yoruba.
- **Palette:** Dark Yellow & Red — dark gold skin `#3e2806` → `#9a7012`, a red robe with dark-yellow borders; flame light.
- **Physique & rigging polish:** the tallest, standing like a crowned ruler; skin cast in living gold, ivory cloth,
  solar glyph tattoos on the arms and chest that never stop glowing; a gold mask over the face. Rig target: a slow,
  regal walk; the spear held like a sceptre.
- **Aura & glyph design:** a ring of sunlight turns above the crown; golden embers rise round the body.
- **Signature VFX:** throws spears of sunlight that leave gold trails. Kill: the target burns away into motes of light.
  Spawn: descends in a column of sunlight.
- **Unique Mythic ability — Sunrise Crown:** once a run at a Royal knot; when Ajire's health falls below 30% she
  arrives at his side in a solar flare, blinds the Eleni within 9 m for 2 s and heals him.
- **UE5 implementation vision:** volumetric god-ray shaft with Lumen emissive bounce, Niagara embers with
  temperature-over-life colour, a bloom-heavy flare with lens dirt.
- **On the web:** metallic gold skin (metalness 0.85), glyph strip tattoos, crown ring and embers in the shared aura
  draw, one pooled light shaft and two rings for the flare.

## Mythic Guard Concept Log — the Mythic Bursts

Each burst is what the guard's ability looks like when it fires (`createMythicFx().burst`), and what it would be as a
UE5 cinematic.

- **Eclipse Pounce (Askari).** For a heartbeat the moon seems to stand still: a thin silver shaft drops on him and two
  short bolts of moonlight fork to the ground. Two rings race out across the earth, a wide hairline and a soft halo
  under it. Then about eighty moth-flakes of silver scatter on the wind. *UE5:* volumetric light shaft with a sharp
  falloff, 2k GPU sprites with curl noise, chromatic fringe on the rings. *Sound implied:* a glass "shing", a wind
  inhale, then silence.
- **Thunderhoof (Nyati).** Four bolts out of a clear sky, red and white, stuttering in after-flashes; a red shockwave
  and a white inner ring; a hundred sparks thrown waist-high that fall in arcs. *UE5:* beam emitters with jittered
  splines, a 3-frame exposure spike, heat-haze ring. *Sound implied:* the crack arrives first, the rolling thunder
  after, and a buffalo's snort under it.
- **Tidal Crown (Mganga).** A wave rings out from his feet with foam on its crest; a pearl column of water-light rises
  7 m; a hundred droplets fountain up and rain back down. *UE5:* fluid flipbook crown splash, refractive ring, Niagara
  rain with ground-collision ripples. *Sound implied:* a deep "whoomp" of displaced water, then hiss and patter.
- **Kingdom of Stone (Ngome).** The ground cracks open in a ring of green light; a low, wide wall of malachite glow
  rises like the walls of Great Zimbabwe; granite shards burst up and crash down. *UE5:* Nanite debris with Chaos
  physics, decal cracks spreading in a runtime virtual texture, dust volumes lit by the emissive cracks. *Sound
  implied:* a sub-bass thud, grinding stone, then gravel rain.
- **Solar Flare (Nyota).** A 16 m column of sunlight lands on her; a gold halo ring and a white inner ring flare out;
  a hundred and twenty embers rise slowly, glowing as they climb. *UE5:* god-ray shaft, bloom with lens dirt, emissive
  embers with temperature colour. *Sound implied:* a choir-like rising tone, a soft boom, then the crackle of embers.

## Model upgrade (step 6 of the build order)

For the world-polish step, each guard can get its own model through Meshy image-to-3D from real reference photos of
African warrior dress (the owner's rule), keeping these palettes and abilities: a Yoruba/Ekpe leopard warrior with a
round shield (Askari), a Shango-red buffalo-mask warrior with twin shotels (Nyati), a priest with a staff and cowries
(Mganga), a broad warrior with a hide shield and axe (Ngome), a crowned ruler in white and gold (Nyota). The shaders here
are written for any skinned model: `mythicMaterial()` only needs the model's albedo.
