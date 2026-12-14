# LOOTLINE: design pictures (Phase 0)

Every feature drawn in the game's own engine, world and light before it is built (BRIEF §0, §13). The owner picks or
corrects each one; only the picked version is built. Pictures are in `docs/plan/img/p0/` and on the live plan page.
Renders come from `?dev=design&board=<name>` (src/dev/design.ts) via `node tools/design_shots.mjs`.

Stand-ins are marked. Nothing here is gameplay code yet; the modules under `src/fx/` and `src/game/` (Line, figures,
dagger, blood overlay, lens, HUD) are the start of Phase 1.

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

**Proposal to confirm (BRIEF §3.4):** the Line already lies on the ground outside the hut; **only a Keeper's blade can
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

`blood_100/60/35/15/05.jpg` and `blood_hit.jpg`. One full-screen pass: droplets on the lens from the edges inward (each
bends the view behind it), drips, splatter, crimson veins pulsing with the heartbeat below 35%, edges losing colour and
light, and a red hit flash. Uniforms `uHealth`, `uHitFlash`, `uSplatterSeed`, `uPulse`. The sound half (thump, lub-dub
heartbeat rising as health falls, world low-pass down to 450 Hz) is built with it in Phase 1.

## 6. The lens (BRIEF §10, prompt D)

`lens_75/90/110.jpg`, `lens_ads.jpg`, `lens_sprint.jpg`. Horizontal field of view 70–110° kept on every window shape;
presets Console 75, PC 90, Pro 110. Aiming zooms to 62% with damping (about 0.18 s); sprint kicks out 6°. Above 95° an
optional edge warp and colour fringe tidy the stretched corners; the centre stays sharp. Saved in localStorage.

## 7. HUD and prompts (BRIEF §7, §10, §12b)

`hud.jpg`. Smoked glass, bone-white type, Keeper gold for the Line, Eleni violet for threats:
Souls Safe and the village meter (violet → gold) top-left; compass with markers top-centre; minimap with the Line's
path and knots top-right, kill feed under it; portrait, shield (blue) and health (green) bottom-left; ammo and weapon
slots bottom-right; minimal crosshair with hit marker and damage numbers; contextual prompt chips (press the key or
click the chip; "hold" chips fill); Griot's subtitle low and centred with her name above; toasts for knots and houses.
The **nav arrow** is a small gold 3D arrow, bouncing. **Proposal:** BRIEF says 20 cm in front of Ajire, but from the
third-person camera that hides it behind his body, so it is drawn 70 cm ahead at waist height, a little to his left.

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
