#!/usr/bin/env node
// Word-level transcript through Groq. Reads the key from GROQ_API_KEY only.
// Usage: node transcribe.mjs clean.mp4 words.json [--language tl] [--prompt "Lunarcore Studios"] [--model whisper-large-v3]
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { values: o, positionals: [input, output] } = parseArgs({
  allowPositionals: true,
  options: {
    language: { type: "string" },
    prompt: { type: "string", default: "Lunarcore Studios" },
    model: { type: "string", default: "whisper-large-v3" },
  },
});
const key = process.env.GROQ_API_KEY;
const base = process.env.GROQ_BASE_URL ?? "https://api.groq.com/openai/v1";
const fail = (m) => { console.error(`Error: ${m}`); process.exitCode = 1; };

async function main() {
  if (!input || !output) return fail("usage: transcribe.mjs clean.mp4 words.json [options]");
  if (!key) return fail("GROQ_API_KEY is not set. Set it in your own terminal; don't paste it into chat or a file in the repo.");
  const dir = mkdtempSync(join(tmpdir(), "reel-"));
  try {
    const audio = join(dir, "voice.mp3");
    const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", input, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "64k", audio], { encoding: "utf8" });
    if (r.error || r.status !== 0) return fail(`ffmpeg: ${r.error?.message ?? r.stderr}`);
    const form = new FormData();
    form.set("file", new Blob([readFileSync(audio)], { type: "audio/mpeg" }), "voice.mp3");
    form.set("model", o.model);
    form.set("response_format", "verbose_json");
    form.append("timestamp_granularities[]", "word");
    form.set("temperature", "0");
    form.set("prompt", o.prompt);
    if (o.language) form.set("language", o.language);
    const res = await fetch(`${base}/audio/transcriptions`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
    if (!res.ok) return fail(`Groq answered ${res.status}: ${(await res.text()).slice(0, 400)}`);
    const words = ((await res.json()).words ?? []).map((w) => ({ text: w.word.trim(), start: w.start, end: w.end })).filter((w) => w.text);
    if (!words.length) return fail("no words came back; check that the clip has clear speech");
    writeFileSync(output, JSON.stringify(words, null, 1));
    console.log(`${words.length} words -> ${output}\n${words.map((w) => w.text).join(" ")}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
main().catch((e) => fail(e.message));
