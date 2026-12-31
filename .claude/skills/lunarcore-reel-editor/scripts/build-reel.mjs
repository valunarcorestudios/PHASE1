#!/usr/bin/env node
// Turn a clean clip + word timings into a HyperFrames project in the house style.
// Usage: node build-reel.mjs --clip clean.mp4 --words words.json --out my-reel
//        [--hook "Short headline"] [--logo logo.png] [--brand brand.json] [--caption-top 1130] [--gsap gsap.min.js]
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const assets = join(dirname(fileURLToPath(import.meta.url)), "..", "assets");
const { values: o } = parseArgs({ options: {
  clip: { type: "string" }, words: { type: "string" }, out: { type: "string" }, hook: { type: "string" }, logo: { type: "string" },
  brand: { type: "string", default: join(assets, "brand.json") }, "caption-top": { type: "string", default: "1130" }, gsap: { type: "string" },
} });
const die = (m) => { console.error(`Error: ${m}`); process.exit(1); };
for (const k of ["clip", "words", "out"]) if (!o[k]) die(`--${k} is required`);
for (const k of ["clip", "words", "logo", "brand", "gsap"]) if (o[k] && !existsSync(o[k])) die(`file not found: ${o[k]}`);
if (existsSync(join(o.out, "index.html"))) die(`${o.out} already holds a reel; use a new folder such as ${o.out}-v2`);
const top = Number(o["caption-top"]);
if (!(top >= 250 && top <= 1200)) die("--caption-top must be 250 to 1200 to stay clear of the app buttons");

