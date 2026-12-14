# LOOTLINE: The Last Line-Keeper — build brief

Written 14 Dec 2026 for the build session (and the owner). This is the single source of truth for the jam game.
Read all of it before touching code. When this file and an older note disagree, this file wins.

---

## 0. How we work

- **This is a NEW game, built from scratch during the OpenGame jam.** The owner's older game (also called LootLine, in
  `~/Projects/Emilgo Mobile App/games/emilgo-games/`, started 17 Oct 2026) is NOT this game and is ineligible.
  - **Never copy code from `games/emilgo-games/src`.**
  - Reusing **art assets** (GLB models, textures, glyph artwork, sounds) with licences is allowed. Reusing ideas is allowed.
  - Systems (rope, glyph shader, guns, AI, HUD, camera) are written fresh here.
- **Images before building.** Every feature is shown as rendered images in `docs/DESIGN.md` (art style, village,
  hut film shot by shot, each mode, rope and dagger, guards, Eleni, HUD and prompts, top-down view, blood overlay, lens).
  The owner approves or corrects them before it is built.
- **Phases 0–4** (section 12). The owner reviews after each phase.
- **Commit and push after every finished step** (`git commit -- <paths>`, then `git push origin main`). Never force-push.
- **Ask the owner before every `opengame deploy` and `opengame publish`.** Never deploy because the game "looks done".
- **Model and effort:** Opus 5.5 at **xhigh**. Tell the owner to switch to **max** for the rope and glyph shader, the guard AI,
  the opening film and the terrain merge, and back to xhigh afterwards. We can't change it ourselves, so say it in one line
  at the start of each piece. Keep usage lean: no subagents unless needed, small file reads, batch tool calls, short replies.
