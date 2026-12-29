# montage

ვიდეოს მონტაჟი ნამდვილი ფოტოებითა და კლიპებით: მასალის დათვალიერება, სცენარი, აწყობა, სათაურები, სუბტიტრი, ხმა, მუსიკა და საბოლოო შემოწმება.

Edits real photos and clips into a finished film: looks through the material, plans, cuts, adds titles, subtitles, voice and music, renders and reviews.

## დაყენება / Install

Node.js 22+, ffmpeg, Chrome / Edge / Chromium. npm პაკეტები არ სჭირდება. / No npm packages.

```
git clone https://github.com/grafsvan/montage ~/.claude/skills/montage
```

Windows PowerShell: `git clone https://github.com/grafsvan/montage "$HOME\.claude\skills\montage"`

მერე Claude Code-ში უბრალოდ დაწერე, რა გინდა. / Then just say what you want in Claude Code.

## გამოყენება ხელით / Use by hand

```
node scripts/montage.mjs look my-folder --dir work
node scripts/montage.mjs check examples/plan.json
node scripts/montage.mjs render examples/plan.json --draft --out film.mp4
node scripts/montage.mjs review film.mp4 --plan examples/plan.json
```


## ბრენდი / Brand

`brands/charcho` ჩარჩოს ფერებია, ლოგოს გარეშე. შენი ბრენდისთვის დააკოპირე `brands/neutral`, შეცვალე `brand.json` და მიუთითე `"brand": "ბილიკი/საქაღალდემდე"`.

`brands/charcho` holds the colours of Charcho, without the logo. For your own brand copy `brands/neutral`, edit `brand.json`, and set `"brand": "path/to/folder"`. A private brand with a logo can live in `~/.claude/video-brands/NAME/`; it is found by name and stays out of the repository.

## საზღვრები / Limits

- AI ვიდეოს ან სურათს თვითონ არ ქმნის; შენს მასალას აწყობს. / It does not generate AI video or images; it edits your material.
- მუსიკას თავად უნდა მისცე, გამოყენების უფლებით. / You bring the music, with the right to use it.
- შემოწმებულია მხოლოდ Windows-ზე. / Tested on Windows only; macOS and Linux are untested.

## წარმოშობა და ლიცენზია / Origin and licence

The idea of an agent that runs a whole video production is known from [OpenMontage](https://github.com/OpenMontageInc/OpenMontage), a much larger system. The code and texts here are new and separate.

MIT, see `LICENSE`. The name Charcho is not included in the licence. The font FiraGO is under the SIL Open Font License.
