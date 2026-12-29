#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { FFMPEG, clamp, fail, ffmpeg, fontCss, loadBrand, openPage, parseArgs, parseSize, probe, readJson } from './lib.mjs';
import { captionStream } from './captions.mjs';

const HELP = `montage: from raw photos and clips to a finished video.

  look FILE|FOLDER... --dir work     what the material is: length, size, cuts, silence, and a picture of frames
  tighten CLIP [--quiet -35] [--gap 0.6]   the spoken parts of a clip, ready to paste in the plan
  check plan.json                    mistakes in the plan, before any rendering
  render plan.json --out film.mp4    [--draft] half size and fast  [--size 1:1] another format from the same plan
  review film.mp4 [--plan plan.json] [--dir work]   black or frozen picture, silence, loudness, and a picture of frames`;
const a = parseArgs(), [cmd, ...rest] = a._, IMG = /\.(jpe?g|png|webp|bmp|tiff?)$/i, VID = /\.(mp4|mov|mkv|webm|avi|m4v|mts)$/i, TRANS = { fade: 'fade', slide: 'slideleft', up: 'slideup', wipe: 'wipeleft', iris: 'circleopen', white: 'fadewhite', black: 'fadeblack' }, MOVES = ['in', 'out', 'left', 'right', 'none'];
const sec = (x) => Math.round(x * 100) / 100;
const scan = (file, args) => { const r = spawnSync(FFMPEG, ['-hide_banner', '-nostdin', '-i', file, ...args, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }); if (r.status) fail(`cannot read ${file}: ${r.stderr.split('\n').slice(-3).join(' ')}`); return r.stderr; };
const all = (text, re) => [...text.matchAll(re)].map((m) => Number(m[1]));
const silences = (file, db = -35, min = 0.5) => { const t = scan(file, ['-vn', '-af', `silencedetect=noise=${db}dB:d=${min}`]), s = all(t, /silence_start: (-?[\d.]+)/g), e = all(t, /silence_end: ([\d.]+)/g); return s.map((x, i) => [sec(Math.max(0, x)), e[i] === undefined ? Infinity : sec(e[i])]); };
const loudness = (file) => { const t = scan(file, ['-vn', '-af', 'ebur128=peak=true']), tail = t.slice(t.lastIndexOf('Summary:')), n = (re) => Number(tail.match(re)?.[1] ?? NaN); return { lufs: n(/I:\s+(-?[\d.]+) LUFS/), peak: n(/Peak:\s+(-?[\d.]+) dBFS/) }; };
function contact(file, out, duration, n = 12) { // n frames from start to end, left to right
  const tall = (() => { const i = probe(file); return i.height > i.width; })(), cols = tall ? 6 : 4, step = duration / n;
  ffmpeg(['-i', file, '-vf', `fps=1/${step.toFixed(4)}:start_time=0:round=up,scale=${tall ? 200 : 380}:-2,tile=${cols}x${Math.ceil(n / cols)}`, '-frames:v', '1', out]); return Array.from({ length: n }, (_, i) => sec(i * step + step / 2));
}