- Owner prefers short replies, plain words, one task at a time.
- **Approval gate (owner's standing rule, 14 Dec).** Never start the next step or phase without the owner's yes. At every stop, tell the owner **only two things in chat**:
  1. which build or phase is next;
  2. the model and effort level for it (for example Opus 5.5 at xhigh, or max).
- **Live plan page.** Everything else (the plan, the step being built, what's done, and every picture) goes on the live plan artifact, slug `00372e0a-a490-48bb-b07b-0c178043d79a`, at https://claude.ai/artifact/12YYDMuoUBAVauAVZcFxTT.
  - Its source is `docs/plan/` (index.html plus img/).
  - After every step: update the `steps` array and the "Building now" box, add the step's pictures to img/ (JPEG, at most about 900 px), then republish with `publish_files`. Keep the slug and pass base_version from `get_artifact`.
- **Pictures before every build (owner, 14 Dec).** Before building anything, put images of the options on the live plan page. The owner picks, and only the picked option is built.
- **Look on hold (owner, 14 Dec).** The hand-painted look is withdrawn. The new target is a mix of realistic, rich tonal shading and stylized PBR, referencing The After Market, Borderlands and Fortnite. Style boards (styles A–E) are on the plan page for the owner to pick from. Do no shading, material or grade work until the owner picks.
- **No OpenGame deploy until the owner says the game is right (14 Dec).** `opengame check` locally is fine.
- **Commit and push every build:** after each finished build or step, run `git commit -- <paths>` and then `git push`.
- **Playable from the start (owner, 14 Dec).** Next, with the owner's yes, build a minimal walking skeleton: index.html → PLAY screen → walk Ajire around the current terrain and village, with placeholder art. After that, `npm run dev` (port 5181) must always run. Each stop gives the owner the URL and the controls.
- **Screens are allowed.** OpenGame's "static" rule means static files with index.html at the root and no server; menus, settings and modals are fine (§12b stays).

---

## 1. The contest (OpenGame Game Jam #1)

- Rules: https://opengame.io/rules · Jam page: https://opengame.io/jam · Docs: https://docs.opengame.io (`llms.txt`).
- **Entries close 18 Dec 2026, 11:59 pm PT = Sat 19 Dec ~09:00 WAT (08:00 UTC).** Deploy must START before close;
  1 day of grace to confirm and publish. **Deploy rehearsal no later than Thu 17 Dec.** Final deploy by Fri 18 Dec evening WAT.
- Judged equally on: **Creativity & originality, Depth, Fun, Performance, Visual fidelity.** Plays and likes don't count.
- Prize tracks: Best Overall, one genre track (pick with the owner; likely **Shooter & survival**), and sponsor tracks
  **ElevenLabs** (Griot's voice) and **Meshy** (models; needs the owner's post on X with a short video + @MeshyAI).
- Must:
  - Static web build, `index.html` at the root, desktop **mouse + keyboard**.
  - Resize without a reload at 1920×1080, 1366×768, 2560×1440, 3440×1440, 1024×640.
  - First frame drawn **offline** in under 30 s (warnings over 50 MB or 10 s); 45+ fps median at 1080p; under 1.2 GB memory.
  - A complete game (goal, win/lose), not a demo.
- Must not contain: ads, ad pixels, portal SDKs, payments or tips, crypto, sign-in or email walls,
  **API keys in the bundle**, iframes, popups, form posts, session recording.
- Solo only (no multiplayer needed). Credits for every third-party asset, in-game and on the page.
- OpenGame may ask for dev history and source; this repo's history IS the proof. Keep daily screenshots/clips in `docs/evidence/`.
- Account: @marvy, CLI `opengame` 0.13.18 installed and logged in.
  - Deploy this as a **new** game.
  - Never `opengame link` to the old draft `sx52v9y9tr`. The draft was DELETED 14 Dec (owner said yes). Was: deletion is
    permanent and get a yes first.
- Flow:
  - `opengame check`, owner OK, `opengame deploy . --wait`.
  - `opengame status --json` until `awaiting_details`, then owner OK.
  - `opengame publish --track <genre> --models <models> --sponsor elevenlabs --sponsor meshy --sponsor-email …`
    (plus `--sponsor-post meshy=<X link>`). The owner supplies the emails and the X link.

---

## 2. The story (fixed; do not change)

- **Ajire**, son of **Valin**, the last Line-Keeper. Owner's meaning: "Protector of the Land". In Yoruba "Àjíire" is linked to
  *waking well*, which fits a hero who wakes after 20 years; the owner is checking with a Yoruba speaker.
- **The Line**: a glowing glyph rope that keeps dark forces out of wherever it runs. It was passed from Keeper to Keeper for
  generations; Valin was the last Keeper.
- **The Eleni** (Yoruba: spiritual adversaries, household enemies working against one's destiny) are the dark army.
  Their leader is **Majan**. (Meta's "Odin's Army" is dropped.)
- What happened:
  1. Valin died of a sudden sickness.
  2. By her last wish, **Griot** (a woman, Valin's protector who never dies) put Ajire into the rulers' ritual deep sleep
     and hid him.
  3. One month after Valin's death the Line weakened and the Eleni attacked. Fathers and children were slaughtered and
     mothers taken captive. That is a hook for later content.
  4. Ajire slept for **20 years**. Griot fed and kept him until he grew worthy.
- **The village is sleeping, not dead.**
  - Each family hid **soul-pieces** (a lock of hair, a tooth, a name carved on clay) in their home, waiting for a Waker.
  - If the Eleni reach them, they *eat* the soul-pieces and turn the ancestors into new soldiers.
  - If Ajire seals the village, it comes back to life **with its rulers**.
- Majan does not want to kill Ajire; he wants to **slow** him. A slowed Ajire starves the Line, and the village stays empty.
- **Death ends the run.** Ajire's Echo remains for the next run (section 8).

---

## 3. The opening film (in-engine, no controls, light, cinematic)

Look: The After Market's mood. Dark hut, warm lamp key light, film grain, crushed blacks.
No UI except the letter dialogue. Skippable after the first view.

1. **The eye:** black screen. A close-up eye opens to the camera, blurred and then clearing, like the eye-open effect in films.
   Griot gasps **"He's alive"**, her face filling the view in close-up.
2. **The hut:** Griot's voice, hazy then clear, excited he is awake. In a few lines she tells what happened to the village.
   Ajire takes his starting gun.
3. **The letter:** at the door Griot calls him back and hands him Valin's letter. The dialogue shows its text and closes when read:
   > "My son, I was a Line-Keeper. I fought my whole life to protect the Line. Now it is yours. Under the cabinet in this
   > room is my box. Open it. Take what is inside. When you hold it, you become a Keeper."
4. **The box:** under the cabinet. Inside is **Valin's dagger, engraved with her name** (glyph-lit). He takes it and closes the box.
   - *Proposal shown in DESIGN.md for the owner to confirm:* the Line already lies on the ground outside;
     **only a Keeper's blade can bind it.**
   - The dagger is used to drag the Line, tie knots and repair cuts, and is his melee weapon.
   - Valin's name glows along the blade each time he ties a knot.
5. **The white cut:** Ajire is never shown walking out. He pulls the curtain; white light behind it grows until it fills
   the screen. Cut. He stands **outside**, and the hut is never entered again.
6. **Outside:** dawn, a little dark. The controls fade in and play begins. The day brightens toward golden hour as the
   village gets stronger; the light is the progress bar.

Griot **talks, never sings**, anywhere in the game.

---

## 4. The loop: reclaim the village (no finish-line run)

1. **Shifted Line:** Valin's Line lies knocked off its path: tangled, broken, dim, flickering. Faint **gold scars** in the
   soil show the true path. Griot: "Your mother laid this line. The attack shifted it. Pull it back, Ajire."
   **[Hold E] Drag Line** onto the scar; it clicks and the glyphs relight.
2. **Cleanse:** the Eleni creatures nest in the gaps. Shoot them. Loot spills and **slides along the rope to Ajire's feet.**
3. **Navigation arrow:** a small 3D compass arrow, bouncing, **20 cm in front of Ajire**. It shows when he's lost or
   directed, and hides at the destination. Griot names the target ("the Elder's house is past the market").
4. **Tie Knot** at a doorpost or landmark (**[E]**). This seals the house (its souls are safe) and offers a Mother's Lesson.
5. **Guard:** assign a guard piece to the knot (**[Q]**).
6. **Repair** cuts (**[R]**).
7. **Final seal:**
   - When every house is sealed, the arrow points to the **Deep Well**.
   - The Line must be connected from the first hut through the Acacia Tree to the Well. Tie the Final Knot.
   - The Line pulses gold hut to hut, full golden hour, heartbeats from every house, and **the families appear and the village wakes.**

Some houses were knotted long ago by Valin and are **dim** (weakened, not broken). They come back to full strength when new
knots connect them to the **Acacia Tree** at the village centre.

---

## 5. Houses, knots and consequences

House types (each holds 3–4 souls):
| Type | Count | Mark above door | Knotting gives | Downside |
|---|---|---|---|---|
| **Royal** | 2–3 | gold crown glyph | +30% damage, unlocks Nyota | draws Majan's strongest attacks |
| **Elder / Priest** | 3–4 + Priest House | staff glyph | faster rope repair, earlier Griot warnings | high-value target |
| **Common** | the rest | clay glyph | Thread + Echo Shards, keeps Ajire alive | — |

- Enemies target Royal and Elder houses more.
- The win needs *every* house sealed. Order is the choice: knotting royals first gives power but brings heavy attacks.
  Griot warns before:
  - "Your mother used to say: a king who forgets his people has no kingdom to protect."
  - "If you leave the Common houses unknotted, the Line will starve and Majan will take the north street."
- **Knot destruction is fair.** A knot can be destroyed **only after its guard is defeated**, and stronger guards hold longer.
  - **Unguarded house:** enemies gather nearby and *watch*. If Ajire strengthens the village fast, they drift away;
    if he is slow, they attack.
  - **Knot lost:** faint underground crying and shouting. Griot whispers "A line has been breached; the voices of the
    fallen cry out for help."
  - **Re-tie:** costs **double Thread**, and Ajire is weakened for 30 s.
- **Waking Cost.** Every knot wakes something good AND bad:
  | Knot | Good | Bad |
  |---|---|---|
  | 1 (Common) | +Thread | 2 Nestlings wake under the house |
  | 3 (Elder) | faster repair | Majan learns the location and sends a Nyati hunter |
  | 5 (Royal) | +damage | crying louder for 10 s, screen shake, an obelisk rises closer |
  | 7 | Nyota unlocked | Majan sends one fake Griot whisper to mislead |
- **Power = Line integrity:**
  | Knots | Effect |
  |---|---|
  | 0 | slow, gun 50% damage, dark edges, stumbles |
  | 3 | normal |
  | 7 | fast, +20% damage, rope heals |
  | 12+ | Ajire glows, arm glyphs lit, double sprint and dodge |

  Valin's dim old knots count toward the start, so the first minute is never crippled.
- **Starving timer:** if no knot is tied for **3 minutes**, the Line weakens, dark fog creeps in and Ajire weakens faster.
  Griot: "Ajire, the Line is starving. You must feed it with knots, or it will feed on you."
- **Village strength must be felt without numbers:**
  - Weak: ground tremors, fog creeping in, dark cold screen edges.
  - Strong: gold sparks off the rope, warmer light, a subtle drum and heartbeat, the rope pulsing faster.
  - Plus a small meter with a colour shift.
- **Mother's Lessons:** at each knot, pick 1 of 3. Examples:
  - Mother's Grip: repair +50%.
  - Mother's Eye: see Severers through walls for 3 s.
  - Mother's Rage: +20% damage while the rope is damaged.
- **Line burns dark creatures** that cross a healthy segment (slow + damage), so *where the Line runs* is tactical. (Addition.)

---

## 6. Guards (chess pieces) and the Eleni

- Same mannequin family, distinct silhouettes. The Eleni use the same 5 designs recoloured **violet and obsidian**.
- Each guard has an info card with **Strength / Stealth / Endurance / Vigilance** (1–5).

| Guard | Chess | Look | Cost | Limit | Movement / AI | Str/Stl/End/Vig |
|---|---|---|---|---|---|---|
| **Askari** | pawn | light leather, short spear, round shield, slit mask | 1 Thread | up to 3 | 1 step forward, attacks diagonally; stab diagonal, else advance, else patrol around its knot; never retreats | 2/4/2/3 |
| **Nyati** | knight | horn pauldrons, two curved blades, buffalo-skull mask | 3 | 1 | L-leap over obstacles; hunts thieves, Severers and enemy Mganga; else walks to the biggest group; leaps home if its knot is attacked | 4/3/3/4 |
| **Mganga** | bishop | tall robes, crystal staff, feather crown | 5 | 1 | slides diagonally; scans diagonals and fires projectiles; backs off 1 step if a target is within 2 tiles | 2/2/2/5 |
| **Ngome** | rook | full tower shield, crested helm | 4 | 1 | planted, attacks anything in its row or column; can't be knocked back; walks to the nearest ally knot if its own falls | 5/2/5/3 |
| **Nyota** | queen | tallest, gold and white robes, crown mask, glyph tattoos | 8 | once per run, at a Royal knot | any direction; reads the lanes; teleports to Ajire when his HP < 30% | 5/4/5/5 |

- Ajire is the king: third-person, free movement, runs, shoots, dodge-rolls, Valin's dagger for melee. If he dies, the run ends.
- **The Eleni** spawn from black **obelisks** at the map edges. **[X] Sabotage** stops an obelisk for 60 s.
  Enemy types (max **12** alive at once):
  - **Hunters** chase Ajire.
  - **Severers** ignore Ajire and run to cut the rope.
  - **Whisperers** stay 15–20 m away and hide imperfectly (a cloth, a foot or an eye shows). They charge a violet orb for
    **2 s**, then fire. A hit makes Ajire shudder, costs HP, and the rope flickers for 2 s. A miss that hits the Line damages it.
  - **Soul Thieves** steal a soul-piece from a sealed house and run to an obelisk. If they escape, that family is lost this run.
  - **Nestlings** are small creatures woken by the Waking Cost.
  - Look: the mannequin repainted to be truly scary: cracked black skin, glowing violet eyes, torn cloth, a mouth slit.

---

## 7. Controls, prompts and views

- WASD move, mouse aim, LMB shoot, RMB aim (ADS), Shift sprint, Space dodge-roll, V melee (dagger), Esc menu.
- Contextual prompts (press the key OR click the prompt):
  | Prompt | Action |
  |---|---|
  | [E] | Tie Knot |
  | [Hold E] | Drag Line |
  | [F] | Collect |
  | [Q] | Summon Guard |
  | [R] | Repair Line |
  | [X] | Sabotage |
  | [C] | Threat Sense |
- **Threat Sense** never pauses the game. It shows the Eleni's next moves as glowing red lanes on the ground.
- **Top-down view** (Tab): a smooth camera lift over the whole village. Knots show gold (healthy), flickering red (damaged),
  black (broken) or grey (unknotted). Ajire and the enemies stay visible.
- **First 60 seconds** (no tutorial pop-ups):
  1. move;
  2. see the shifted Line;
  3. a Hunter; shoot; loot slides to Ajire;
  4. a Severer cuts the rope; repair; the glyphs relight;
  5. the arrow leads to a hut; tie a knot (heartbeat, warm light);
  6. summon an Askari, which kills an enemy.

---

## 8. Souls, Echoes, modes, win/lose

- HUD **Souls Safe X / Y**. Knotting makes souls safe; escaped Soul Thieves reduce the count.
- **Echoes:** when Ajire dies, his Echo (a ghost holding his gear) stays where he fell, saved in localStorage.
  Next run, reclaiming it returns the gear. If it's left too long, it becomes a mini-boss with his old loadout.
- **Win (all must be true):**
  1. Every house is sealed.
  2. The Line is connected from the first hut through the Acacia Tree to the Well, and the Final Knot is tied.
  3. More than 50% of souls are safe.
  4. At least one guard is alive OR the rope is intact at the Well.
- **Lose:** Ajire dies, OR Souls Safe reaches 0, OR the Line stays fully severed too long.
- **Modes:**
  - **Reclaim** (the main run, 15–30 min).
  - **Daily Seed:** house types, enemy routes and obelisk spots change each day, with an OpenGame SDK leaderboard
    (souls saved, time). (Addition.)
  - **Endless:** after a win, the Eleni keep coming in escalating waves.
- **Families appear:** when a house is sealed, glowing silhouettes of its family step out of the doorway and fade.
  At the end, the whole village wakes together. (Addition.)

---

## 9. Griot (voice)

- A woman; English only; **talks, never sings**. She gives directions, warnings *before* consequences, and memories of Valin:
  - "Your mother used to sit under that Acacia and braid this rope while you slept on her lap."
  - "Do you know why your mother always knotted the Elder's house first?"
- A fixed script of 30–40 reusable lines, each with an id, trigger and subtitle.
- Voiced with **ElevenLabs**, generated **offline** and shipped as audio files (sponsor track):
  - Voice: an old, wise, deep-voiced woman with a polished Nigerian/American blend.
  - **No API key in the bundle, ever.**
- Until the voice files exist, show subtitles with a soft radio-style tone.
- **Relationship (owner's reference, 14 Dec: the "Return of IFE" gameplay video, owner's local file, not in this repo).** In that video, a companion travels with the hero and talks to her. Griot plays the same role for Ajire:
  - **Always with him.** She is present at his side, not a distant narrator, and speaks while he walks. Her lines are short, one to two sentences each.
  - **Answers his confusion.** He wakes lost ("Cold stone, old smoke. Where am I?"), and she grounds him at once with *where* he is and *why* ("You're in the village. Your people called you here.").
  - **Raises the stakes in one line,** e.g. "They need you now. The village is broken."
  - **Gives the objective and the controls in her own voice,** as one spoken line. The pattern is: "You need to find… before you head to…", then "So pick up the pace. Press …". There is no separate tutorial box.
  - **Dry wit under fire.** When enemies appear she quips, with the same humour as "Lovely. A whole army and nobody RSVP'd." She is warm, teasing and unafraid.
  - **Ajire replies sometimes,** in short inner lines. It is a two-way bond, not a lecture.
  - **Subtitles:** speaker name above the line, small and centred low on the screen.
- **Voice:** to match the reference companion's voice once it has been heard (transcribe and compare with ElevenLabs). The owner confirms the pick before any lines are generated.
- Owner action: ElevenLabs account (free Creator month for entrants) and a voice pick.

---

## 10. Look, camera and effects (owner prompts A–D)

> **LOCKED LOOK (owner, 14 Dec): style E, version E2** (`docs/plan/img/style/E2.jpg`). This replaces any earlier "hand-painted" or "style A/B" wording below.
> - **Base (style E):** realistic forms and proportions; stylized PBR materials (slightly simplified, rich colour, crisp specular); rich tonal shading with deep warm shadows and warm rim light; a low amber key light against cool teal shadows; light film grain; embers and dust; soft vignette.
> - **Plus The After Market's crushed blacks:** the deepest shadows go to near-black.
> - **Plus the dark sunset of "The return of IFE"** (the owner's reference video): a low blood-orange sun in red-orange haze, dark silhouetted cliffs and mesas on the horizon, dusty air with floating motes, and deep red-brown ground.
> - **Before building the look:** show 2–3 in-engine render options on the plan page, and wait for the owner's pick.


- **Style = a mix:**
  - The village uses natural, physically believable sunlight with **hand-painted, high-contrast textures**: dark crevices,
    worn edges, saturated colour only on focal points. **No black outlines or Sobel.**
  - Over that, **The After Market's** mood: film grain, warm key light, rich blacks, a subtle vignette.
  - The hut film is fully in that mood.
  - Renderer: ACES, sRGB, PCF soft shadows, restrained bloom (bright sources only), SMAA/FXAA, subtle SSAO on High.
  - Palette: red-brown earth (#A65A2E / #8B4513), dry gold grass (#D9B45B / #C9A227), mud walls (#C68B59), thatch (#B98A4A),
    trunks (#6B4226), leaves (#5A7D2A), rocks (#8A7F72), a muddy river (not blue), hazy warm grey-brown mountains.
  - Dawn → golden hour as the progress light.
- **Prompt C, DiegeticHealthSystem:**
  - Procedural GLSL: blood droplets on the lens from the edges inward, organic splatter, pulsing crimson veins,
    edge desaturation.
  - Uniforms `uHealth`, `uHitFlash`, `uSplatterSeed`, `uPulse` (below 35%); drips run down and fade.
  - Procedural WebAudio: hit thump + wet burst, a lub-dub heartbeat whose rate rises as HP falls, and a world low-pass
    from 20 kHz down to 450 Hz near death.
  - API `update / takeDamage / heal / setHealth / dispose`.
  - Debug keys H/J/R in dev builds only.
- **Prompt D, VirtualLensSystem + LensSettingsUI:**
  - Horizontal FOV 70–110 converted to vertical on resize; presets Console 75 / PC 90 / Pro 110.
  - Damped ADS zoom and a sprint +5–8° kick.
  - Viewmodel locked to 70°.
  - Optional edge warp and fringe above 95° (centre sharp).
  - Settings saved in localStorage.
- **HUD:** shield (blue) and health (green) bars bottom-left; ammo bottom-right; a translucent compass at the top; minimal
  crosshair with a drop shadow; souls counter; village meter; prompts.

---

## 11. World: terrain and village (owner's terrain prompt + decisions)

- Assets: `/Users/a0000/Projects/Emilgo Mobile App/assets/models/GLB ASSETS` (measured 14 Dec).
  **The owner still owes the asset credits: remind them.**
- Layout:
  | Area | Ground | Contents |
  |---|---|---|
  | Centre | flat | **Acacia Tree** + most houses |
  | North | higher | **Royal district** (premium, bigger, more decoration) |
  | East | flat | **Elder/Priest district** + shrine |
  | South | — | **Common houses, market, streets** |
  | West | low, muddy | **river/waterhole** |
  | Far edges | hills/mountains | background only, not walkable |
  | Village edge by the river | — | **Deep Well**, at the end of the Line path |
  - 20–30 buildings, streets at least 3 m wide, buildings flat on flat ground and facing the street or the Acacia.
  - Trees along streets, rocks as borders, grass dense outside and sparse inside, none on paths.
  - Knots, guard spawns, obelisks (edges), the nav path and Ajire's spawn (outside the opening hut) fitted to the terrain.
- **Terrain (owner's choice):** merge a FEW GLB terrains into one map of **≤30k triangles total**.
  - Base: `3D Desert Terrain free low-poly 3d model.glb`. It is 300k tris in wrong units (188 km): rescale and crop.
  - River banks from `terrain.glb` (498k, 10×5 m).
  - Seams blended with dirt-path strips: no cracks, no z-fighting, matched heights.
  - One baked heightmap collider.
  - Simplify the terrain surface with a **normal-map bake** and show the owner before/after renders.
  - The scan samples become 1K KTX2 ground textures: dry_ground, mud_cracked, sand_01, forrest_sand, rocks_ground.
    Free_Terrain_002 is 2M tris / 147 MB; texture use only.
  - River and mountains are generated in the terrain.
- **Buildings:** hut1–4 (13–37k tris, modelled at ~1 m: scale ×6–8) and stylized_desert_house (1.5k tris).
  Its 4K textures shrink to 1K. **Interior-only stripping** (multi-view visibility test; the outside is untouched).
  Reuse 4–5 models with paint, roof and decoration variations.
- **Village elements 1–13** (cm units): may be cut inside and out to budget. Element 8 is three over-subdivided cubes
  (~249k tris each); a coplanar merge removes ~99% with no visual change.
- **Trees:** the folder has no light African trees. The plants kit (70 small shrubs, 13k) is undergrowth; pine_sapling is excluded.
  - Acacia, baobab and savanna trees come from **Meshy**, ~3–5k tris each (owner's account, Meshy track).
  - TreeF4 (185–762k) may serve as one hero acacia after decimation with a normal map.
  - Well and shrine also from Meshy.
- Rocks: Stone_10 (752 tris), the stylized rock formation (2.6k) and the namaqualand cliff (decimated) as borders.
  Pots and the village sign as props.
- Excluded: `untitled.glb` (7.7M tris, unknown), pine_sapling, autumn_hill HDR, coast rocks unless decimated.

---

## 12b. Screens and art from the old Lootline (owner, 14 Dec)

Owner's decision: **rebuild, never copy.** The old game's screens are rewritten as new code in this repo. Each keeps a similar flow and layout but gets a **visibly different look** (new palette, type, frames and motion), so nothing reads as copied. Never paste or port files from `games/emilgo-games/src` into this repo. The jam bans earlier game-specific code.

**Solo only:** no multiplayer, rooms, friends, clans, inbox, chat or quick-chat. Those stay in the old game for LagosLife.

**Rebuild these, with a fresh look and the same flow:**
- **Boot and loading:** splash with a progress bar and tap-to-start; an honest load bar.
- **Main menu / lobby:** character on show, a big **PLAY** button that leads to mode select and then the play screen; buttons for profile, settings and how-to-play.
- **Mode select:** Reclaim, Daily Seed, Endless (BRIEF §8).
- **Customize / loadout:** pick the operator and outfit, weapon and dagger skin. Local only; no store and no payments.
- **Profile and awards:** name, level/XP bar, best runs, Echoes, achievements. Saved in localStorage.
- **How to play:** an illustrated sheet of controls and goals.
- **Settings modal (tabbed sheet):**
  - Graphics: Low/Medium/High, resolution scale, FOV and lens (§10 D).
  - Controls: key binds and mouse sensitivity.
  - Audio: music, SFX and voice sliders; subtitles.
  - Accessibility: colourblind gold/violet, reduced motion, flash limit.
- **Pause modal:** resume, settings, restart, quit to menu.
- **Play HUD:** portrait, health, souls counter, village meter, nav arrow, prompts, minimap, Threat Sense (§7, §10). Combat feedback: hit markers, damage numbers, kill feed for Eleni.
- **Results:** win/lose, souls saved, houses sealed, time, XP gained, Echo earned, play-again and menu buttons. Rewards count up.
- **Toasts and notices:** checkpoint, knot tied, house sealed, and a small error card.
- **Credits screen:** every third-party asset and licence (from CREDITS.md).
- **Not rebuilt (banned or out of scope):** store, chests with money, ads, get-app, interstitials, rotate-phone, Vatar/LagosLife, friends, clans, rooms, inbox.

**Art that may be copied as files** (licensed assets, not code), each checked for its licence and listed in CREDITS.md:
- The African warrior and female warrior characters (own rig).
- The mannequins (Eleni base).
- Gun models, casings and muzzle sprites.
- The blood splash sprite (CC0).
- From `assets-site/lib`: models, houses, trees, Africa props, textures, sky, SFX and atlas.
- From `assets-site/music`: menu, lobby, explore, rush, victory, defeat and ending tracks.
- Voice clips, if they fit Griot. Otherwise generate new ones with ElevenLabs.
- Avatars and icons.

Recompress everything to the budgets in §12 (KTX2, Meshopt, Opus/AAC).

**Order:** this comes after Terrain Phase 2. Do the menu → PLAY → play screen flow and the settings and pause modals first (they're needed for a deploy rehearsal), then the rest. Show the owner screenshots of each new screen beside the old one, so they can see the two are related but not the same.

## 12. Performance budgets (ordinary laptop; phones later)

- Under **40 MB before the first frame**; the rest loads in the background.
- KTX2 textures at 1K max; Meshopt geometry.
- Triangles on screen ≤150k on Low and ≤300k on High; terrain ≤30k.
- Draw calls under 100. Ground, river and mountains are 1 mesh each; grass is 1 InstancedMesh (≤2,000);
  houses, trees and rocks are instanced; one material per system.
- One sun. Shadows from buildings and trees only, nothing from terrain or grass. Blob shadows under characters.
- Pixel ratio ≤1.5, dynamic resolution, automatic Low/Medium/High tier on first load. Shaders warmed before play.
- No per-frame geometry updates except the rope's changed segments. Glyphs are a scrolling emissive texture, not lights.
- One mannequin rig with skins and recolours.

---

## 13. Phases (owner review after each)

- **Phase 0 — design doc (no gameplay code).**
  - Vite + three r180 + TS scaffold, `opengame.json` (kind `game`).
  - Look-dev scene: terrain block-out, village, hut interior.
  - Renders via local headless Chrome into `docs/img/`, with `docs/DESIGN.md` covering every feature in images:
    - styles A, B and the mix at dawn and golden hour, plus the hut interior;
    - rope and glyph health states; the dagger;
    - Eleni + 5 guards;
    - blood overlay at 100/60/35/15/5% + hit;
    - lens 75/90/110 + ADS + sprint;
    - HUD and prompts; top-down view;
    - opening-film storyboard; families-appear moment;
    - each mode.
  - Terrain Phase 1 table (before/after tris).
  - Send to the owner; **wait for approval.**
- **Phase 1 — core feel:**
  - Ajire controller + camera + lens system; gun + dagger; rope + glyph shader (pulse/flicker/dead, burn, relight from the hand).
  - Drag Line, sever/repair, Thread, prompts, nav arrow.
  - Hunter, Severer, Whisperer; health system.
  - Resize at all 5 sizes; the merged terrain and the village placed.
- **Phase 2 — depth:**
  - House types and souls; knots + re-tie penalty; the watching enemies; all 5 guards with AI and stat cards.
  - Waking Cost, power by knots, starving timer, Mother's Lessons, Line burns crossers.
  - Obelisks + Sabotage, Soul Thieves, Threat Sense, top-down view.
- **Phase 3 — story + polish:**
  - Opening film; Griot lines + subtitles.
  - Families appear / the village wakes; village-strength VFX; the day lerp; crying on knot loss.
  - Souls HUD, Echoes, Endless, Daily seed + leaderboard.
- **Phase 4 — ship:**
  - Tiers, perf pass, gamepad, colourblind gold/violet, credits screen, `opengame check`.
  - **Deploy rehearsal by Thu 17 Dec**; final deploy + publish with the owner's yes; evidence kit.

Each phase is verified by playing it, not only by building it: FPS on Low/Medium, the 5 window sizes, offline first frame,
no console errors.

---

## 14. Owner actions outstanding

- Asset credits for everything in GLB ASSETS (reminder).
- ElevenLabs account + voice choice. Meshy account ($1 Pro offer) for trees, well, shrine and baobab, and later an X post for the Meshy track.
- Confirm the dagger proposal and the Àjíire meaning.
- Pick the genre track.
- Approve each phase.
- A yes before each deploy and publish; a yes before deleting the old OpenGame draft.
