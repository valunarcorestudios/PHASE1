#!/usr/bin/env node
// Remove dead air, reframe to 1080x1920 at 30 fps, and level the voice.
// Usage: node cut-silence.mjs raw.mp4 clean.mp4 [--noise -35] [--min 0.6] [--pad 0.12] [--fit crop|pad]
import { spawnSync } from "node:child_process";
import { existsSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const { values: o, positionals: [input, output] } = parseArgs({
  // "--noise -35" looks like two flags to parseArgs, so join it first.
  args: process.argv.slice(2).join("\0").replace(/--noise\0-/g, "--noise=-").split("\0").filter(Boolean),
  allowPositionals: true,
  options: {
    noise: { type: "string", default: "-35" },
    min: { type: "string", default: "0.6" },
    pad: { type: "string", default: "0.12" },
    fit: { type: "string", default: "crop" },
  },
});
const die = (m) => { console.error(`Error: ${m}`); process.exit(1); };
if (!input || !output) die("usage: cut-silence.mjs raw.mp4 clean.mp4 [options]");
if (!existsSync(input)) die(`file not found: ${input}`);
if (resolve(input) === resolve(output)) die("output must differ from input; the raw file is never overwritten");
if (!["crop", "pad"].includes(o.fit)) die("--fit must be crop or pad");
const [noise, min, pad] = [o.noise, o.min, o.pad].map(Number);
if ([noise, min, pad].some(Number.isNaN)) die("--noise, --min and --pad must be numbers");
if (pad * 2 >= min) die("--pad must be less than half of --min");

const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.error) die(`${cmd} could not start: ${r.error.message}`);
  if (r.status !== 0) die(`${cmd} failed:\n${r.stderr.slice(-1500)}`);
  return r;
};
const info = JSON.parse(run("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", input]).stdout);
const duration = Number(info.format.duration);
if (!info.streams.some((s) => s.codec_type === "video")) die("no video track");
if (!info.streams.some((s) => s.codec_type === "audio")) die("no audio track, so silence can't be detected");

const log = run("ffmpeg", ["-hide_banner", "-nostats", "-i", input, "-vn", "-af", `silencedetect=noise=${noise}dB:d=${min}`, "-f", "null", "-"]).stderr;
const starts = [...log.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Math.max(0, Number(m[1])));
const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
const keep = [];
let at = 0;
starts.forEach((s, i) => {
  const cutFrom = s === 0 ? 0 : s + pad;
  const e = ends[i] ?? duration;
  const cutTo = e >= duration - 0.05 ? duration : e - pad;
  if (cutFrom - at > 0.05) keep.push([at, cutFrom]);
  at = Math.max(at, cutTo);
});
if (duration - at > 0.05) keep.push([at, duration]);
if (!keep.length) die("everything was detected as silence; try a lower --noise such as -45");

const frame = o.fit === "crop"
  ? "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920"
  : "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0x00203E";
const parts = keep.map(([s, e], i) =>
  `[0:v:0]trim=${s.toFixed(3)}:${e.toFixed(3)},setpts=PTS-STARTPTS[v${i}];` +
  `[0:a:0]atrim=${s.toFixed(3)}:${e.toFixed(3)},asetpts=PTS-STARTPTS[a${i}];`).join("\n");
const graph = `${parts}\n${keep.map((_, i) => `[v${i}][a${i}]`).join("")}concat=n=${keep.length}:v=1:a=1[v][a];` +
  `[v]fps=30,${frame},setsar=1,format=yuv420p[vo];[a]loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[ao]`;
const dir = mkdtempSync(join(tmpdir(), "reel-"));
try {
  // A script file avoids the command-length limit on Windows for long clips.
  const file = join(dir, "graph.txt");
  writeFileSync(file, graph);
  run("ffmpeg", ["-v", "error", "-y", "-i", input, "-filter_complex_script", file, "-map", "[vo]", "-map", "[ao]",
    "-c:v", "libx264", "-crf", "17", "-preset", "fast", "-g", "30", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", output]);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
const kept = keep.reduce((t, [s, e]) => t + e - s, 0);
console.log(JSON.stringify({ output, before: +duration.toFixed(2), after: +kept.toFixed(2), removed: +(duration - kept).toFixed(2),
  kept: keep.map((k) => k.map((n) => +n.toFixed(2))) }, null, 2));
