// Masters the film's sound effects (ElevenLabs Sound Effects v3, generated 16 Dec for the owner's "sound effects to
// every scene … well designed … low-ends and high-ends, equalized, compressed"): each raw take in work/sfx_raw is
// high-passed under its own low end, trimmed of silence, cut to length, loudness-normalised to its place in the mix
// (EBU R128, true peak −2 dBTP), faded out and encoded to AAC in public/assets/sfx/film/<id>.m4a.
//   node tools/master_sfx.mjs
import fs from "fs";
import { execFileSync } from "child_process";
import ffmpeg from "ffmpeg-static";

const RAW = "work/sfx_raw/", OUT = "public/assets/sfx/film/";
fs.mkdirSync(OUT, { recursive: true });
// id: [target LUFS, max seconds, high-pass Hz, stereo]
const SPEC = {
  room: [-30, 24, 40, true], wind: [-24, 8, 40, true], breath: [-26, 6, 80, false], heartbeat: [-20, 3, 25, false],
  gasp: [-19, 2.2, 90, false], cloth: [-25, 2.5, 120, false], step: [-24, 0.9, 60, false], gun: [-21, 2.5, 60, false],
  paper: [-24, 2.0, 150, false], unfold: [-23, 3.5, 150, false], scrape: [-22, 3.0, 50, false], creak: [-22, 3.5, 60, false],
  shimmer: [-24, 4.0, 200, true], ring: [-21, 2.5, 200, false], thud: [-20, 1.5, 40, false], sheath: [-22, 2.0, 120, false],
  rise: [-19, 3.4, 30, true], flash: [-16, 4.0, 25, true], wings: [-21, 3.5, 80, true], curtain: [-23, 2.5, 100, false],
};
for (const [id, [lufs, max, hp, stereo]] of Object.entries(SPEC)) {
  const src = `${RAW}${id}.mp3`;
  if (!fs.existsSync(src)) { console.log(`skip ${id}: no raw take`); continue; }
  const fade = Math.min(0.25, max * 0.15);
  const af = [
    `highpass=f=${hp}`,
    "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.02",
    `atrim=0:${max}`,
    `loudnorm=I=${lufs}:TP=-2:LRA=11`,
    "alimiter=limit=0.79:level=false",
    `afade=t=out:st=${Math.max(0, max - fade)}:d=${fade}`,
  ].join(",");
  execFileSync(ffmpeg, ["-y", "-hide_banner", "-loglevel", "error", "-i", src, "-af", af, "-ar", "44100", "-ac", stereo ? "2" : "1", "-c:a", "aac", "-b:a", stereo ? "128k" : "96k", `${OUT}${id}.m4a`]);
  console.log(`${id.padEnd(9)} ${(fs.statSync(`${OUT}${id}.m4a`).size / 1024).toFixed(0).padStart(4)} KB`);
}
