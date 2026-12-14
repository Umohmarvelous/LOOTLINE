# Dark Evil Cloud (owner's spec, 14 Dec 2026)

**When:** built with the world rework, in the final polish phase (after Phases 1–4). Not before.

**Reference video:** the owner's clip of dark storm clouds, now at `work/ref/evil_cloud_ref.mov` (moved out of
`public/` so it never ships; `work/` is git-ignored). It is a **feeling reference only**.

**Confirmation the owner asked for before any code:** "I understand — video is only a feeling reference for a dark evil
cloud. I will NOT copy its camera or composition. I will build a Lootline evil cloud, keep Lootline camera, and use red +
black light only."

**Notes for the build (ours):**
- The prompt's camera numbers (FOV 50, 9 m back, 5 m up, pitch −20°) are not Lootline's camera. The rule that wins is
  "keep our existing Lootline camera": the over-the-shoulder rig at the owner's 90° lens, 0.35 m above the eye.
- "PBR maps from the GLB": there is no cloud GLB yet. Source one (Meshy from a real photo, or a licensed download), per
  the owner's models rule.
- The look stays the owner's pick (style E2 line, now look A). The sky's static clouds are replaced by this cloud in the
  Evil State (Line broken); the golden sky returns when the Line is restored.

---

## The owner's prompt (verbatim)

Build a Dark Evil Cloud system for Lootline.

*IMPORTANT — HOW TO USE THE REFERENCE VIDEO:*

I attached a video here "/Users/a0000/Projects/LOOTLINE/public/assets/video" — dark storm clouds boiling from below.

*Use the video ONLY as a feeling reference for what I mean by "dark evil cloud".*
- Use it to understand: heavy, dense, near-black, churning, oppressive, alive, like something evil is inside it.
- *DO NOT COPY the video.* Do NOT copy its camera angle. Do NOT copy its framing. Do NOT copy its composition. Do NOT copy its lighting exactly. Do NOT copy its white/grey gaps.
- Keep Lootline's own camera, Lootline's own gameplay, Lootline's own map. The video is NOT the game. It is just to show you the _vibe_ of the cloud I want.

*WHAT I WANT — A DARK EVIL CLOUD FOR LOOTLINE:*

Build a custom Dark Evil Cloud that lives above the village in the Shifted / Evil State. It is not a normal weather cloud. It is possessed. It is the physical form of the evil power that broke the Line.

*1. THE CLOUD ITSELF — TAILORED, NOT COPIED:*

- *Shape:* One massive, dark, evil cloud bank covering the whole village sky. Huge billowing masses, overlapping, swollen, heavy, hanging low over the village — like it is pressing down on the houses. Not small puffs, not scattered clouds, not a full sky ceiling. It is a single evil entity in the sky.
- *Movement:* Slow, heavy, boiling, churning. Billows swell and roll into each other, like something breathing / powering up inside. Not fast. Not cartoon. Heavy and threatening.
- *Density:* Very dense, almost solid. It blocks most of the sky. Only small dark-red glowing cracks / gaps show where the power is surging through.
- *Feeling:* Oppressive, suffocating, evil, alive. Player should feel uneasy looking up at it.

*2. MATERIAL — REALISTIC PBR, NO SHADING:*

- *NO SHADING:* Do NOT use `flatShading: true`. Do NOT use toon / cel shading. Do NOT use `MeshBasicMaterial` / unlit.
- Use realistic PBR ONLY: `MeshStandardMaterial` or `MeshPhysicalMaterial`.
- Settings: `roughness: 0.95`, `metalness: 0.0`, `flatShading: false`.
- Use PBR maps from the GLB: Albedo, Normal, Roughness, AO. Keep realistic folds and turbulence.
- Cloud base color: Near-black `#08080A` to dark charcoal `#121216`. No white, no light grey, no golden tint.

*3. LIGHTING — BLOOD DUSK + BLACK ONLY, NO WARM LIGHT:*

