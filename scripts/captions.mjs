// Captions drawn by the browser, so Georgian, Russian and mixed text always look right,
// without installing a font. Gives ffmpeg one picture stream with a transparent background.
import fs from 'node:fs';
import path from 'node:path';
import { fontCss, openPage } from './lib.mjs';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>');
// cues: [{ start, end, text, second? }]   look: shadow | box | light
export async function captionStream(cues, { size: [W, H], brand, dir, duration, look = 'shadow', scale = 1, bottom }) {
  fs.mkdirSync(dir, { recursive: true });
  const U = Math.min(W, H) / 1080, tall = H / W > 1.2, C = brand.colors, font = (tall ? 54 : 46) * U * scale;
  const box = { shadow: `color:#fff;text-shadow:0 0 ${8 * U}px #000C,0 ${2 * U}px ${5 * U}px #000E,0 0 ${2 * U}px #000`, box: `color:${C.light};background:${C.primary}E8;padding:.28em .6em`, light: `color:${C.primary};background:${C.light}F0;padding:.28em .6em` }[look];
  if (!box) throw new Error(`unknown caption look "${look}". Use shadow, box or light`);
  const page = await openPage(`<!doctype html><meta charset="utf-8"><style>${fontCss(brand)} html,body{margin:0;background:transparent}
#c{position:absolute;left:7%;right:7%;bottom:${(bottom ?? (tall ? 19 : 7)) }%;text-align:center;font-family:"${brand.font}",system-ui,sans-serif;font-weight:500;font-size:${font}px;line-height:1.32}
#c span{display:inline-block;max-width:100%;text-wrap:balance;${box}} small{display:block;font-size:.7em;font-weight:400;opacity:.88}</style><div id="c"></div>`, [W, H], { transparent: true });
  const list = ['ffconcat version 1.0'], tall2 = []; let clock = 0, n = 0;
  const add = (file, sec) => { if (sec > 0.004) list.push(`file '${file}'`, 'option framerate 100', `duration ${sec.toFixed(2)}`); };
  try {
    await page.evaluate(`Promise.all([400,500].map((w)=>document.fonts.load(w+' 40px "${brand.font}"','აბგ АБВ abc')))`);
    fs.writeFileSync(path.join(dir, 'blank.png'), await page.shot('png'));
    for (const c of [...cues].sort((a, b) => a.start - b.start)) {
      const start = Math.round(Math.max(c.start, clock) * 100) / 100, end = Math.round(Math.min(c.end, duration) * 100) / 100; if (end <= start || !String(c.text).trim()) continue;
      const lines = await page.evaluate(`(()=>{const c=document.getElementById('c');c.innerHTML=${JSON.stringify(`<span>${esc(c.text)}${c.second ? `<small>${esc(c.second)}</small>` : ''}</span>`)};const s=c.firstChild;return Math.round((s.getBoundingClientRect().height)/${font * 1.32})})()`);
      if (lines > (c.second ? 4 : 2)) tall2.push(`${start.toFixed(2)} s: caption takes ${lines} lines: "${String(c.text).slice(0, 40)}"`);
      const f = `c${String(++n).padStart(4, '0')}.png`; fs.writeFileSync(path.join(dir, f), await page.shot('png'));
      add('blank.png', start - clock); add(f, end - start); clock = end;
    }
  } finally { await page.close(); }
  add('blank.png', Math.max(0.1, duration - clock)); list.push("file 'blank.png'");
  const file = path.join(dir, 'captions.ffconcat'); fs.writeFileSync(file, list.join('\n') + '\n');
  return { file, count: n, problems: tall2 };
}