function look() {
  if (!rest.length) fail('usage: look FILE|FOLDER... --dir work'); const dir = path.resolve(String(a.dir || 'work')); fs.mkdirSync(dir, { recursive: true });
  const files = rest.flatMap((f) => (fs.existsSync(f) ? (fs.statSync(f).isDirectory() ? fs.readdirSync(f).sort().map((x) => path.join(f, x)) : [f]) : fail(`not found: ${f}`))).filter((f) => IMG.test(f) || VID.test(f)).map((f) => path.resolve(f)); if (!files.length) fail('no photos or clips here');
  const out = files.map((file) => {
    const i = probe(file), shape = i.height > i.width * 1.15 ? 'tall' : i.width > i.height * 1.15 ? 'wide' : 'square'; if (IMG.test(file)) { console.log(`photo ${path.basename(file)}  ${i.width}x${i.height} ${shape}`); return { file, kind: 'photo', width: i.width, height: i.height, shape }; }
    const cuts = all(scan(file, ['-an', '-vf', "scale=320:-2,select='gt(scene,0.3)',showinfo"]), /pts_time:([\d.]+)/g).map(sec), sheet = path.join(dir, path.parse(file).name + '.frames.png'), times = contact(file, sheet, i.duration), quiet = i.audio ? silences(file).filter(([s, e]) => e - s > 0.8).map(([s, e]) => [s, Number.isFinite(e) ? e : sec(i.duration)]) : [];
    console.log(`clip  ${path.basename(file)}  ${i.width}x${i.height} ${shape}  ${sec(i.duration)} s  ${sec(i.fps)} fps  ${i.audio ? 'sound' : 'no sound'}  ${cuts.length} cuts\n      frames: ${sheet}`); return { file, kind: 'clip', width: i.width, height: i.height, shape, duration: sec(i.duration), fps: sec(i.fps), sound: i.audio, cuts, silences: quiet, sheet, sheetTimes: times };
  });
  fs.writeFileSync(path.join(dir, 'material.json'), JSON.stringify(out, null, 1)); console.log(`wrote ${path.join(dir, 'material.json')}. Now open the frame pictures and the photos and look at them.`);
}
function tighten() {
  const f = rest[0] || fail('usage: tighten CLIP'), i = probe(f); if (!i.audio) fail('this clip has no sound'); const min = Number(a.gap || 0.6), pad = 0.12, out = []; let from = 0;
  for (const [s, e] of silences(f, Number(a.quiet || -35), min)) { if (s - from > 0.25) out.push([Math.max(0, from - pad), Math.min(i.duration, s + pad)]); from = Math.min(e, i.duration); } if (i.duration - from > 0.25) out.push([Math.max(0, from - pad), i.duration]);
  console.log(JSON.stringify(out.map(([x, y]) => ({ src: f, in: sec(x), out: sec(y), sound: true })), null, 1)); console.error(`${out.length} parts, ${sec(out.reduce((n, [x, y]) => n + y - x, 0))} s of ${sec(i.duration)} s`);
}

// Reads the plan, fills in what was left out, and collects every mistake.
function load(file) {
  const base = path.dirname(path.resolve(file)), p = readJson(file), errors = [], hints = [], find = (f) => path.resolve(base, f); if (!Array.isArray(p.clips) || !p.clips.length) fail('the plan has no "clips"');
  const size = parseSize(a.size || p.size, a.draft ? 0.5 : 1), full = parseSize(a.size || p.size), fps = Number(p.fps || 30); let clock = 0;
  const clips = p.clips.map((c, i) => {
    const n = `clip ${i + 1}`, r = { move: 'in', fit: 'fill', speed: 1, transition: 'cut', time: 0.4, focus: [50, 50], ...c, i }; if (!i) r.transition = 'cut'; if (r.transition !== 'cut' && !TRANS[r.transition]) errors.push(`${n}: unknown transition "${r.transition}" (cut, ${Object.keys(TRANS).join(', ')})`);
    if (!['fill', 'blur', 'fit'].includes(r.fit)) errors.push(`${n}: fit must be fill, blur or fit`); if (!MOVES.includes(r.move)) errors.push(`${n}: move must be ${MOVES.join(', ')}`);
    if (!c.src || !fs.existsSync(find(c.src))) { errors.push(`${n}: file not found: ${c.src}`); r.length = c.duration || 3; } else {
      r.file = find(c.src); r.photo = IMG.test(r.file); const m = probe(r.file); r.audio = m.audio;
      if (r.photo) r.length = Number(c.duration || 3); else { r.in = Number(c.in || 0); r.out = Number(c.out ?? (c.duration ? r.in + c.duration * r.speed : m.duration)); if (r.out > m.duration + 0.05) errors.push(`${n}: "out" is ${r.out} s, but the clip has ${sec(m.duration)} s`); if (r.out <= r.in) errors.push(`${n}: "out" must be after "in"`); r.length = (r.out - r.in) / r.speed; }
      const need = r.fit === 'fill' ? Math.max(full[0] / m.width, full[1] / m.height) : Math.min(full[0] / m.width, full[1] / m.height); if (need > 1.6) hints.push(`${n}: ${m.width}x${m.height} is enlarged ${need.toFixed(1)} times and will look soft`);
      if (r.fit === 'fill') { const kept = Math.min(1, (full[0] / full[1]) / (m.width / m.height), (m.width / m.height) / (full[0] / full[1])); if (kept < 0.55) hints.push(`${n}: only ${Math.round(kept * 100)}% of the picture is kept. Set "focus", or use "fit": "blur"`); }
    }
    r.length = Math.max(0.1, Math.round(r.length * fps) / fps); r.over = r.transition === 'cut' ? 0 : Math.max(1, Math.round(r.time * fps)) / fps; if (r.over && r.over * 2 > r.length) errors.push(`${n}: ${r.length.toFixed(1)} s is too short for a ${r.over.toFixed(1)} s transition`);
    if (r.length < 0.5) hints.push(`${n}: only ${r.length.toFixed(2)} s on screen`); if (c.title && c.title.length / r.length > 16) hints.push(`${n}: the title needs more time to be read`);
    r.start = clock - r.over; clock = r.start + r.length; return r;
  });
  const plan = { ...p, base, size, fps, clips }; if (p.end) { const over = Math.round(0.5 * fps) / fps, length = Math.round((p.end.duration || 2.5) * fps) / fps; plan.endCard = { text: '', ...p.end, over, length, start: clock - over }; clock = clock - over + length; } plan.duration = clock;
  for (const k of ['voice', 'music', 'captions', 'sounds']) if (p[k]) { plan[k] = find(p[k]); if (!fs.existsSync(plan[k])) errors.push(`${k}: file not found: ${p[k]}`); }
  if (plan.voice && fs.existsSync(plan.voice)) { const v = probe(plan.voice).duration + (p.voiceAt || 0); if (v > clock + 0.1) errors.push(`the voice ends at ${sec(v)} s, but the film at ${sec(clock)} s`); else if (clock - v > 6) hints.push(`the last ${sec(clock - v)} s have no voice`); }
  if (p.target && Math.abs(p.target - clock) > 1) hints.push(`the film is ${sec(clock)} s, the target is ${p.target} s`); return { plan, errors, hints };
}
const show = ({ plan, errors, hints }) => { errors.forEach((e) => console.log('FIX  ' + e)); hints.forEach((h) => console.log('LOOK ' + h)); console.log(`${plan.size.join('x')}, ${plan.fps} fps, ${plan.clips.length} clips, ${sec(plan.duration)} s: ${errors.length} to fix, ${hints.length} to look at`); };

