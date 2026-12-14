# LOOTLINE: design pictures (Phase 0)

Every feature drawn in the game's own engine, world and light before it is built (BRIEF §0, §13). The owner picks or
corrects each one; only the picked version is built. Pictures are in `docs/plan/img/p0/` and on the live plan page.
Renders come from `?dev=design&board=<name>` (src/dev/design.ts) via `node tools/design_shots.mjs`.

Stand-ins are marked. Nothing here is gameplay code yet; the modules under `src/fx/` and `src/game/` (Line, figures,
dagger, blood overlay, lens, HUD) are the start of Phase 1.

---

## Owner's picks (14 Dec)

1. **Dagger: A, the leaf blade.**
2. **Ajire: A, the African Warrior.** His missing moves are moved over from the mannequin library in Phase 1.
3. **Only a Keeper's blade can bind the Line: yes.** Added: when the player presses **Repair Line**, the game shows Ajire
   kneeling and putting the rope back together (a short in-game action with the dagger), not a bar filling.
4. **Guards and Eleni: yes, with changes.**
   - The Eleni become **Nigerian masquerades** (layered cloth panels, carved or woven faces, as in Egungun and Mmanwu
     masquerades), and **shorter** than now.
   - The guards get a more **mythic look with an aura**.
   - All models get a **polish pass with Meshy AI** (from real-life photo references) instead of code. No new models
     are made in code from now on; they come from Meshy or from licensed downloads.
5. **Lens: 90°**, with the third-person camera **a little higher** (now 0.35 m above the eye: 1.95 m).
6. **Blood on the lens:** good, with three fixes, all done in round 2: no dark outline round the drops; the blood and
   veins keep one colour at every health level (60% was turning pink); from 15% to 5% the whole view darkens evenly
   (the centre no longer stays clear and the edges are no longer much darker).
7. **Nav arrow:** must be visible and a little higher. Now 2.4 m ahead of Ajire on the camera's side, at 1.3 m, tilted toward
   the camera with a soft glow.
8. **HUD:** the first design was too plain. The owner's HUD prompt (an ornate dark-fantasy unit frame top-left: round
   portrait with compass finials and two diamond nodes, crimson health with a spear tip, emerald stamina, a gold pip
   line, a compact charge bar) is now the HUD spec. It matches the HUD in the owner's "Return of IFE" video. Five
   original designs in that layout are in round 2 below.
9. **Graphics:** the owner's "Unreal Engine 5 stylized" prompt, with a touch of the current look. Two options in round 2.
10. **World notes** (the next build, listed below).

## Round 2 pictures (14 Dec)

**HUD, five designs** (`hud_ori`, `hud_medallion`, `hud_herald`, `hud_arch`, `hud_ink`; the five frames at twice the size in `hud_frames`). All five use the prompt's
layout and keep every HUD hook (health and shield, stamina, village, souls, ammo, compass, minimap, prompts, subtitles,
toasts, kill feed, hit marker, damage numbers), plus a hit flash, a shaking portrait, a pale "drain" layer that
catches up after damage, a red pulse below 25%, and small health bars over enemies as in the IFE video. Each is an
original drawing in the visual language of one game:

| Design | In the manner of | Frame and bars |
|---|---|---|
| H1 Bronze Ori | the owner's prompt and the IFE frame | aged bronze ring, compass finials, diamond nodes, spear-tip bars |
| H2 Keeper's Medallion | The Witcher 3 | notched steel medallion, thin blade bars, three charge sockets |
| H3 Herald's Shield | Dragon Age: Inquisition | kite-shield portrait with an emerald, chamfered segmented bars |
| H4 Carved Arch | Baldur's Gate 3 | stone arch with gold filigree, rounded bars, HP as numbers |
| H5 Ink and Gold | Black Myth: Wukong | ink-wash portrait, brush-stroke bars, cowrie pips, red seal |

The portrait is an in-engine render of Ajire (option A), `public/assets/ui/ajire_portrait.jpg`.

**Graphics, two stylized looks** (`look_<now|s1|s2>_<play|village|hero>`), each beside the current look:

- **S1 Painted golden hour:** today's sky and scans with ACES filmic tone mapping, a cool sky and warm ground fill (warm
  light, cool shadows), a cool rim light opposite the sun, richer colour, softer contrast, a little more bloom and haze.
- **S2 Painted blood dusk:** the same treatment under the IFE-style red-orange sunset.

Already in the renderer before the prompt: sRGB output, soft sun shadows from a cached 4096 map, sky light and
image-based light from the sky, height fog that scatters toward the sun, bloom on bright sources only, SMAA, vignette and
grain, pixel ratio capped at 1.5. The rim light adds no draw calls.

