// Sound (BRIEF §10 prompt C, §12b). Music: the owner's six ElevenLabs tracks (art/music/README.md), streamed and
// cross-faded by state. Effects are made in WebAudio at run time (no files): the pistol, reload clicks, the dagger,
// hits and deaths, the Line binding and mending, the Whisperer's orb, Thread pickups, the heartbeat, and the world
// low-pass that closes from 20 kHz toward 450 Hz near death. Voices are files: Ajire's cry when he is hit (owner, 15 Dec:
// "When my operator is hit with the orb let him (ajire) make a sound"), six takes from "15 vocal male
// strain/hurt/pain/jump sounds" by qubodup (CC0, CREDITS.md), trimmed and levelled, on their own volume (Voice).
export type Track = "menu" | "explore" | "battle" | "victory" | "defeat" | null;

const FILES: Record<Exclude<Track, null>, string> = {
  menu: "./assets/music/menu.m4a", explore: "./assets/music/explore.m4a", battle: "./assets/music/battle.m4a",
  victory: "./assets/music/victory.m4a", defeat: "./assets/music/defeat.m4a",
};

const VOICES = { hurt: [1, 2, 3, 4, 5, 6].map((i) => `./assets/sfx/voice/ajire_hurt_${i}.m4a`) };

export function createAudio() {
  let ctx: AudioContext | null = null;
  let hostMuted = false;
  let master: GainNode, musicBus: GainNode, sfxBus: GainNode, voiceBus: GainNode, lowpass: BiquadFilterNode, noise: AudioBuffer;
  const voices: Record<keyof typeof VOICES, AudioBuffer[]> = { hurt: [] };
  let lastVoice = -1;
  const vol = { music: 0.6, sfx: 0.8, voice: 0.9 };
  const tracks = new Map<string, { el: HTMLAudioElement; gain: GainNode }>();
  let current: Track = null, wanted: Track = null;

  const init = () => {
    if (ctx) { if (ctx.state === "suspended") void ctx.resume(); return; }
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = hostMuted ? 0 : 1; master.connect(ctx.destination);
    lowpass = ctx.createBiquadFilter(); lowpass.type = "lowpass"; lowpass.frequency.value = 20000; lowpass.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = vol.music; musicBus.connect(lowpass);
    sfxBus = ctx.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(lowpass);
    voiceBus = ctx.createGain(); voiceBus.gain.value = vol.voice; voiceBus.connect(lowpass);
    // Voice takes: small files, decoded once at unlock (before any fight can start).
    const c = ctx;
    for (const [k, urls] of Object.entries(VOICES) as Array<[keyof typeof VOICES, string[]]>)
      for (const u of urls) void fetch(u).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).then((buf) => voices[k].push(buf)).catch(() => {});
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (wanted) play(wanted);
  };

  const env = (g: GainNode, t: number, a: number, peak: number, dcy: number) => {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy);
  };
  const tone = (type: OscillatorType, f0: number, f1: number, dur: number, peak: number, at = 0, dest?: AudioNode) => {
    if (!ctx) return;
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    env(g, t, 0.004, peak, dur); o.connect(g); g.connect(dest ?? sfxBus); o.start(t); o.stop(t + dur + 0.05);
  };
  const hiss = (fType: BiquadFilterType, f: number, q: number, dur: number, peak: number, at = 0, sweepTo?: number, pan = 0) => {
    if (!ctx) return;
    const t = ctx.currentTime + at, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; fl.type = fType; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (sweepTo) fl.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    env(g, t, 0.003, peak, dur);
    let out: AudioNode = g;
    if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    s.connect(fl); fl.connect(g); out.connect(sfxBus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    void out;
  };

  const play = (t: Track) => {
    wanted = t;
    if (!ctx || t === current) return;
    const now = ctx.currentTime;
    for (const [name, tr] of tracks) if (name !== t) { tr.gain.gain.cancelScheduledValues(now); tr.gain.gain.setTargetAtTime(0, now, 0.6); setTimeout(() => { if (current !== name) tr.el.pause(); }, 3000); }
    current = t;
    if (!t) return;
    let tr = tracks.get(t);
    if (!tr) {
      const el = new Audio(FILES[t]);
      el.loop = t !== "victory" && t !== "defeat"; el.preload = "auto"; el.crossOrigin = "anonymous";
      const src = ctx.createMediaElementSource(el), gain = ctx.createGain();
      gain.gain.value = 0; src.connect(gain); gain.connect(musicBus);
      tr = { el, gain }; tracks.set(t, tr);
    }
    if (t === "victory" || t === "defeat") tr.el.currentTime = 0;
    void tr.el.play().catch(() => {});
    tr.gain.gain.cancelScheduledValues(now); tr.gain.gain.setTargetAtTime(1, now, 0.8);
  };

  return {
    /** Call from a user gesture (the boot screen's click). */
    unlock: init,
    music: play,
    get track() { return current; },
    /** The page's mute (OpenGame): silence everything, and back. */
    setMuted(m: boolean) { hostMuted = m; if (ctx) master.gain.value = m ? 0 : 1; },
    setVolumes(v: { music: number; sfx: number; voice: number }) {
      Object.assign(vol, v);
      if (ctx) { musicBus.gain.value = v.music; sfxBus.gain.value = v.sfx; voiceBus.gain.value = v.voice; }
    },
    /** 0 (healthy) .. 1 (near death): the world closes to a muffled 450 Hz. */
    setMuffle(k: number) { if (ctx) lowpass.frequency.setTargetAtTime(20000 * Math.pow(450 / 20000, Math.min(1, Math.max(0, k))), ctx.currentTime, 0.15); },
    shot() { hiss("bandpass", 1800, 0.9, 0.16, 0.9); hiss("lowpass", 900, 0.7, 0.32, 0.6); tone("sine", 140, 45, 0.18, 0.9); tone("square", 2400, 600, 0.03, 0.08); },
    dry() { tone("square", 2200, 1800, 0.02, 0.12); },
    reload() { tone("square", 1300, 900, 0.03, 0.12, 0.05); hiss("highpass", 3000, 1, 0.05, 0.25, 0.35); tone("square", 900, 700, 0.04, 0.18, 0.9); tone("square", 1600, 1200, 0.03, 0.15, 1.05); },
    swish() { hiss("bandpass", 600, 1.4, 0.22, 0.5, 0, 3200); },
    hitEnemy(head: boolean) { tone("sine", head ? 900 : 300, head ? 500 : 120, 0.08, 0.35); hiss("bandpass", 900, 1, 0.07, 0.3); },
    enemyDeath() { tone("sawtooth", 160, 40, 0.6, 0.25); hiss("lowpass", 500, 0.8, 0.7, 0.45, 0, 120); tone("sine", 620, 1240, 0.35, 0.12, 0.1); },
    hurt(pan = 0) { tone("sine", 90, 40, 0.22, 1.0); hiss("lowpass", 700, 1.2, 0.25, 0.7, 0, 200, pan); },
    /** Griot's radio (BRIEF §9: "subtitles with a soft radio-style tone" until her voice exists): a soft click, a quiet
     *  band of static under the line, a click at its end. */
    radio(dur = 3) {
      tone("square", 1900, 1500, 0.02, 0.05);
      hiss("bandpass", 1600, 2.2, Math.max(0.3, dur), 0.035, 0.02);
      tone("square", 1500, 1200, 0.02, 0.04, Math.max(0.3, dur));
    },
    /** Thunder from the evil cloud's strike: a crack, then a long low roll (delay: the sound's travel time, s). The
     *  Nyati's own thunder (thunder()) stays as it was. */
    cloudThunder(delay = 0.3, k = 1) {
      hiss("bandpass", 900, 0.8, 0.18, 0.5 * k, delay, 300);
      hiss("lowpass", 160, 0.7, 2.6, 0.9 * k, delay + 0.05, 60);
      tone("sine", 55, 32, 2.2, 0.45 * k, delay + 0.08);
    },
    /** Ajire cries out: a random take (never the same twice running), pitched a touch up or down. */
    hurtVoice() {
      const bank = voices.hurt;
      if (!ctx || !bank.length) return;
      let i = Math.floor(Math.random() * bank.length);
      if (bank.length > 1 && i === lastVoice) i = (i + 1) % bank.length;
      lastVoice = i;
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = bank[i]; s.playbackRate.value = 0.95 + Math.random() * 0.1; g.gain.value = 0.9;
      s.connect(g); g.connect(voiceBus); s.start();
    },
    heartbeat(k: number) { tone("sine", 60, 38, 0.12, 0.6 * k); tone("sine", 55, 36, 0.11, 0.45 * k, 0.17); },
    bind() { [523, 659, 784, 1046].forEach((f, i) => tone("sine", f, f, 0.9, 0.12, i * 0.07)); hiss("highpass", 5000, 0.7, 0.5, 0.06); },
    mendTick() { tone("triangle", 700 + Math.random() * 200, 500, 0.06, 0.08); },
    cut() { hiss("bandpass", 2500, 2, 0.12, 0.7); tone("sawtooth", 400, 60, 0.3, 0.3); },
    orbCharge() { tone("sine", 180, 720, 1.9, 0.12); tone("triangle", 90, 360, 1.9, 0.08); },
    orbFire() { tone("sawtooth", 900, 160, 0.4, 0.2); hiss("bandpass", 1200, 3, 0.3, 0.2); },
    pickup() { tone("sine", 1320, 1760, 0.18, 0.12); tone("sine", 1980, 2640, 0.14, 0.06, 0.05); },
    ui() { tone("triangle", 880, 660, 0.05, 0.06); },
    spawn() { tone("sawtooth", 70, 140, 0.9, 0.12); hiss("lowpass", 300, 1, 0.9, 0.3, 0, 900); },
    knot() { [392, 494, 587, 784].forEach((f, i) => tone("sine", f, f, 1.6, 0.14, i * 0.12)); tone("sine", 98, 98, 1.8, 0.25); },
    // ---- Phase 2 ----
    /** Underground crying when a knot breaks or a family is lost (filtered voices, wavering). k: loudness. */
    crying(k = 1) {
      for (let i = 0; i < 4; i++) { const f = 300 + Math.random() * 180; tone("sine", f, f * 0.82, 1.4 + Math.random(), 0.035 * k, i * 0.35); tone("triangle", f * 1.5, f * 1.2, 1.2, 0.015 * k, i * 0.35 + 0.1); }
      hiss("bandpass", 650, 5, 3.0, 0.07 * k, 0, 380);
    },
    /** A guard summoned: a chord in the element's register. */
    summon(el: number) { const base = [330, 196, 262, 147, 392][el] ?? 262; [1, 1.26, 1.5, 2].forEach((m, i) => tone("sine", base * m, base * m, 1.2, 0.09, i * 0.06)); hiss("highpass", 4000, 0.8, 0.6, 0.06); },
    /** A Mythic Burst. */
    burst() { tone("sine", 75, 30, 1.3, 0.55); hiss("lowpass", 1400, 0.7, 1.0, 0.35, 0, 200); tone("triangle", 660, 990, 0.5, 0.06, 0.05); },
    thunder() { hiss("lowpass", 900, 0.8, 1.4, 0.6, 0, 120); tone("sawtooth", 60, 30, 0.9, 0.2); },
    /** Sabotage: the dagger into stone, the glyphs dying. */
    sabotage() { tone("sawtooth", 140, 40, 0.9, 0.3); hiss("lowpass", 500, 1, 1.0, 0.5, 0, 90); [880, 660, 440].forEach((f, i) => tone("triangle", f, f * 0.7, 0.4, 0.05, 0.2 + i * 0.12)); },
    /** A Soul Thief has a soul-piece. */
    alarm() { [0, 0.22, 0.44].forEach((d) => tone("square", 760, 560, 0.16, 0.06, d)); },
    /** Majan's false whisper. */
    whisper() { tone("sine", 520, 290, 1.4, 0.05); hiss("bandpass", 2600, 9, 1.2, 0.05, 0, 1400); },
    /** The starving Line: a low unease. */
    starve() { tone("sine", 52, 46, 2.6, 0.18); hiss("lowpass", 220, 1, 2.6, 0.12); },
    /** An obelisk rises. */
    rumble() { hiss("lowpass", 140, 1, 3.0, 0.7, 0, 60); tone("sine", 40, 32, 3.0, 0.3); },
  };
}
export type GameAudio = ReturnType<typeof createAudio>;