const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", o.clip], { encoding: "utf8" });
const clipLen = Math.floor(Number(probe.stdout) * 1000) / 1000;
if (!clipLen) die("couldn't read the clip's length with ffprobe");
const brand = JSON.parse(readFileSync(o.brand, "utf8"));
const c = brand.colors;
const esc = (s) => String(s).replace(/[&<>"]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[x]);
// Keep hyphenated words such as "world-class" on one line.
const nowrap = (s) => s.trim().split(/\s+/).map((w) => `<span>${esc(w)}</span>`).join(" ");
const n = (x) => +x.toFixed(3);

const raw = JSON.parse(readFileSync(o.words, "utf8"));
const words = (Array.isArray(raw) ? raw : raw.words ?? [])
  .map((w) => ({ text: String(w.text ?? w.word ?? "").trim(), start: Number(w.start), end: Number(w.end) }))
  .filter((w) => w.text && w.start < clipLen);
if (!words.length) die("no words with timings in --words");

// Short phrases: at most 4 words or 20 characters, breaking at punctuation and pauses.
const groups = [];
for (const w of words) {
  const g = groups.at(-1), last = g?.at(-1);
  const fresh = !g || g.length >= 4 || [...g, w].map((x) => x.text).join(" ").length > 20 || /[.!?,;:]$/.test(last.text) || w.start - last.end > 0.5;
  fresh ? groups.push([w]) : g.push(w);
}

mkdirSync(join(o.out, "assets", "fonts"), { recursive: true });
copyFileSync(o.clip, join(o.out, "assets", "clip.mp4"));
for (const w of [400, 600, 700]) for (const s of ["latin", "latin-ext"])
  copyFileSync(join(assets, "fonts", `poppins-${s}-${w}-normal.woff2`), join(o.out, "assets", "fonts", `poppins-${s}-${w}.woff2`));
let logo = "";
if (o.logo) { logo = `assets/logo${extname(o.logo).toLowerCase()}`; copyFileSync(o.logo, join(o.out, logo)); }
let gsap = "https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js";
if (o.gsap) { gsap = "assets/gsap.min.js"; copyFileSync(o.gsap, join(o.out, gsap)); }

const END = 2.8, total = n(clipLen + END), hookLen = n(Math.min(3, clipLen));
const tl = [];
const caps = groups.map((g, i) => {
  const start = n(g[0].start);
  const end = n(Math.min(clipLen, groups[i + 1]?.[0].start ?? Infinity, g.at(-1).end + 0.35));
  if (end - start < 0.03) return "";
  g.forEach((w, j) => {
    tl.push(`tl.set("#w${i}-${j}",{color:"${c.accent}"},${n(w.start)});`);
    if (g[j + 1]) tl.push(`tl.set("#w${i}-${j}",{color:"${c.light}"},${n(g[j + 1].start)});`);
  });
  return `<div id="c${i}" class="clip cap" data-start="${start}" data-duration="${n(end - start)}" data-track-index="2" data-track-kind="captions"><p>${
    g.map((w, j) => `<span id="w${i}-${j}">${esc(w.text)}</span>`).join(" ")}</p></div>`;
}).filter(Boolean).join("\n      ");
if (o.hook) tl.push(`tl.fromTo("#hook p",{opacity:0,y:24},{opacity:1,y:0,duration:0.35,ease:"power3.out"},0.05);`,
  `tl.to("#hook p",{opacity:0,duration:0.25},${n(hookLen - 0.27)});`);
tl.push(`tl.fromTo("#end .in",{opacity:0,y:24},{opacity:1,y:0,duration:0.5,stagger:0.12,ease:"power3.out"},${n(clipLen + 0.1)});`);
const face = [400, 600, 700].map((w) => ["latin-ext", "latin"].map((s) =>
  `@font-face{font-family:Poppins;font-weight:${w};src:url(assets/fonts/poppins-${s}-${w}.woff2) format("woff2");unicode-range:${
    s === "latin" ? "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212"
      : "U+0100-0130,U+0132-0151,U+0154-02BA,U+1E00-1EFF,U+20A0-20AB,U+20AD-20C0"}}`).join("\n")).join("\n");

writeFileSync(join(o.out, "index.html"), `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <script src="${gsap}"></script>
    <style>
${face}
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { width: 1080px; height: 1920px; overflow: hidden; background: ${c.dark}; }
      #root { position: relative; width: 1080px; height: 1920px; font-family: Poppins; color: ${c.light}; }
      #clip { position: absolute; inset: 0; width: 1080px; height: 1920px; object-fit: cover; }
      .cap, #hook { position: absolute; left: 190px; width: 700px; text-align: center; }
      .cap { top: ${top}px; }
      .cap p, #hook p { display: inline-block; background: ${c.dark}; border-radius: 20px; }
      .cap p { padding: 14px 28px; font-size: 56px; font-weight: 600; line-height: 1.25; }
      #hook { top: 300px; }
      span { white-space: nowrap; }
      #hook p { padding: 26px 36px; font-size: 60px; text-wrap: balance; font-weight: 700; line-height: 1.15; letter-spacing: -0.02em; }
      #end { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 44px; padding: 250px 210px; background: ${c.dark}; text-align: center; }
      #end img { max-width: 460px; max-height: 320px; object-fit: contain; }
      #end h2 { font-size: 80px; font-weight: 700; line-height: 1.1; letter-spacing: -0.02em; }
      #end h3 { font-size: 34px; font-weight: 400; color: ${c.soft}; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="1080" data-height="1920">
      <video id="clip" class="clip" src="assets/clip.mp4" data-start="0" data-duration="${clipLen}" data-track-index="0" muted playsinline></video>
      <audio id="voice" src="assets/clip.mp4" data-start="0" data-duration="${clipLen}" data-track-index="1" data-volume="1"></audio>
      ${o.hook ? `<div id="hook" class="clip" data-start="0" data-duration="${hookLen}" data-track-index="3"><p>${nowrap(o.hook)}</p></div>` : ""}
      ${caps}
      <div id="end" class="clip" data-start="${clipLen}" data-duration="${END}" data-track-index="4">
        ${logo ? `<img class="in" src="${logo}" alt="${esc(brand.name)}" />` : ""}
        <h2 class="in">${nowrap(brand.cta)}</h2>
        ${brand.tagline ? `<h3 class="in">${nowrap(brand.tagline)}</h3>` : ""}
      </div>
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      const tl = gsap.timeline({ paused: true });
      ${tl.join("\n      ")}
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`);
writeFileSync(join(o.out, "hyperframes.json"), JSON.stringify({ $schema: "https://hyperframes.heygen.com/schema/hyperframes.json" }, null, 2));
console.log(`Built ${o.out}: ${total}s, ${groups.length} captions${logo ? "" : ", no logo supplied"}`);
