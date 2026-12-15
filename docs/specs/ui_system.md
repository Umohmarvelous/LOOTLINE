# Unified UI system (owner's prompt, 15 Dec 2026)

**When:** the world-refining build, the last phase. The owner: "Add this hud ui elements design for every ui elements in
this game in the world refining build (the last phase/build)." Not to be built before then.

**Applies to:** every UI element in Lootline (menus, HUD, modals, dialogs, buttons, trackers, tooltips, inventory and
skill panels, prompts, toasts, subtitles, the load screen).

**Standing HUD decisions already made (15 Dec), to keep when this system is applied:** the status frame sits at the
bottom centre without a portrait and smaller; no compass; the minimap is a small square with no outline; the arrows
are glyph designs that do not glow.

The owner's prompt, word for word:

“Unify and upgrade ALL UI elements across Lootline—modals, dialog boxes, buttons, quest trackers, tooltips, inventory/skill slots, toast notifications, and keybind prompts—so they share one cohesive dark-fantasy RPG look and feel that matches our existing top-left ornate unit frame.

### 1. VISUAL & ART DIRECTION REFERENCES
Draw inspiration from our existing ornate top-left HUD unit frame and these AAA dark-fantasy RPG interfaces, leaning **heavily on The Witcher 3: Wild Hunt**:
- **Primary Reference — The Witcher 3: Wild Hunt (70% weight):** Dark obsidian-charcoal translucent panels (`rgba(10, 10, 14, 0.92)` with subtle backdrop blur), double hairline tarnished-gold borders (`#9C7C3C` outer, `#4D3D1F` inner), tapered horizontal dividers with a glowing center diamond, clean condensed uppercase lists, and zero visual clutter.
- **Secondary Accents — Baldur's Gate 3, Dragon Age: Inquisition & Black Myth: Wukong (30% weight):** 45-degree rotated metallic gold diamond rivets at panel corners, recessed dark-iron inventory/skill sockets, subtle filigree corner brackets, and crimson-tinted danger/Evil-State variants (`#9E1B1B` / `#FF2222`).

---

### 2. EXACT TYPOGRAPHY SYSTEM (THE WITCHER 3 FONT STACK)
Apply *The Witcher 3*'s signature two-font pairing across the entire UI:
1. **Titles, Modal Headers, Quest Names & Chapter Banners (replaces Mason Serif):**
   - Load and apply **`Cinzel`** (SemiBold 600 & Bold 700), uppercase, wide letter-spacing (`0.12em`–`0.16em`), warm tarnished-gold fill (`#E5C168`) with a crisp dark drop-shadow (`0 2px 6px rgba(0, 0, 0, 0.9)`).
2. **Buttons, Body Text, Stats, Tooltips, Lists & Keybinds (replaces PF DIN Text Condensed Pro):**
   - Load and apply **`Barlow Condensed`** (weights 400, 500, 600, 700), uppercase with `0.08em`–`0.12em` letter-spacing for buttons, tabs, and labels; clean sentence-case with `0.03em` spacing for readable descriptions.
   - Use `font-variant-numeric: tabular-nums` on all counters, timers, damage numbers, and currency values so numbers never jitter when updating.

---

### 3. SCROLL-UNFURLING MODAL ANIMATIONS & UI VFX
Every UI interaction must feel tactile, weighty, and magical—never instant or flat:

1. **Modal & Panel "Ancient Scroll" Opening / Closing Effect:**
   - **Scroll Rollers / Caps:** Give modals top and bottom metallic-gold/dark-wood horizontal scroll bars (with diamond end-caps) that act as physical anchors.
   - **Unfurl Animation (`320ms–420ms` cubic-bezier):** When a modal opens, it unfurls vertically from the center (or unrolls smoothly from the top scroll bar downward via `clip-path` / `scaleY` + subtle vertical overshoot), while the parchment/obsidian body reveals smoothly without stretching text.
   - **Opening VFX:**
     - A golden light-sweep shimmer races across the top and bottom gold borders right as the scroll locks open.
     - Subtle floating golden dust motes / ember sparks drift gently behind or along the edges of open modals (lightweight CSS/Canvas particles—zero FPS drop).
     - Darkened backdrop vignette fades in smoothly (`rgba(4, 4, 6, 0.72)`) to focus attention.
   - **Closing Animation (`220ms`):** Rolls back up cleanly into the scroll bar and fades out.

2. **Button Hover, Press & Click VFX:**
   - **Hover State:** Tarnished gold border ignites to bright gold (`#E5C168`), a soft radial warm-gold inner glow expands from the center, and small corner diamond nodes light up.
   - **Click / Active VFX:**
     - Tactile physical press (`translateY(1px)` + micro-scale `0.98`).
     - **Ripple / Shockwave Flash:** Clicking triggers an expanding golden (or crimson for danger/Evil-State buttons) diamond/radial light burst from the click point plus a quick metallic glint sweep across the button surface.
     - **Micro-Sparks:** Emit 4–6 tiny CSS/particle gold sparks from the button edges on click that fade out in `300ms`.

3. **Quest Tracker, Notifications & Slot VFX:**
   - **Quest Updates / Toast Banners:** Slide in from the side with a horizontal gold light-flare line that expands outward from a central glowing diamond, followed by the `Cinzel` header fading in.
   - **Inventory / Skill Slots:** Hovering illuminates gold corner brackets; selecting/equipping triggers a brief circular/diamond rune pulse around the socket.
   - **Evil State / Shifted State Reactivity:** When Lootline enters the Shifted/Evil State, subtly shift UI border accents and click-burst VFX from warm gold (`#E5C168`) to blood/ember crimson (`#FF2222` / `#8A1C1C`) while keeping all text sharp and readable.

---

### 4. SCOPE & IMPLEMENTATION RULES
1. **Audit & Replace Existing UI:** Scan the project for all existing modals, popups, buttons, menus, quest trackers, tooltips, and prompts, and refactor them to use this unified CSS/component system.
2. **Performance Guardrails:** Keep all animations GPU-accelerated (`transform`, `opacity`, `clip-path`, `background-position`) so Three.js gameplay stays locked at 60 FPS. Clean up any click spark DOM nodes immediately after their animation finishes.
3. **Preserve All Logic:** Keep all existing button click handlers, modal state triggers, keyboard shortcuts, and game state bindings 100% intact.

Proceed to inspect the existing UI files in Lootline and apply this unified Witcher 3–inspired dark-fantasy UI system across the entire project.
“