## Round 3 picks and the build order (owner, 14 Dec, late)

- **Build order:** the world rework is on hold. Screens (BRIEF §12b) → Phase 1 → Phase 2 → Phase 3 → Phase 4, then a
  thorough polish of the whole world and a serious upgrade of every model. The world notes below are built in that
  last step.
- **HUD:** H3 "Herald's Shield".
- **Look:** none of S1/S2. The owner's old pick stays (look A, from the style E2 line). Added for the world polish: the
  **Dark Evil Cloud** over the village while the Line is broken, red and black light only, golden sky back when it is
  restored. The owner's prompt is kept word for word in `docs/specs/dark_evil_cloud.md`; the reference video is in
  `work/ref/` (git-ignored, never shipped).
- **Blood on the lens:** version 2 was "too much on the screen" and not realistic. Version 3 follows popular shooters
  (section 5).

## Screens and Phase 1 (built 15 Dec)

- **Screens** in the H3 Herald style (gold and bronze frames, emerald gem, chamfered corners, Trajan-like capitals):
  boot with a load bar counting every fetched file, then "Click to begin" (starts the sound); menu with Ajire on show;
  mode select (Reclaim playable; Daily Seed and Endless shown as coming); loadout (dagger: leaf, curved, cross; pistol
  finish: steel, bronze, obsidian); profile with level, XP and 8 achievements in localStorage; how to play; settings
  (quality, resolution scale, FOV 70–110 with presets, edge warp; sensitivity, invert, every key rebindable; music,
  effects, voice, subtitles; colour-blind gold/blue, reduced motion, flash limit); pause; results with counting rewards;
  credits from CREDITS.md; an error card. Same flow as the old game, a different look (comparison on the plan page).
  Screens scale with the window height.
- **Ajire:** the African Warrior with clips from the Universal Animation Library (Quaternius, CC0) moved onto his Mixamo
  rig in the game (`src/game/retarget.ts`: world-space deltas between T-poses, baked once at 30 fps). Lower body
  (idle, walk, jog, crouch) and upper body (pistol held, aimed up, level or down, reload) are separate layers; sprint,
  jump, roll, hit, death, kneel, haul and strike are full-body. In combat he faces the aim and strafes; the hips turn
  toward the way he moves.
- **Controls:** the owner's old scheme stays (Space jump, C crouch, V view), so the roll is on **Alt** and the dagger
  on **F** (BRIEF §7 had Space and V). Hold E drags the Line, R repairs it (or reloads when no cut is near).
- **Gun:** the pistol (the clips hold a pistol). Hitscan from the camera through the crosshair, tracer from the muzzle,
  12-round magazine, 34 body / 85 head damage, hip spread, a flick of the gun arm and the view on each shot.
- **The Line in play** (`src/game/lineplay.ts`): one rope mesh door to door along layout.linePath (1.3 km, ~35k
  triangles) with a 4096-texel state strip (shown, health, glow), so binding, cutting and mending change texels, not
  geometry. One shifted stretch per leg (23). Hold E: the stretch slides back onto its scar and a relight front runs
  along the leg. Cuts open a gap; R kneels him by it, the camera comes in close beside his hands and a finely made
  piece of rope closes over the gap. Thread from fallen Eleni hops onto a lit rope and slides to his feet.
- **The Eleni:** Hunters chase and claw; Severers run to a lit stretch near him and hack it for 2.4 s; Whisperers hold
  15–20 m off near a wall, charge a violet orb for 2 s and fire it (a miss that lands on the rope scorches it). They
  rise from the ground on the side of the nearest obelisk. At most 12, ramping up over the run.
- **Phase 1 goal:** bind every stretch, keep the Line whole, tie the Final Knot at the Deep Well. Death ends the run.
- **Sound:** the owner's tracks by state (menu, explore, battle near Eleni, victory, defeat), streamed as 80 kbps AAC
  (4.8 MB); effects made in WebAudio; a heartbeat below 35% and the world muffled toward 450 Hz near death.

## World notes for the next build (owner, 14 Dec)

- **Grass:** use the grass from the owner's GLB exactly as modelled, each blade standing where it stands (no star-shaped
  cards). Much more of it: tall near the camera, short far away. Tall and short clumps by every house, as in the IFE
  video (dense golden tall-grass patches, dark rocks, leaning post-and-rail fences, torches on posts).
- **Ground:** real bumps and dips in the village (not smooth), desert sand instead of dry earth everywhere, rougher in
  some places than others.