async function graphics(plan, brand, dir) { // titles over the picture, and the end card
  const [W, H] = plan.size, U = Math.min(W, H) / 1080, tall = H > W * 1.15, C = brand.colors, out = { titles: [] }, esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>'), withText = plan.clips.filter((c) => c.title || c.text); if (!withText.length && !plan.endCard) return out;
  const page = await openPage(`<!doctype html><meta charset="utf-8"><style>${fontCss(brand)}html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:transparent;font-family:"${brand.font}",system-ui,sans-serif}</style><div id="s" style="position:absolute;inset:0"></div>`, plan.size, { transparent: true });
  const draw = async (html, file) => { const wide = await page.evaluate(`(async()=>{const s=document.getElementById('s');s.innerHTML=${JSON.stringify(html)};await Promise.all([400,500].map((w)=>document.fonts.load(w+' 40px "${brand.font}"','აბგ АБВ abc')));await Promise.all([...document.images].map((i)=>i.decode()));return [...s.querySelectorAll('*')].some((e)=>e.getBoundingClientRect().right>${W}+1||e.getBoundingClientRect().bottom>${H}+1)})()`); if (wide) console.log(`LOOK the text of ${path.basename(file)} runs out of the picture`); fs.writeFileSync(file, await page.shot('png')); };
  try {
    for (const c of withText) { const f = path.join(dir, `title${c.i + 1}.png`), low = plan.captions || c.at === 'top' ? `top:${tall ? 13 : 9}%` : `bottom:${tall ? 21 : 10}%`, shade = low.startsWith('top') ? 'bottom' : 'top';
      await draw(`<div style="position:absolute;inset:0;background:linear-gradient(to ${shade},${C.ink}B8,${C.ink}00 46%)"></div><div style="position:absolute;left:8%;right:8%;${low};color:${C.page}">${c.title ? `<div style="font-size:${78 * U}px;font-weight:500;line-height:1.2;text-wrap:balance">${esc(c.title)}</div>` : ''}${c.text ? `<div style="font-size:${42 * U}px;line-height:1.4;margin-top:${16 * U}px">${esc(c.text)}</div>` : ''}</div>`, f); out.titles.push({ f, start: c.start + c.over + 0.1, end: c.start + c.length - 0.15 }); }
    if (plan.endCard) { out.end = path.join(dir, 'end.png'); await draw(`<div style="position:absolute;inset:0;background:${C.primary};color:${C.light};display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 9%">${brand.logoLight ? `<img src="${brand.logoLight}" style="height:${400 * U}px">` : `<div style="font-size:${110 * U}px;font-weight:500">${esc(brand.name)}</div>`}${plan.endCard.text ? `<div style="font-size:${48 * U}px;line-height:1.4;margin-top:${56 * U}px">${esc(plan.endCard.text)}</div>` : ''}<div style="font-size:${40 * U}px;margin-top:${24 * U}px;opacity:.8">${esc(plan.endCard.url || brand.url)}</div></div>`, out.end); }
  } finally { await page.close(); } return out;
}

