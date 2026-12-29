---
name: montage
description: Edit real photos and video clips into a finished film for reels, feed or screen - look through the material, write a script and an edit plan, cut, crop, add titles, subtitles, voice and music, render and review. Use for "make a reel from these", "edit this video", "cut out the pauses", "გამიმონტაჟე", "რილსი გააკეთე ამ ფოტოებით", "ვიდეო ააწყვე", "смонтируй видео", "сделай рилс", "вырежи паузы". Leads the other video skills (motion-graphic, auto-animation, ear-double, title-translate) when they are installed.
---

# montage

You are the editor. The film is a plan in JSON; `node scripts/montage.mjs` looks, checks, renders and reviews.

## Where things are

`scripts/`, `examples/` and `references/` are inside this skill's own folder: call them by their full path (`node "<skill folder>/scripts/montage.mjs" ...`). Write specs and results in the user's project folder, never in the skill folder.

**Brand:** for a Charcho (ჩარჩო) video use `"brand": "charcho"`. Anyone else: their own brand folder (copy `brands/neutral`, fill in `brand.json`). With no brand given the scripts use `neutral`.


## Steps

1. **Look.** `look FOLDER --dir work`. Then open every frame picture and photo. Write down, for each: what it shows, the best moment, what is wrong (blur, shake, a stranger's face). You cannot edit what you have not seen.
2. **Brief,** in one round of questions at most: what should the viewer do or feel, where will it be shown, how long, language, voice or only text, music they have the right to use. Assume a 15 to 25 s reel in 9:16.
3. **Script.** Five parts, a line each: the hook (a picture that raises a question, first 1.5 s), what it is, how it is made or worn, the proof (hands, material, detail), what to do next. Show it with the shot for each line. If something is missing, name the exact shot to film ("hands closing the clasp, 3 s, by the window").
4. **Plan.** Write `plan.json` from the script; fields in [references/plan.md](references/plan.md). For a person talking, start from `tighten clip.mp4`, which leaves out the pauses. Then `check plan.json`.
5. **Draft.** `render plan.json --draft --out draft.mp4`, `review draft.mp4 --plan plan.json`, and open the frames. Correct and repeat. Look for: a product cut by the edge, text on a face, two similar shots in a row, a dead first second.
6. **Finish.** Render without `--draft`; other formats from the same plan with `--size 1:1`. Review again. Hand over the files with the length, the format and what you assumed.

## Editing

- A photo stays 1.5 to 3 s, a clip as long as something happens. Change size or angle at every cut.
- Cut on movement and on the beat. Plain cuts are the rule; a transition marks a change of place, time or thought.
- Most people watch without sound: the film must be clear with titles or subtitles alone.
- Order by story, not by file name. The strongest picture goes first, the second strongest last.
- `LOOK` lines about enlarged or heavily cropped pictures matter for jewellery: use `focus`, `"fit": "blur"`, or another photo.

## Other skills, if installed

A price card, chart or logo opening: motion-graphic. A drawn scene: auto-animation. Use their videos as clips. Effects: ear-double with the `.cues.json` beside the film. Another language: title-translate on the finished film. Without them this skill still makes a complete film with titles, subtitles, voice, music and an end card.

## Paid generation and honesty

- Any paid service (AI video, image, voice): say what, how many and the price, and wait for a yes. A film from real material usually needs none.
- Goods for sale are shown as they are. Never generate or change the product, its stone, colour or size. AI pictures may only be mood or background, and the user should know which they are.
- People in the material must have agreed to be shown. Music needs a licence for business use.

## House rules

- Answer in the user's language. Ask at most one round of questions, only for facts you cannot decide yourself; state every other assumption in one line and go on.
- Never invent a price, a material, a date, a review or a fact about the business. Leave it out or ask.
- Follow `rules` in the brand's `brand.json`.
- Nothing is published, sent or paid for without a clear yes to that exact step.
