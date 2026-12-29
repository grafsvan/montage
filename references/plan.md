# plan.json

```json
{ "size": "9:16", "fps": 30, "brand": "charcho", "target": 20,
  "clips": [
    { "src": "ring.jpg", "duration": 2.5, "title": "...", "move": "in", "focus": [50, 40] },
    { "src": "hands.mp4", "in": 3.2, "out": 6, "transition": "fade", "sound": -6 },
    { "src": "wide.mp4", "in": 0, "out": 4, "speed": 2, "fit": "blur" } ],
  "voice": "voice.mp3", "captions": "ka.srt", "music": "song.mp3",
  "end": { "text": "...", "duration": 2.5 } }
```

Paths are relative to the plan.

**Clip**

| field | meaning |
|---|---|
| `src` | photo or video |
| `duration` | seconds of a photo (3) |
| `in`, `out` | part of a video, in seconds of the source |
| `speed` | 0.5 slow, 2 fast |
| `fit` | `fill` crops, `blur` shows all on a blurred copy, `fit` shows all on a plain colour (`background`) |
| `focus` | the point to keep when cropping, percent `[x, y]` |
| `move` | photos: `in`, `out`, `left`, `right`, `none` |
| `transition`, `time` | into this clip: `cut`, `fade`, `slide`, `up`, `wipe`, `iris`, `white`, `black`; seconds (0.4). Clips overlap by it |
| `title`, `text`, `at` | words on the picture; `at: "top"`. With captions they go to the top by themselves |
| `sound` | `true` or decibels (`-8`) to keep the clip's own sound; otherwise it is silent |

**Film:** `voice`, `voiceAt` (s), `music`, `musicLevel` (LUFS, default -23 under other sound), `captions` (`.srt`, `.vtt`), `captionLook` (`shadow`, `box`, `light`), `sounds` (a ready effects track), `end` {`text`, `url`, `duration`}, `lufs` (-14), `target` (s).

Next to the film appears `film.cues.json`, the moments for sound effects.
