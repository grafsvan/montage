// Subtitle files, cutting speech into subtitles, and the checks of a translation.
export const stamp = (t, sep = ',') => { const ms = Math.round(t * 1000), p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`; };
export const toSrt = (c) => c.map((s, i) => `${i + 1}\n${stamp(s.start)} --> ${stamp(s.end)}\n${s.text}${s.second ? '\n' + s.second : ''}\n`).join('\n');
export const toVtt = (c) => 'WEBVTT\n\n' + c.map((s) => `${stamp(s.start, '.')} --> ${stamp(s.end, '.')}\n${s.text}${s.second ? '\n' + s.second : ''}\n`).join('\n');
export function parseSubs(text) {
  const time = (h, m, s, f) => Number(h || 0) * 3600 + Number(m) * 60 + Number(s) + Number(f.padEnd(3, '0')) / 1000, out = [];
  for (const block of text.replace(/^\uFEFF/, '').replace(/\r/g, '').split(/\n{2,}/)) {
    const m = block.match(/(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})[^\n]*\n([\s\S]+)/);
    if (m) out.push({ start: time(m[1], m[2], m[3], m[4]), end: time(m[5], m[6], m[7], m[8]), text: m[9].replace(/<[^>]+>/g, '').replace(/\s*\n\s*/g, ' ').trim() });
  }
  return out.filter((s) => s.text);
}
// words: [{ start, end, text }] -> lines that end at a sentence, a pause or a comma.
export function cut(words, { maxChars = 76, maxSeconds = 6, pause = 0.6 } = {}) {
  const out = []; let cur = [];
  const text = (w) => w.map((x) => x.text.trim()).join(' ').replace(/\s+([,.!?;:…])/g, '$1');
  const flush = (upto = cur.length) => { const w = cur.slice(0, upto); cur = cur.slice(upto); if (w.length) out.push({ start: w[0].start, end: w.at(-1).end, text: text(w) }); };
  for (const w of words) {
    const last = cur.at(-1);
    if (last && w.start - last.end > pause) flush();
    else if (last && (text([...cur, w]).length > maxChars || w.end - cur[0].start > maxSeconds)) { // too long: go back to the best place to break
      let at = cur.length; for (let i = cur.length - 1; i > cur.length * 0.35; i--) if (/[,;:–—]$/.test(cur[i - 1].text.trim())) { at = i; break; } flush(at);
    }
    cur.push(w); if (/[.!?…]["»”]?$/.test(w.text.trim()) && text(cur).length > 12) flush();
  }
  while (cur.length) flush();
  out.forEach((s, i) => { const next = out[i + 1]?.start ?? Infinity; s.end = Math.min(Math.max(s.end + 0.15, s.start + 1), next - 0.04); }); // time to read, without touching the next one
  return out;
}
// A glossary entry is a word, a stem with *, or several of them with | between.
export const forms = (w) => w.split('|').map((x) => x.replace(/\*$/, '').trim().toLowerCase()).filter(Boolean);
export const has = (text, w) => forms(w).some((f) => new RegExp(`(^|[^\\p{L}])${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'iu').test(text));
export const SPEED = { ka: 16, ru: 17, en: 18 }; // letters a second a person reads comfortably
const SCRIPT = { ka: /[\u10D0-\u10FF]/, ru: /[\u0400-\u04FF]/ };
export function check(rows, { to, glossary = [], perLine = 40 }) {
  const errors = [], hints = [], cps = SPEED[to] || 17;
  for (const r of rows) {
    const say = (list, m) => list.push(`#${r.id} ${m}`), t = (r.text || '').trim(), sec = r.end - r.start;
    if (!t) { say(errors, 'has no translation'); continue; }
    if (SCRIPT[to] && !SCRIPT[to].test(t) && /\p{L}{3}/u.test(t)) say(errors, `is not written in ${to}: "${t.slice(0, 40)}"`);
    if (/[\u1C90-\u1CBF]/.test(t)) say(errors, 'uses Georgian capitals (Mtavruli); use normal letters');
    const nums = (s) => (s.replace(/(\d)[ ,.\u00a0](?=\d{3}\b)/g, '$1').match(/\d+/g) || []).sort().join(); if (nums(r.source) !== nums(t)) say(hints, `numbers differ: "${nums(r.source) || 'none'}" in the original, "${nums(t) || 'none'}" here`);
    if (t.length > perLine * 2) say(errors, `is ${t.length} letters; two lines hold ${perLine * 2}. Shorten it`);
    if (t.length / sec > cps * 1.25) say(errors, `is too fast to read: ${t.length} letters in ${sec.toFixed(1)} s. Aim for ${Math.floor(cps * sec)}`); else if (t.length / sec > cps) say(hints, `is a little fast: ${t.length} letters, better ${Math.floor(cps * sec)}`);
    for (const g of glossary) if (g[to] && Object.entries(g).some(([l, w]) => l !== to && l !== 'note' && has(r.source, w)) && !has(t, g[to])) say(hints, `the glossary says "${g[to]}"`);
  }
  return { errors, hints };
}