- **Mountains:** cut the parts that are never seen (fewer triangles) and bring them a little closer.
- **Map:** a little tighter; **remove the rivers.**
- **Village:** looks larger, with more depth and detail; rocks and grasses near every house.
- **Disaster dressing:** broken pots, broken things with leaves growing in them, scattered near the houses. The village
  is not tidy: something terrible happened here.
- **Gates:** wooden gate constructions like the IFE video's, not the code-built ones.
- **Rocks:** more low-poly rocks, downloaded (not made in code).
- **Source of every new model:** Meshy AI from a real photo, or a licensed download. Paid Meshy batches are priced and
  agreed first.

---

## 1. The Line (BRIEF §2, §4, §5)

A braided fibre rope, 12 cm thick, lying on the ground. Glyphs run along it as a scrolling emissive texture (16
original marks, not letters of any real script). Its health along its length is a 256-sample texture, so a cut, a burn
or a repair changes data, not geometry.

| State | Picture | What you see |
|---|---|---|
| Shifted | `line_shifted.jpg` | Pushed off its path by the attack, slack coils, dim and flickering; the **gold scar** in the soil marks the true path. [Hold E] drags it back. |
| Healthy | `line_healthy.jpg` | Gold glyphs with a slow pulse running along the rope. |
| Damaged | `line_damaged.jpg` | The glyphs flicker and turn red-orange. |
| Cut | `line_dead.jpg` | Two charred, dark ends with a gap; the scar shows where it must go. |
| Burn | `line_burn.jpg` | An Eleni crossing a healthy stretch: a white-gold flare burns and slows it. |
| Relight | `line_relight.jpg` | Repair: a hot front runs from the dagger's touch; lit behind, dark ahead. |

**Confirmed by the owner (14 Dec):** the Line already lies on the ground outside the hut; **only a Keeper's blade can
bind it.** The dagger drags the Line, ties knots and repairs cuts, and is Ajire's melee weapon. Valin's name glows along
the blade each time he ties a knot.

## 2. Valin's dagger (BRIEF §3.4)

Three options, modelled in code, her name in glyphs inlaid along the blade (`dagger.jpg`):

- **A. Leaf blade:** broad leaf-shaped blade with a raised spine, wood grip with brass wire, round pommel. After
  Central African leaf-shaped knives.
- **B. Curved blade:** a curved blade with a long grip. After the curved swords and daggers of the Horn of Africa and
  Sudan.
- **C. Cross-hilt:** straight double-edged blade, leather grip, cross-shaped pommel. After the Tuareg arm dagger.

## 3. Ajire (BRIEF §2, §6, §12)

`ajire.jpg`. Two options:

- **A. African Warrior** ("African Warrior (Stylized)" by minglanders1, CC BY 4.0). The best-looking figure we have,
  but on its own rig with 6 moves; the rest (roll, slide, aim, knot, dagger strikes, waking from the mat) have to be
  moved over from the mannequin library in Phase 1.
- **B. The mannequin painted as Ajire:** the same rig as the guards and the Eleni, so every move in the library works at
  once (BRIEF §12: "one mannequin rig with skins and recolours"). Plainer.

## 4. Guards and the Eleni (BRIEF §6)

One mannequin family ("Stichless Mannequin" by arvelmay, CC BY 4.0), painted by body zone, with gear on the bones.
Moves from the Quaternius Universal Animation Library (CC0).

`guards.jpg`, left to right:

| Guard | Chess | Look | Str / Stl / End / Vig |
|---|---|---|---|
| Askari | pawn | leather straps and armbands, carved mask, round shield, spear | 2 / 4 / 2 / 3 |
| Nyati | knight | dark hide with bone studs, horn pauldrons, buffalo-skull mask, two curved blades | 4 / 3 / 3 / 4 |
| Mganga | bishop | indigo adire robe (resist-dye circles), feather crown, crystal staff | 2 / 2 / 2 / 5 |
| Ngome | rook | scaled leather, crested helm, painted tower shield, long spear | 5 / 2 / 5 / 3 |
| Nyota | queen | tallest; white and gold robe, gold crown mask, glowing glyph tattoos | 5 / 4 / 5 / 5 |

`eleni.jpg`: the same designs in obsidian with violet cracks that breathe, violet eyes and a mouth slit, torn robes.
Hunter (Askari design), Severer (Nyati), Whisperer (Mganga, with its violet orb), Soul Thief (Nyota, carrying a
soul-piece), Nestling (small). Behind them, an **obelisk**: black stone with violet glyphs, where the Eleni come from.
Ngome's Eleni version has no role yet: proposed as Majan's elite guard.

## 5. Blood on the lens (BRIEF §10, prompt C)

