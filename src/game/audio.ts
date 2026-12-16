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

// The explore music is a playlist (owner, Phase 4: "shuffle the music I chose"): the two explore tracks play each to
// its end, then the other, starting from a random one. The heavy-drum battle track is suspended for now.
const PLAYLIST = ["./assets/music/explore.m4a", "./assets/music/explore2.m4a"];
// Music sits under voices and effects (owner: "music too loud and not mixed"): the slider's value times this trim.
const MUSIC_TRIM = 0.62;

const GUN = { shot: "./assets/sfx/gun/gun-lmg.m4a", far: "./assets/sfx/gun/gun-lmg-far.m4a", reload: "./assets/sfx/gun/reload-rifle.m4a" };
const VOICES = { hurt: [2, 3, 4, 5, 6].map((i) => `./assets/sfx/voice/ajire_hurt_${i}.m4a`) };

export function createAudio() {
  let ctx: AudioContext | null = null;
  let hostMuted = false;
  let master: GainNode, musicBus: GainNode, sfxBus: GainNode, voiceBus: GainNode, lowpass: BiquadFilterNode, noise: AudioBuffer;
  const voices: Record<keyof typeof VOICES, AudioBuffer[]> = { hurt: [] };
  let lastVoice = -1;
  const vol = { music: 0.6, sfx: 0.8, voice: 0.9 };
  const tracks = new Map<string, { el: HTMLAudioElement; gain: GainNode }>();
  let current: Track = null, wanted: Track = null;
  const pending: string[] = [];
  let amb: { fire: GainNode; crickets: GainNode } | null = null, ambWanted: "hut" | "outside" | null = null, ambMode: "hut" | "outside" | null | undefined;

  const init = () => {
    if (ctx) { if (ctx.state === "suspended") void ctx.resume(); return; }
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = hostMuted ? 0 : 1;
    // Mastering (Phase 4, owner: "perfectly equalized, compressed"): a gentle bus compressor, then a fast limiter
    // with its ceiling just under full scale, so loud moments never clip and quiet ones are not lost.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.08;
    master.connect(comp); comp.connect(lim); lim.connect(ctx.destination);
    lowpass = ctx.createBiquadFilter(); lowpass.type = "lowpass"; lowpass.frequency.value = 20000; lowpass.connect(master);
    // Music EQ: a little less low end (the drums' boom under footsteps and shots) and a dip in the speech band, so a
    // voice line or a cue sits on top of the music instead of fighting it.
    const lowCut = ctx.createBiquadFilter(); lowCut.type = "lowshelf"; lowCut.frequency.value = 140; lowCut.gain.value = -3;
    const vocalDip = ctx.createBiquadFilter(); vocalDip.type = "peaking"; vocalDip.frequency.value = 2400; vocalDip.Q.value = 0.8; vocalDip.gain.value = -3.5;
    lowCut.connect(vocalDip); vocalDip.connect(lowpass);
    musicBus = ctx.createGain(); musicBus.gain.value = vol.music * MUSIC_TRIM; musicBus.connect(lowCut);
    sfxBus = ctx.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(lowpass);
    voiceBus = ctx.createGain(); voiceBus.gain.value = vol.voice; voiceBus.connect(lowpass);
    // Voice takes: small files, decoded once at unlock (before any fight can start).
    const c = ctx;
    for (const [k, urls] of Object.entries(VOICES) as Array<[keyof typeof VOICES, string[]]>)
      for (const u of urls) void fetch(u).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).then((buf) => voices[k].push(buf)).catch(() => {});
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (wanted) play(wanted);
    for (const u of Object.values(GUN)) void load(u);
    for (const u of pending.splice(0)) void load(u); // the film's lines and Griot's, asked for before the first click
    if (ambWanted) setTimeout(() => api.ambience(ambWanted), 0);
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

  // ---- files: film sound cues (./assets/sfx/film/<id>.m4a) and spoken lines (./assets/vo/<id>.m4a) ----
  const bufs = new Map<string, AudioBuffer | null>(), loading = new Map<string, Promise<AudioBuffer | null>>();
  const load = (url: string): Promise<AudioBuffer | null> => {
    if (bufs.has(url)) return Promise.resolve(bufs.get(url)!);
    if (!ctx) return Promise.resolve(null);
    let pr = loading.get(url);
    if (!pr) {
      const c = ctx;
      pr = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((b) => c.decodeAudioData(b)).catch(() => null)
        .then((b) => { bufs.set(url, b); loading.delete(url); return b; });
      loading.set(url, pr);
    }
    return pr;
  };
  let duck: GainNode | null = null;
  const playBuf = (b: AudioBuffer, bus: GainNode, gain = 1, pan = 0, rate = 1) => {
    if (!ctx) return null;
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; src.playbackRate.value = rate; g.gain.value = gain;
    let out: AudioNode = g;
    if (pan) { const pn = ctx.createStereoPanner(); pn.pan.value = pan; g.connect(pn); out = pn; }
    src.connect(g); out.connect(bus); src.start(); return src;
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
      const list = t === "explore" ? PLAYLIST : null;
      let at = list ? Math.floor(Math.random() * list.length) : 0;
      const el = new Audio(list ? list[at] : FILES[t]);
      el.loop = !list && t !== "victory" && t !== "defeat"; el.preload = "auto"; el.crossOrigin = "anonymous";
      if (list) el.addEventListener("ended", () => { at = (at + 1) % list.length; el.src = list[at]; if (current === t) void el.play().catch(() => {}); });
      const src = ctx.createMediaElementSource(el), gain = ctx.createGain();
      gain.gain.value = 0; src.connect(gain); gain.connect(musicBus);
      tr = { el, gain }; tracks.set(t, tr);
    }
    if (t === "victory" || t === "defeat") tr.el.currentTime = 0;
    void tr.el.play().catch(() => {});
    tr.gain.gain.cancelScheduledValues(now); tr.gain.gain.setTargetAtTime(1, now, 0.8);
  };

  const api = {
    /** Call from a user gesture (the boot screen's click). */
    unlock: init,
    music: play,
    get track() { return current; },
    /** Fetch and decode sound files ahead of use (the film's cues and lines). */
    preload(urls: string[]) { if (!ctx) { pending.push(...urls); return Promise.resolve([]); } return Promise.all(urls.map(load)); },
    /** True once every url given has been fetched and decoded (or found missing). */
    ready(urls: string[]) { return urls.every((u) => bufs.has(u)); },
    /**
     * A film or game sound cue by id: ./assets/sfx/film/<id>.m4a when it exists (ElevenLabs sound effects), else the
     * synthesized stand-in given. gain and pan place it in the mix.
     */
    cue(id: string, o: { gain?: number; pan?: number; rate?: number; fallback?: () => void } = {}) {
      const url = `./assets/sfx/film/${id}.m4a`;
      const b = bufs.get(url);
      if (b) { playBuf(b, sfxBus, o.gain ?? 1, o.pan ?? 0, o.rate ?? 1); return; }
      if (b === undefined) void load(url).then((nb) => { if (!nb) o.fallback?.(); else playBuf(nb, sfxBus, o.gain ?? 1, o.pan ?? 0, o.rate ?? 1); });
      else o.fallback?.();
    },
    /** A spoken line (./assets/vo/<id>.m4a): returns its length in seconds, 0 if there is no file yet. Music ducks under it. */
    voice(id: string): number {
      const url = `./assets/vo/${id}.m4a`, b = bufs.get(url);
      if (!b || !ctx) { if (b === undefined) void load(url); return 0; }
      playBuf(b, voiceBus, 1);
      const now = ctx.currentTime;
      musicBus.gain.cancelScheduledValues(now); musicBus.gain.setTargetAtTime(vol.music * MUSIC_TRIM * 0.35, now, 0.08); musicBus.gain.setTargetAtTime(vol.music * MUSIC_TRIM, now + b.duration, 0.6);
      void duck;
      return b.duration;
    },
    /** A loaded line's length in seconds (0 if it has no file). */
    voiceLen(id: string): number { return bufs.get(`./assets/vo/${id}.m4a`)?.duration ?? 0; },
    /** Synthesized stand-ins for the film's cues until their recorded files exist. */
    synth(id: string) {
      switch (id) {
        case "step": case "_tap": hiss("lowpass", 380, 0.9, 0.09, 0.35); tone("sine", 95, 60, 0.07, 0.25); break;
        case "breath": hiss("bandpass", 900, 0.8, 1.6, 0.05, 0, 500); hiss("bandpass", 700, 0.8, 2.0, 0.04, 2.0, 420); break;
        case "heartbeat": tone("sine", 60, 38, 0.12, 0.5); tone("sine", 55, 36, 0.11, 0.38, 0.17); tone("sine", 60, 38, 0.12, 0.4, 1.1); tone("sine", 55, 36, 0.11, 0.3, 1.27); break;
        case "gasp": hiss("bandpass", 1300, 1.2, 0.55, 0.22, 0, 2600); break;
        case "cloth": hiss("bandpass", 2200, 0.7, 0.6, 0.06, 0, 1100); break;
        case "_click": case "gun": case "sheath": tone("square", 1400, 900, 0.03, 0.08); tone("square", 900, 600, 0.04, 0.07, 0.07); break;
        case "_paper": case "paper": case "unfold": hiss("highpass", 3500, 0.7, 0.35, 0.08); hiss("bandpass", 2400, 1.5, 0.25, 0.06, 0.3); break;
        case "_ring": case "ring": [1760, 2640, 3520].forEach((f, i) => tone("sine", f, f * 0.995, 1.8 - i * 0.4, 0.06 / (i + 1))); break;
        case "scrape": hiss("bandpass", 600, 2.5, 1.4, 0.12, 0, 380); break;
        case "creak": tone("sawtooth", 180, 120, 1.5, 0.05); hiss("bandpass", 900, 6, 1.5, 0.04); break;
        case "thud": tone("sine", 90, 45, 0.25, 0.5); hiss("lowpass", 400, 1, 0.2, 0.3); break;
        case "shimmer": [1320, 1760, 2200, 2640].forEach((f, i) => tone("sine", f, f * 1.01, 2.0, 0.025, i * 0.15)); break;
        case "rise": tone("sine", 110, 440, 2.6, 0.15); tone("triangle", 220, 880, 2.6, 0.08); hiss("highpass", 3000, 0.7, 2.6, 0.08, 0, 9000); break;
        case "flash": tone("sine", 70, 30, 1.6, 0.6); hiss("lowpass", 2600, 0.7, 1.2, 0.5, 0, 300); [660, 990, 1320].forEach((f, i) => tone("sine", f, f, 1.4, 0.06, i * 0.05)); break;
        case "wings": for (let i = 0; i < 5; i++) hiss("bandpass", 500, 1.2, 0.12, 0.18 - i * 0.025, i * 0.16, 250); break;
        case "curtain": hiss("bandpass", 1800, 0.6, 0.8, 0.12, 0, 600); break;
        case "wind": hiss("lowpass", 700, 0.7, 4.0, 0.12, 0, 300); break;
        case "room": hiss("lowpass", 500, 0.7, 12, 0.03); break;
      }
    },
    /**
     * The night's beds (owner, 16 Dec: "I do not hear fire… I do not hear crickets"): a crackling fire and crickets,
     * made once as 6 s loops. "hut": the hearth close, crickets through the walls; "outside": crickets all round and
     * the torches faint; null: off.
     */
    ambience(mode: "hut" | "outside" | null) {
      if (!ctx) { ambWanted = mode; return; }
      if (amb && mode === ambMode) return;
      ambMode = mode;
      if (!amb) {
        const c = ctx, sr = c.sampleRate, n = sr * 6;
        const fire = c.createBuffer(2, n, sr), cr = c.createBuffer(2, n, sr);
        for (let ch = 0; ch < 2; ch++) {
          const f = fire.getChannelData(ch); let b = 0;
          for (let i = 0; i < n; i++) { b = b * 0.985 + (Math.random() * 2 - 1) * 0.015; f[i] = b * 3.2 + (Math.random() * 2 - 1) * 0.012; }
          for (let k = 0; k < 140; k++) { // crackles and pops
            const at = Math.floor(Math.random() * (n - 2000)), len = 60 + Math.floor(Math.random() * 900), amp = 0.12 + Math.random() * Math.random() * 0.6;
            for (let j = 0; j < len; j++) f[at + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / (len * 0.18));
          }
          const q = cr.getChannelData(ch);
          for (let v = 0; v < 3; v++) { // three crickets, each its own pitch and pulse rate, spread across the field
            const hz = 4300 + v * 420 + ch * 30, rate = 0.42 + v * 0.13, pan = (v - 1) * 0.7, g = (ch === 0 ? 1 - pan * 0.5 : 1 + pan * 0.5) * 0.06;
            for (let t0 = Math.random() * rate; t0 < 5.9; t0 += rate * (0.9 + Math.random() * 0.2)) {
              if (Math.random() < 0.12) continue;
              for (let pu = 0; pu < 3; pu++) { const s0 = Math.floor((t0 + pu * 0.032) * sr), L = Math.floor(0.018 * sr);
                for (let j = 0; j < L && s0 + j < n; j++) q[s0 + j] += Math.sin(2 * Math.PI * hz * j / sr) * Math.sin(Math.PI * j / L) * g; }
            }
          }
        }
        const mk = (buf: AudioBuffer, lp: number) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; s.loop = true; fl.type = "lowpass"; fl.frequency.value = lp; g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(sfxBus); s.start(); return g; };
        amb = { fire: mk(fire, 5200), crickets: mk(cr, 9000) };
      }
      const t = ctx.currentTime, lv = mode === "hut" ? [0.55, 0.18] : mode === "outside" ? [0.06, 0.32] : [0, 0];
      amb.fire.gain.setTargetAtTime(lv[0], t, 0.8); amb.crickets.gain.setTargetAtTime(lv[1], t, 1.2);
    },
    /** The page's mute (OpenGame): silence everything, and back. */
    setMuted(m: boolean) { hostMuted = m; if (ctx) master.gain.value = m ? 0 : 1; },
    setVolumes(v: { music: number; sfx: number; voice: number }) {
      Object.assign(vol, v);
      if (ctx) { musicBus.gain.value = v.music * MUSIC_TRIM; sfxBus.gain.value = v.sfx; voiceBus.gain.value = v.voice; }
    },
    /** 0 (healthy) .. 1 (near death): the world closes to a muffled 450 Hz. */
    setMuffle(k: number) { if (ctx) lowpass.frequency.setTargetAtTime(20000 * Math.pow(450 / 20000, Math.min(1, Math.max(0, k))), ctx.currentTime, 0.15); },
    /** The machine gun (owner, 16 Dec: the old LootLine LMG and its sound): the old game's shot, levelled, a touch of
     *  its far tail behind it, each round pitched a hair apart so the burst never sounds like one sample looping. */
    shot() {
      const b = bufs.get(GUN.shot), far = bufs.get(GUN.far);
      if (b) { playBuf(b, sfxBus, 0.55, 0, 0.96 + Math.random() * 0.08); if (far && Math.random() < 0.5) playBuf(far, sfxBus, 0.16, 0, 1); return; }
      if (b === undefined) { void load(GUN.shot); void load(GUN.far); void load(GUN.reload); }
      hiss("bandpass", 1800, 0.9, 0.16, 0.9); hiss("lowpass", 900, 0.7, 0.32, 0.6); tone("sine", 140, 45, 0.18, 0.9); tone("square", 2400, 600, 0.03, 0.08);
    },
    dry() { tone("square", 2200, 1800, 0.02, 0.12); },
    reload() { const rb = bufs.get(GUN.reload); if (rb) { playBuf(rb, sfxBus, 0.8); return; } tone("square", 1300, 900, 0.03, 0.12, 0.05); hiss("highpass", 3000, 1, 0.05, 0.25, 0.35); tone("square", 900, 700, 0.04, 0.18, 0.9); tone("square", 1600, 1200, 0.03, 0.15, 1.05); },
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
  return api;
}
export type GameAudio = ReturnType<typeof createAudio>;