*ABSOLUTELY NO WARM LIGHT.*
- NO golden, NO orange, NO yellow, NO peach, NO sunrise, NO warm hemisphere, NO warm fog.
- Kill the old warm Directional + warm Hemisphere completely in Evil State.

New Evil State lighting:
- *Ambient:* `AmbientLight` color `#0A0000`, intensity `0.35`.
- *Key Directional:* Dark blood-red directional from above, color `#7A0000`, intensity `1.0`, soft shadows.
- *Surge Point Light Inside Cloud:* Color `#FF0000` pure red, at center of cloud, Y = 75. Animated 0 to 800.
- *Secondary Surge Light:* Color `#FF1A1A` / `#B30000` dark crimson, offset, animated with delay.
- *Gap Glow:* The cracks / gaps in the cloud must glow *dark red / ember red* `#3A0000` to `#FF2222`, like blood / embers inside. NOT white, NOT pale blue, NOT grey-white like in the video. This is MY version — red power showing through black cloud.
- *Fog:* Color `#050000` to `#120000`, Near `20`, Far `120`. Dark, not warm.
- *Tone Mapping:* `ACESFilmicToneMapping`, Exposure `0.65`.
- *Environment for PBR:* Dark red-black HDRI / `RoomEnvironment` with very low intensity. NO warm HDRI.

*4. POWER SURGING — EVIL POWER BUILDING UP:*

The cloud is possessed. The red power inside it surges and powers up:

Cycle — 6-8 seconds, with randomness 5s - 9s between surges:
1. *Dark Phase (2s):* Cloud almost pure black, red glow faint, intensity 40-80.
2. *Charge Phase (2s - 3s):* Red glow builds inside cracks, intensity ramps 80 -> 400, cloud churn speeds up slightly, emissive increases.
3. *Surge Flash (0.15s):* Red flash spikes to 800, red lightning bolt flashes from cloud to ground near village edge, subtle red vignette pulse on screen.
4. *Settle Phase (1.5s):* Light falls back to 80, cloud settles, darkness returns.
- Cloud rotation: Very slow, `0.004` rad per frame.
- Cloud churn: Use normal-map offset / noise to make surface boil slowly.

*5. CAMERA — KEEP LOOTLINE'S OWN CAMERA:*

*DO NOT CHANGE THE CAMERA. DO NOT COPY THE VIDEO'S CAMERA.*
- Keep our existing Lootline camera: 3rd-person follow behind Ajire, `PerspectiveCamera`, FOV 50, distance ∼9m behind, ∼5m above, pitch ~ -20 degrees.
- Do NOT make camera look straight up. Do NOT make camera go inside cloud. Do NOT change FOV for the cloud.
- The cloud is just in the sky above, visible when player looks up naturally during gameplay, and visible in the background from normal gameplay angle. That is it.

*6. PLACEMENT IN LOOTLINE:*
- Cloud sits at Y = 80-100, above village, scale to cover village + edges.
- It must NOT block gameplay view. It must NOT cover the whole screen. It is background sky, not a ceiling that traps the camera.
- It must NOT cast a black shadow that makes gameplay unreadable. Keep gameplay readable — red-black light, but player, houses, and Line must still be clearly visible.

*7. TRANSITION:*
- Line broken -> Golden sky fades OUT over 2s, Dark Evil Cloud fades IN over 2s, warm lights fade to 0, red-black lights fade in.
- Line restored -> Reverse. Cloud dissolves, red fades, golden returns. No instant cut.

*VERIFICATION:*
Before you finish, show me:
1. Screenshot from NORMAL Lootline gameplay camera — prove camera did NOT change, cloud is in sky background, gameplay still readable.
2. Screenshot of cloud material code — prove `flatShading: false`, PBR maps used.
3. List of light hex codes — prove NO warm colors, only red + black.
4. Video / GIF of one full surge cycle — prove red power builds and flashes.

Do NOT start coding until you confirm: "I understand — video is only a feeling reference for a dark evil cloud. I will NOT copy its camera or composition. I will build a Lootline evil cloud, keep Lootline camera, and use red + black light only."