**Version 3 (15 Dec, in the game):** the centre always stays clear. Dark, wet, translucent smears creep in from the
corners and sides as health falls (from about 78%), with a few runs down from the top corners when low; the picture
loses colour and the edges darken; each hit flashes red at the edge on the attacker's side; below 30% a red pulse at
the edge follows the heartbeat. Earlier versions below.

`blood_100/60/35/15/05.jpg` and `blood_hit.jpg`. One full-screen pass: droplets on the lens from the edges inward (each
bends the view behind it), drips, splatter, crimson veins pulsing with the heartbeat below 35%, edges losing colour and
light, and a red hit flash. Uniforms `uHealth`, `uHitFlash`, `uSplatterSeed`, `uPulse`. The sound half (thump, lub-dub
heartbeat rising as health falls, world low-pass down to 450 Hz) is built with it in Phase 1.

## 6. The lens (BRIEF §10, prompt D)

`lens_75/90/110.jpg`, `lens_ads.jpg`, `lens_sprint.jpg`. Horizontal field of view 70–110° kept on every window shape;
presets Console 75, PC 90, Pro 110. Aiming zooms to 62% with damping (about 0.18 s); sprint kicks out 6°. Above 95° an
optional edge warp and colour fringe tidy the stretched corners; the centre stays sharp. Saved in localStorage.

## 7. HUD and prompts (BRIEF §7, §10, §12b)

First version (replaced in round 2 by the five designs above). Smoked glass, bone-white type, Keeper gold for the Line, Eleni violet for threats:
Souls Safe and the village meter (violet → gold) top-left; compass with markers top-centre; minimap with the Line's
path and knots top-right, kill feed under it; portrait, shield (blue) and health (green) bottom-left; ammo and weapon
slots bottom-right; minimal crosshair with hit marker and damage numbers; contextual prompt chips (press the key or
click the chip; "hold" chips fill); Griot's subtitle low and centred with her name above; toasts for knots and houses.
The **nav arrow** is a small gold 3D arrow with a soft glow, bobbing. BRIEF says 20 cm in front of Ajire, but the
third-person camera sees it behind his body there, so (owner, 14 Dec: visible and a little higher) it floats 2.4 m ahead,
0.7 m to the camera's side, at 1.3 m, tilted toward the camera.

## 8. Top-down view (BRIEF §7)

`topdown.jpg`. Tab lifts the camera over the village. Knots: gold (healthy), red (damaged), black (broken), grey
(unknotted). The Line is drawn as a wide glowing band from this height. Ajire (gold chevron), the Eleni (violet) and the
five obelisks stay visible.

## 9. The opening film (BRIEF §3)

Storyboard in the engine (`film_1`–`film_7.jpg`). Stand-ins: the hut is a set built for the film; Griot is the
mannequin painted with an indigo wrapper and head-tie (gele) until her model is chosen; Ajire is option A. The frames
are a rough storyboard for timing and staging, not final lighting.

1. **The eye:** eyelids open on a blurred view; Griot leans in. "He's alive."
2. **Griot:** close, lamp-lit. Her first lines.
3. **The hut:** Ajire on his mat, Griot beside him, the lamp, pots, the cabinet, light round the door curtain.
4. **The letter:** Valin's letter on screen; it closes when read.
5. **The box:** under the cabinet; Valin's dagger, her name glowing.
6. **The white cut:** the curtain pulled; white light fills the screen.
7. **Outside at dawn:** the shifted Line at his feet, the gold scar, Griot's first instruction, the controls fading in.

## 10. Families appear (BRIEF §8)

`families.jpg`. When a house is sealed, glowing gold silhouettes of its family step out of the doorway and fade. At the
end the whole village wakes together.

## 11. The day is the progress bar (BRIEF §3.6, §10)

`day_dawn.jpg`, `day_mid.jpg`, `day_golden.jpg`. Play starts at dawn (sun low in the east, cool light, the pale dust of
the December harmattan), and the light moves toward golden hour (look A) as the village grows stronger.

## 12. Modes (BRIEF §8)

`modes.jpg`. Reclaim (the main run, 15–30 min), Daily Seed (today's houses, routes and obelisks, the same for everyone,
with a leaderboard), Endless (after a win, growing waves).

---

## Budgets checked in these renders

The world itself stays inside BRIEF §12 (≤300k triangles on High, <100 draw calls). Some boards go over because every
figure is drawn at full detail with its gear as separate pieces: the guard and Eleni line-ups (124 draw calls), and the
third-person views with Ajire and two Eleni (300k–360k triangles, 98–105 draw calls; 359k at the 110° lens). In play,
each figure's gear is merged into one mesh and figures past a few metres use their lower LODs (the African Warrior
2k–8k triangles instead of 30.6k, the mannequin 1.5k–6k instead of 10k), which brings these views back under budget.