function part(c, plan, out) { // one clip, cropped, moved and cut to length
  const [W, H] = plan.size, F = plan.fps, frames = Math.round(c.length * F), [fx, fy] = c.focus.map((v) => clamp(v, 0, 100) / 100), end = `fps=${F},setsar=1,format=yuv420p`; let v;
  const cover = (w, h) => `scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h}:(iw-ow)*${fx}:(ih-oh)*${fy}`, contain = `scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos`;
  if (c.fit === 'blur') v = `split[x][y];[x]${cover(W, H)},boxblur=${Math.round(W / 36)}:2,eq=brightness=-0.08[b];[y]${contain}[f];[b][f]overlay=(W-w)/2:(H-h)/2`; else if (c.fit === 'fit') v = `${contain},pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=${plan.background || 'black'}`;
  else if (c.photo && c.move !== 'none') { const p = `on/${Math.max(1, frames - 1)}`, z = { in: `1+0.1*${p}`, out: `1.1-0.1*${p}`, left: '1.12', right: '1.12' }[c.move], x = { left: `(iw-iw/zoom)*(1-${p})`, right: `(iw-iw/zoom)*${p}` }[c.move] || `(iw-iw/zoom)*${fx}`; v = `${cover(W * 2, H * 2)},zoompan=z='${z}':x='${x}':y='(ih-ih/zoom)*${fy}':d=${frames}:s=${W}x${H}:fps=${F}`; } else v = cover(W, H);
  if (c.photo) { const still = c.fit === 'fill' && c.move !== 'none' ? [] : ['-loop', '1', '-framerate', String(F)]; ffmpeg([...still, '-i', c.file, '-filter_complex', `[0:v]${v},${end}[v]`, '-map', '[v]', '-frames:v', String(frames), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', out]); }
  else ffmpeg(['-ss', String(c.in), '-t', String(c.out - c.in), '-i', c.file, '-filter_complex', `[0:v]setpts=(PTS-STARTPTS)/${c.speed},${v},${end},tpad=stop_mode=clone:stop_duration=1[v]`, '-map', '[v]', '-an', '-frames:v', String(frames), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', out]);
}

async function render() {
  const got = load(rest[0] || fail('usage: render plan.json --out film.mp4')); show(got); if (got.errors.length) process.exit(1); const { plan } = got, out = path.resolve(typeof a.out === 'string' ? a.out : fail('give --out film.mp4')), brand = loadBrand(plan.brand, plan.base), tmp = fs.mkdtempSync(path.join(path.dirname(out).replace(/[\\/]$/, ''), '.montage-')), F = plan.fps;
  if (plan.clips.some((c) => c.file === out)) fail('--out would replace a source file');
  try {
    const g = await graphics(plan, brand, tmp), pieces = plan.clips.map((c, i) => { const f = path.join(tmp, `p${i}.mp4`); part(c, plan, f); console.log(`  clip ${i + 1}/${plan.clips.length}`); return { f, start: c.start, over: c.over, length: c.length, t: c.transition }; });
    if (plan.endCard) { const f = path.join(tmp, 'end.mp4'); ffmpeg(['-loop', '1', '-framerate', String(F), '-i', g.end, '-frames:v', String(Math.round(plan.endCard.length * F)), '-vf', 'format=yuv420p,setsar=1', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', f]); pieces.push({ f, start: plan.endCard.start, over: plan.endCard.over, length: plan.endCard.length, t: 'fade' }); }
    // picture
    const inputs = pieces.flatMap((p) => ['-i', p.f]), fl = pieces.map((p, i) => `[${i}:v]fps=${F},settb=AVTB[s${i}]`); let last = 's0', n = pieces.length;
    pieces.slice(1).forEach((p, i) => { const o = `j${i}`; fl.push(p.over ? `[${last}][s${i + 1}]xfade=transition=${TRANS[p.t]}:duration=${p.over}:offset=${p.start.toFixed(4)},fps=${F},settb=AVTB[${o}]` : `[${last}][s${i + 1}]concat=n=2:v=1:a=0,fps=${F},settb=AVTB[${o}]`); last = o; });
    g.titles.forEach((t, i) => { const d = Math.max(0.5, t.end - t.start); inputs.push('-loop', '1', '-framerate', String(F), '-t', String(d), '-i', t.f); fl.push(`[${n}:v]format=rgba,fade=t=in:d=0.3:alpha=1,fade=t=out:st=${(d - 0.25).toFixed(2)}:d=0.25:alpha=1,setpts=PTS+${t.start.toFixed(3)}/TB[t${i}]`, `[${last}][t${i}]overlay=0:0:eof_action=pass[u${i}]`); last = `u${i}`; n++; });
    if (plan.captions) { const { parseSubs } = await import('./subs.mjs'), c = await captionStream(parseSubs(fs.readFileSync(plan.captions, 'utf8')), { size: plan.size, brand, dir: path.join(tmp, 'cap'), duration: plan.duration, look: plan.captionLook || 'shadow' }); c.problems.forEach((p) => console.log('LOOK ' + p)); inputs.push('-f', 'concat', '-safe', '0', '-i', c.file); fl.push(`[${last}][${n}:v]overlay=0:0:eof_action=pass:format=auto[cap]`); last = 'cap'; }
    const silent = path.join(tmp, 'picture.mp4'); ffmpeg([...inputs, '-filter_complex', fl.join(';') + `;[${last}]format=yuv420p[v]`, '-map', '[v]', '-t', String(plan.duration), '-r', String(F), '-c:v', 'libx264', '-preset', a.draft ? 'veryfast' : 'medium', '-crf', a.draft ? '24' : '18', '-movflags', '+faststart', silent]);
    // sound
    const ai = [], af = [], mix = [], D = plan.duration; const use = (args) => (ai.push(...args), ai.filter((x) => x === '-i').length - 1);
    plan.clips.filter((c) => !c.photo && c.audio && c.sound).forEach((c) => { const k = use(['-ss', String(c.in), '-t', String(c.out - c.in), '-i', c.file]), db = c.sound === true ? 0 : Number(c.sound), edge = Math.max(0.02, c.over), tempo = []; let s = c.speed; while (s > 2) { tempo.push('atempo=2'); s /= 2; } while (s < 0.5) { tempo.push('atempo=0.5'); s /= 0.5; } tempo.push(`atempo=${s}`); af.push(`[${k}:a]${tempo.join(',')},aresample=48000,aformat=channel_layouts=stereo,volume=${db}dB,afade=t=in:d=${edge},afade=t=out:st=${Math.max(0, c.length - 0.03).toFixed(3)}:d=0.03,atrim=0:${c.length},adelay=${Math.round(c.start * 1000)}:all=1[a${k}]`); mix.push(`[a${k}]`); });
    if (plan.sounds) { const k = use(['-i', plan.sounds]); af.push(`[${k}:a]aresample=48000,aformat=channel_layouts=stereo[a${k}]`); mix.push(`[a${k}]`); }
    let key = null; if (plan.voice) { const k = use(['-i', plan.voice]), l = loudness(plan.voice).lufs; af.push(`[${k}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${Number.isFinite(l) ? (-16 - l).toFixed(1) : 0}dB,adelay=${Math.round((plan.voiceAt || 0) * 1000)}:all=1,apad=whole_dur=${D},asplit[a${k}][key]`); mix.push(`[a${k}]`); key = '[key]'; }
    if (plan.music) { const k = use(['-stream_loop', '-1', '-i', plan.music]), l = loudness(plan.music).lufs, to = plan.musicLevel ?? (key || mix.length ? -23 : -16); af.push(`[${k}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${D},volume=${Number.isFinite(l) ? (to - l).toFixed(1) : 0}dB,afade=t=in:d=0.4,afade=t=out:st=${Math.max(0, D - 1.5).toFixed(2)}:d=1.5[m]`); if (key) { af.push(`[m]${key}sidechaincompress=threshold=0.02:ratio=2.6:attack=60:release=500[md]`); mix.push('[md]'); key = null; } else mix.push('[m]'); } if (key) af.push(`${key}anullsink`);
    if (mix.length) {
      const raw = path.join(tmp, 'raw.wav'), target = plan.lufs ?? -14, wav = path.join(tmp, 'mix.wav'); ffmpeg([...ai, '-filter_complex', `${af.join(';')};${mix.join('')}amix=inputs=${mix.length}:normalize=0:duration=longest,apad=whole_dur=${D}[o]`, '-map', '[o]', '-t', String(D), '-c:a', 'pcm_f32le', raw]);
      const level = (db) => ffmpeg(['-i', raw, '-af', `highpass=f=25,volume=${db.toFixed(2)}dB,aresample=192000,alimiter=limit=0.79:attack=3:release=80:level=false,aresample=48000`, wav]); let push = target - loudness(raw).lufs; if (!Number.isFinite(push)) push = 0; push = Math.min(push, 30); level(push); const off = target - loudness(wav).lufs; if (Math.abs(off) > 0.5 && Number.isFinite(off)) level(push + clamp(off, -4, 4));
      ffmpeg(['-i', silent, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', String(D), '-movflags', '+faststart', out]);
    } else fs.copyFileSync(silent, out);
    const cues = [...plan.clips.filter((c) => c.over && ['slide', 'up', 'wipe'].includes(c.transition)).map((c) => ({ t: sec(c.start + c.over / 2), kind: 'whoosh' })), ...g.titles.map((t) => ({ t: sec(t.start + 0.1), kind: 'pop' })), ...(plan.endCard ? [{ t: sec(plan.endCard.start + 0.35), kind: 'logo', keep: true }] : [])].sort((x, y) => x.t - y.t); fs.writeFileSync(out.replace(/\.\w+$/, '.cues.json'), JSON.stringify({ duration: D, cues }, null, 1)); console.log('wrote ' + out);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
function review() {
  const f = rest[0] || fail('usage: review film.mp4'), i = probe(f), dir = path.resolve(String(a.dir || path.dirname(f))), bad = [], t = scan(f, ['-an', '-vf', 'blackdetect=d=0.2:pix_th=0.08,freezedetect=n=-60dB:d=2.5']); fs.mkdirSync(dir, { recursive: true });
  const black = [...t.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => [sec(+m[1]), sec(+m[2])]), freeze = all(t, /freeze_start: ([\d.]+)/g).map(sec); black.forEach(([s, e]) => bad.push(`black picture from ${s} to ${e} s`)); freeze.forEach((s) => bad.push(`the picture stands still from ${s} s (fine for an end card)`));
  if (i.audio) { const l = loudness(f); if (!(l.lufs > -70)) bad.push('the sound is empty'); else { console.log(`loudness ${l.lufs} LUFS, peak ${l.peak} dB`); if (l.lufs > -12.5 || l.lufs < -18) bad.push(`loudness ${l.lufs} LUFS; about -14 is right for social video`); if (l.peak > -0.5) bad.push(`the peak is ${l.peak} dB and may crackle`); } silences(f, -50, 1.5).forEach(([s, e]) => bad.push(`no sound from ${s} s to ${Number.isFinite(e) ? e : 'the end'}`)); } else bad.push('there is no sound');
  if (a.plan) { const { plan } = load(a.plan); if (Math.abs(plan.duration - i.duration) > 0.15) bad.push(`the film is ${sec(i.duration)} s, the plan ${sec(plan.duration)} s`); }
  const sheet = path.join(dir, path.parse(f).name + '.frames.png'); contact(f, sheet, i.duration); console.log(`${i.width}x${i.height}, ${sec(i.fps)} fps, ${sec(i.duration)} s, ${(fs.statSync(f).size / 1e6).toFixed(1)} MB`); bad.forEach((b) => console.log('LOOK ' + b)); console.log(`${bad.length} things to look at. Now open ${sheet} and look at the frames.`);
}
if (cmd === 'look') look(); else if (cmd === 'tighten') tighten(); else if (cmd === 'check') { const r = load(rest[0] || fail('usage: check plan.json')); show(r); if (r.errors.length) process.exitCode = 1; } else if (cmd === 'render') await render(); else if (cmd === 'review') review(); else { console.log(HELP); if (cmd && cmd !== 'help') process.exitCode = 1; }
