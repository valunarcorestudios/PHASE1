---
name: lunarcore-reel-editor
description: Edits raw talking-head or b-roll footage into a finished vertical reel (1080x1920 MP4) in Lunarcore Studios' house style, with dead air removed, word-by-word captions, a hook and a branded end card. Use when someone drops in a raw video and asks to edit it, caption it, cut the silences, or make a reel, short, story or TikTok for Lunarcore or one of its clients, or asks to copy a reference video's editing style. Also use for revisions to a reel made this way.
---

# Lunarcore reel editor

Raw footage in, on-brand reel out. The person may not code: run the commands yourself and report in plain words.

In the commands below, `SKILL` is this skill's folder. Work in a folder for the reel (such as `reels/<client>-<topic>/`), not in the skill.

## 1. Settle the facts first

Read `Rae/Brief Builder/lunarcore_studios.md` if it's there. For a client's reel, use that client's brand profile instead of Lunarcore's.

You need: the raw clip, whose brand it is, and the message. Useful: hook text, logo file, a reference video, which platform.

Ask one grouped question only if something would make the reel wrong: a missing clip, an unclear price, date or offer, or no brand details for a client. Otherwise choose sensibly and say what you chose. Never invent prices, results or testimonials, and never change approved copy.

## 2. Check the tools

`node --version` (22.19 or newer), `ffmpeg -version`, `npx --yes hyperframes doctor`. Help install whatever is missing.

If HyperFrames' own skills are installed, read `/hyperframes` before hand-editing a composition.

## 3. Study the reference, if there is one

Extract frames and look at them:

    ffmpeg -i reference.mp4 -vf "fps=1/2,scale=300:-1,tile=6x3" ref-%d.png

Note the pacing, cut rhythm, framing changes, caption style and how graphics enter. Borrow techniques only. Don't reuse another creator's footage, graphics, music, characters or wording, and keep Lunarcore's fonts and colors even if the reference uses others.

## 4. Cut

    node SKILL/scripts/cut-silence.mjs raw.mp4 clean.mp4

This removes pauses, reframes to 1080x1920 at 30 fps and levels the voice. The raw file is never changed.

- Words clipped: `--noise -42` or `--pad 0.2`. Pauses left in: `--noise -30` or `--min 0.4`.
- Landscape footage: the default crops the center. Check a frame, and use `--fit pad` if it cuts off the subject.
- It only removes silence. For repeated takes and mistakes, read the transcript, propose the cuts, then trim with ffmpeg and transcribe again.

## 5. Transcribe

    node SKILL/scripts/transcribe.mjs clean.mp4 words.json --language tl

Use `tl` for Tagalog and Taglish, `en` for English, and omit it for Bisaya. Add names it may mishear with `--prompt "Lunarcore Studios, <client>"`.

It needs `GROQ_API_KEY` in the environment. The person creates the key at console.groq.com and sets it in their own terminal. Never ask them to paste it in chat, and never write it to a file in the repo. This uploads the audio to Groq, so for confidential client footage check first, or transcribe on the computer instead:

    npx --yes hyperframes transcribe clean.mp4 --engine whisper --model large-v3 --language tl

`build-reel.mjs` accepts a list of `{text, start, end}` words.

**Read the whole transcript and correct it** in `words.json`: names, prices, dates, Taglish spelling. Keep the timings. Show the person any line you're unsure of.

## 6. Build

    node SKILL/scripts/build-reel.mjs --clip clean.mp4 --words words.json --out reel-v1 --hook "Short headline" --logo logo.png

- Hook: up to about 6 words, true to what the video says.
- Logo: the approved file only. Without one, leave it off; never redraw it or type a substitute.
- Client brand: copy `assets/brand.json`, change the name, colors, CTA and tagline, and pass `--brand client.json`. If the client's font isn't Poppins, change it in the built `index.html`.
- Face covered by captions: move them with `--caption-top` (250 to 1200, default 1130).

Then edit `reel-v1/index.html` for anything the brief or reference calls for, such as a slow punch-in, b-roll or a simple graphic. Add one only where it helps the point being made.

## 7. Check, then render

From inside `reel-v1`:

    npx --yes hyperframes check
    npx --yes hyperframes snapshot --at 1,5,10
    npx --yes hyperframes render -q high -o final.mp4

Fix all errors, and any `outside_safe_zone` warning that names Instagram Reels. Centered captions always trip the TikTok right-edge warning; that matters only for a TikTok post, where you can narrow or shift them. `nested_structure_needs_subcomposition` warnings are harmless here.

Look at the snapshots yourself before delivering:

- [ ] Captions match the speech, with names, prices and dates correct
- [ ] No clipped words or jarring cuts
- [ ] Nothing covers the face; text is readable at phone size
- [ ] Only approved colors and Poppins; logo not stretched or recolored
- [ ] CTA is right for this brand
- [ ] 1080x1920, with sound

You can't hear the result, so ask the person to listen once for clipped words and audio level.

## 8. Deliver and revise

Give the path to the MP4, its length, the seconds of dead air removed, and any assumption or uncertain caption. Final approval belongs to the Creative Director.

Make one change at a time, in a new folder (`reel-v2`), and keep earlier versions. When a preference should apply to every future reel, offer to update this skill.

## House style

| | |
|---|---|
| Colors | `#00203E` navy, `#EBF5FF` light, `#3FA1FF` accent, `#CBE5FF` soft |
| Type | Poppins only |
| Feel | Minimalist, editorial, calm. Clean cuts, short fades, one accent at a time |
| Avoid | Emoji, shake, glitch, confetti, stacked effects, hype wording |
| Captions | Up to 4 words, spoken word in the accent color |
| End card | "Let's work together." with the tagline |

Poppins has no ₱ sign, so a fallback font draws it. Write `PHP 5,000` when the text must be strictly Poppins.
