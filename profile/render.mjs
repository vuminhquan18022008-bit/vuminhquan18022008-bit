import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';

const cfg = JSON.parse(await readFile('profile/config.json', 'utf8'));
let data, sample = false;
try { data = JSON.parse(await readFile('profile/data/github.json', 'utf8')); }
catch (e) { if (e.code !== 'ENOENT') throw e; sample = true; data = sampleData(); }

function sampleData() {
  const days = [...Array(365)].map((_, i) => [new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), (i * 7919 % 11) % 5]);
  return { days, total: days.reduce((s, d) => s + d[1], 0), commits: 240, prs: 12, issues: 5, stars: 3, repos: 8, followers: 4,
    languages: { C: 40, 'C++': 25, HTML: 20, CSS: 10, JavaScript: 5 } };
}
const themes = {
  light: { card: '#F5F6FA', border: '#D8DCE8', text: '#1A1B26', sub: '#565F89',
    sq: ['#E6E8F0', '#C0CAF5', '#7AA2F7', '#5E81AC', '#3B4261'],
    face: ['#E1E5F2', '#C0CAF5', '#9AA5CE', '#7AA2F7', '#5E81AC', '#414868', '#24283B'] },
  dark: { card: '#1A1B26', border: '#2F3549', text: '#C0CAF5', sub: '#787C99',
    sq: ['#24283B', '#33467C', '#7AA2F7', '#BB9AF7', '#E0AF68'],
    face: ['#24283B', '#2E3C64', '#3D59A1', '#7AA2F7', '#9ECE6A', '#BB9AF7', '#E0AF68'] },
};
const fonts = await Promise.all([400, 700].map(w =>
  readFile(`node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`)));

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const rect = (x, y, s, fill, extra = '') => `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${Math.min(4, s / 4)}" fill="${fill}" ${extra}/>`;
const anim = (cls, d) => `class="${cls}" style="animation-delay:${d.toFixed(2)}s"`;
const wrap = (s, n) => s.split(' ').reduce((l, w) => {
  const last = l.at(-1);
  if (last && (last + ' ' + w).length <= n) l[l.length - 1] += ' ' + w; else l.push(w);
  return l;
}, []);

// Each card is drawn by a function that gets the theme and a text helper.
async function card(name, w, h, draw, isData = false) {
  for (const [mode, t] of Object.entries(themes)) {
    const used = ['', ''];
    const text = (x, y, s, size = 24, { fill = t.text, bold = false, end = false, extra = '' } = {}) => {
      used[+bold] += s;
      return `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-weight="${bold ? 700 : 400}" ${end ? 'text-anchor="end"' : ''} ${extra}>${esc(s)}</text>`;
    };
    let body = await draw(t, text, mode);
    if (isData && sample) body += text(w - 20, h - 14, 'Sample data', 16, { fill: t.sub, end: true });
    let faces = '';
    for (const i of [0, 1]) if (used[i]) {
      const f = await subsetFont(fonts[i], used[i], { targetFormat: 'woff2' });
      faces += `@font-face{font-family:J;font-weight:${i ? 700 : 400};src:url(data:font/woff2;base64,${f.toString('base64')}) format('woff2')}`;
    }
    const css = `${faces}text{font-family:J,monospace;white-space:pre}
.p,.d,.g,.n,.w{animation-duration:12s;animation-iteration-count:infinite;animation-fill-mode:backwards}
.p,.d{transform-box:fill-box;transform-origin:center}.g{transform-box:fill-box;transform-origin:top}
.p{animation-name:p}.d{animation-name:d}.g{animation-name:g}.n{animation-name:n;opacity:0}.w{animation-name:w;opacity:0}
@keyframes p{0%{opacity:0;transform:scale(0)}5%,90%{opacity:1;transform:scale(1)}95%,100%{opacity:0;transform:scale(0)}}
@keyframes d{0%{opacity:0;transform:translateY(-60px)}6%,90%{opacity:1;transform:none}95%,100%{opacity:0}}
@keyframes g{0%{transform:scaleY(0)}22%,90%{transform:scaleY(1)}95%,100%{transform:scaleY(0)}}
@keyframes n{0%,8%{opacity:1}22%,92%{opacity:0}100%{opacity:1}}
@keyframes w{0%,25%{opacity:0;transform:translateX(0)}28%{opacity:.35}45%{opacity:.35;transform:translateX(640px)}48%,100%{opacity:0;transform:translateX(640px)}}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}`;
    await writeFile(`profile/cards/${name}-${mode}.svg`,
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><style>${css}</style><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="12" fill="${t.card}" stroke="${t.border}" stroke-width="2"/>${body}</svg>`);
  }
}

function icon(label, x, y, size, color) {
  const slug = { 'C++': 'cplusplus', CSS3: 'css', 'VS Code': 'visualstudiocode', 'Git Bash': 'gitbash' }[label] ?? label.toLowerCase().replace(/[^a-z0-9]/g, '');
  const found = Object.values(icons).find(i => i.slug === slug);
  const path = found ? `<path d="${found.path}" fill="${color}"/>`
    : `<path d="M3 4h18v16H3zM7 9l3 3-3 3M13 15h4" fill="none" stroke="${color}" stroke-width="1.8"/>`;
  return `<g transform="translate(${x} ${y}) scale(${size / 24})">${path}</g>`;
}

let photo;
try { photo = await readFile(cfg.photo); }
catch (e) { if (e.code !== 'ENOENT') throw e; console.log(`No ${cfg.photo}: face area left empty.`); }
let face;
if (photo) {
  const px = await sharp(photo).rotate().resize(40, 40, { fit: 'cover', position: sharp.strategy.attention }).flatten({ background: '#fff' }).toColourspace('srgb').raw().toBuffer();
  const at = i => [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]];
  const bg = [0, 1, 2].map(k => (at(0)[k] + at(39)[k]) / 2);
  face = [...Array(1600)].map((_, i) => {
    const c = at(i);
    return Math.hypot(...c.map((v, k) => v - bg[k])) < 40 ? null : (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
  });
}

const glyphs = { A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 11110 10001 10001 10001 11110', C: '01111 10000 10000 10000 10000 10000 01111', D: '11110 10001 10001 10001 10001 10001 11110', E: '11111 10000 11110 10000 10000 10000 11111', F: '11111 10000 11110 10000 10000 10000 10000', G: '01111 10000 10000 10111 10001 10001 01111', H: '10001 10001 11111 10001 10001 10001 10001', I: '11111 00100 00100 00100 00100 00100 11111', J: '00111 00010 00010 00010 00010 10010 01100', K: '10001 10010 11100 10010 10001 10001 10001', L: '10000 10000 10000 10000 10000 10000 11111', M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 11001 10101 10011 10001 10001 10001', O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000', Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001', S: '01111 10000 01110 00001 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100', U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100', W: '10001 10001 10001 10101 10101 11011 10001', X: '10001 01010 00100 00100 00100 01010 10001', Y: '10001 01010 00100 00100 00100 00100 00100', Z: '11111 00010 00100 00100 01000 10000 11111', ' ': '000 000 000 000 000 000 000' };

await rm('profile/cards', { recursive: true, force: true });
await mkdir('profile/cards', { recursive: true });

await card('header', 1280, 420, (t, text) => {
  let s = '';
  for (let i = 0; i < 1600; i++) {
    const x = 30 + (i % 40) * 9, y = 30 + Math.floor(i / 40) * 9, l = face?.[i];
    const dark = t === themes.dark;
    s += rect(x, y, 8, t.sq[0]);
    if (l != null) s += rect(x, y, 8, t.face[Math.min(6, Math.floor((dark ? l : 1 - l) * 7))], anim('p', (i % 40 + Math.floor(i / 40)) * 0.03));
  }
  // name: one 5x7 glyph per letter, cell size fitted to the space
  const rows = [...Array(7)].map((_, r) => [...cfg.name.toUpperCase()].map(c => (glyphs[c] ?? glyphs[' ']).split(' ')[r]).join('0'));
  const cols = rows[0].length, cell = Math.min(20, Math.floor(820 / cols));
  rows.forEach((row, r) => [...row].forEach((bit, c) => {
    const x = 420 + c * cell, y = 80 + r * cell;
    s += rect(x, y, cell - 3, t.sq[0]) + rect(x, y, cell - 3, t.sq[(r * 7 + c * 3) % 4 + 1], 'class="n" opacity="0"');
    if (bit === '1') s += rect(x, y, cell - 3, t.sq[3], anim('p', 1.6 + c * 0.04));
  }));
  s += `<rect x="420" y="80" width="90" height="${7 * cell}" fill="#fff" class="w" opacity="0"/>`;
  wrap(cfg.role, 56).forEach((line, i) => s += text(420, 280 + i * 34, line, 24));
  return s + text(420, 370, cfg.location, 22, { fill: t.sub });
});

await card('about', 1280, 90 + cfg.about.length * 60, (t, text) => {
  let s = text(32, 42, '$ git log --graph', 22, { fill: t.sub });
  s += `<rect x="42" y="88" width="4" height="${(cfg.about.length - 1) * 60}" fill="${t.sq[2]}" class="g"/>`;
  cfg.about.forEach(([msg, date], i) => {
    const y = 88 + i * 60, hash = createHash('sha1').update(msg).digest('hex').slice(0, 7);
    s += rect(34, y - 10, 20, t.sq[3], anim('p', i * 0.6));
    s += `<g ${anim('p', i * 0.6 + 0.2)}>` + text(76, y + 7, hash, 20, { fill: t.sq[3] })
      + text(180, y + 7, (i ? '' : '(HEAD -> main) ') + msg, 20, { bold: !i }) + text(1248, y + 7, date, 20, { fill: t.sub, end: true }) + '</g>';
  });
  return s;
});

await card('stack', 1280, 24 + Math.ceil(cfg.stack.length / 8) * 156, (t, text) => cfg.stack.map((n, i) => {
  const x = 24 + (i % 8) * 156, y = 24 + Math.floor(i / 8) * 156;
  return `<g ${anim('p', i * 0.2)}><rect x="${x}" y="${y}" width="140" height="140" rx="14" fill="${t.sq[0]}"/>${icon(n, x + 42, y + 26, 56, t.sq[3])}${text(x + 70, y + 118, n, 18, { extra: 'text-anchor="middle"' })}</g>`;
}).join(''));

await card('stats', 630, 340, (t, text) => {
  const list = [['commits*', data.commits], ['PRs', data.prs], ['issues', data.issues], ['stars', data.stars], ['repos', data.repos]];
  const max = Math.max(1, ...list.map(v => v[1]));
  return list.map(([label, v], i) => {
    const x = 42 + i * 118, n = v ? Math.max(1, Math.round(Math.log(v + 1) / Math.log(max + 1) * 10)) : 0;
    let s = '';
    for (let b = 0; b < n; b++) s += `<rect x="${x}" y="${270 - b * 20}" width="70" height="17" rx="3" fill="${t.sq[1 + Math.min(3, Math.floor(b / 3))]}" ${anim('d', i * 0.4 + b * 0.1)}/>`;
    return s + text(x + 35, 274 - n * 20, String(v), 24, { bold: true, extra: 'text-anchor="middle"' })
      + text(x + 35, 312, label, 18, { fill: t.sub, extra: 'text-anchor="middle"' });
  }).join('') + text(20, 28, '* past year', 14, { fill: t.sub });
}, true);

await card('languages', 630, 340, (t, text) => {
  const all = Object.entries(data.languages).sort((a, b) => b[1] - a[1]);
  if (!all.length) return text(32, 60, 'No public code yet');
  const top = all.slice(0, 5), rest = all.slice(5).reduce((s, v) => s + v[1], 0);
  if (rest) top.push(['Other', rest]);
  const sum = top.reduce((s, v) => s + v[1], 0);
  // largest remainder, so the squares always total 100
  const parts = top.map(([n, v]) => ({ n, pct: v / sum * 100, c: Math.floor(v / sum * 100) }));
  const left = 100 - parts.reduce((s, p) => s + p.c, 0);
  [...parts].sort((a, b) => b.pct % 1 - a.pct % 1).slice(0, left).forEach(p => p.c++);
  const colors = [t.sq[4], t.sq[3], t.sq[2], t.sq[1], t.sub, t.text];
  const cells = parts.flatMap((p, i) => Array(p.c).fill(colors[i]));
  return cells.map((c, i) => rect(30 + (i % 10) * 28, 30 + Math.floor(i / 10) * 28, 24, c, anim('p', i * 0.035))).join('')
    + parts.map((p, i) => rect(340, 45 + i * 44, 20, colors[i]) + text(372, 62 + i * 44, `${p.n} ${p.pct.toFixed(1)}%`, 20)).join('');
}, true);

await card('streak', 1280, 260, (t, text) => {
  let run = [], best = [];
  for (const d of data.days) { run = d[1] ? [...run, d] : []; if (run.length > best.length) best = run; }
  // an empty today does not break the current streak
  const days = data.days.at(-1)?.[1] ? data.days : data.days.slice(0, -1);
  const current = days.slice(days.findLastIndex(d => !d[1]) + 1);
  const max = Math.max(1, ...data.days.map(d => d[1]));
  const offset = new Date(data.days[0][0]).getUTCDay();
  const inBest = new Set(best.map(d => d[0]));
  let s = '', k = 0;
  data.days.forEach(([date, n], i) => {
    const p = i + offset, x = 24 + Math.floor(p / 7) * 17, y = 70 + (p % 7) * 17;
    s += rect(x, y, 14, t.sq[n ? Math.ceil(n / max * 4) : 0]);
    if (inBest.has(date)) s += rect(x, y, 14, t.sq[4], `${anim('p', 1 + k++ * Math.min(0.25, 6 / best.length))} stroke="${t.text}"`);
  });
  const range = r => r.length ? `${r[0][0]} to ${r.at(-1)[0]}` : 'none';
  [['total, past year', data.total, ''], ['current streak', current.length + ' days', range(current)], ['longest streak', best.length + ' days', range(best)]]
    .forEach(([label, v, dates], i) => {
      const y = 40 + i * 74;
      s += text(960, y, label, 16, { fill: t.sub }) + text(960, y + 28, String(v), 26, { bold: true }) + text(960, y + 47, dates, 14, { fill: t.sub });
    });
  return s + text(24, 42, 'Contributions', 22, { bold: true });
}, true);

await card('projects', 1280, 80, (t, text) =>
  [0, 1, 2].map(i => rect(28 + i * 24, 31, 18, t.sq[i + 2], anim('p', i * 0.2))).join('') + text(112, 50, 'Projects', 30, { bold: true }));

for (const [i, p] of cfg.projects.entries()) await card(`project-${i}`, 630, 230, (t, text) => {
  let s = rect(28, 28, 18, t.sq[3], anim('p', 0)) + text(58, 45, p.name, 24, { bold: true });
  wrap(p.description, 46).slice(0, 3).forEach((l, j) => s += text(28, 90 + j * 28, l, 20, { fill: t.sub }));
  s += rect(28, 182, 16, t.sq[2], anim('p', 0.4)) + text(52, 196, p.language, 16);
  let x = 182;
  p.tags.forEach((tag, j) => {
    const w = tag.length * 9.6 + 20;
    s += `<g ${anim('p', 0.6 + j * 0.2)}><rect x="${x}" y="176" width="${w}" height="28" rx="6" fill="${t.sq[0]}"/>${text(x + 10, 196, tag, 16)}</g>`;
    x += w + 8;
  });
  return s;
});

for (const [i, l] of cfg.links.entries()) await card(`link-${i}`, 300, 80, (t, text) =>
  `<g ${anim('p', i * 0.2)}>${icon(l.label, 70, 24, 32, t.sq[3])}</g>` + text(118, 49, l.label, 24, { bold: true }));

await card('footer', 1280, 130, (t, text) => {
  let s = text(32, 42, '$ git push origin main', 22);
  for (let i = 0; i < 50; i++) s += rect(32 + i * 24.4, 60, 20, t.sq[0]) + rect(32 + i * 24.4, 60, 20, t.sq[3], anim('p', i * 0.06));
  return s + `<g ${anim('p', 3.2)}>${text(32, 112, 'Everything up-to-date', 20, { fill: t.sub })}</g>`;
});

const pic = (n, alt, width) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${n}-dark.svg"><img src="profile/cards/${n}-light.svg" width="${width}" alt="${esc(alt)}"></picture>`;
const link = (url, inner) => `<a href="${esc(url)}">${inner}</a>`;
const note = sample ? ' (sample data)' : '';
await writeFile('README.md', `<p align="center">
${pic('header', `${cfg.name}, ${cfg.role}, ${cfg.location}`, '100%')}
${pic('about', 'About: ' + cfg.about.map(a => a.join(', ')).join('; '), '100%')}
${pic('stack', 'Stack: ' + cfg.stack.join(', '), '100%')}
${pic('stats', 'GitHub stats' + note, '49%')}
${pic('languages', 'Languages used' + note, '49%')}
${pic('streak', 'Contribution graph and streaks' + note, '100%')}
${pic('projects', 'Projects', '100%')}
${cfg.projects.map((p, i) => link(p.url, pic(`project-${i}`, `${p.name}: ${p.description}`, '49%'))).join('\n')}
${cfg.links.map((l, i) => link(l.url, pic(`link-${i}`, l.label, '23%'))).join('\n')}
${pic('footer', 'git push origin main: Everything up-to-date', '100%')}
</p>
`);
const readme = await readFile('README.md', 'utf8');
const col = mode => `<main style="background:${mode === 'dark' ? '#0d1117' : '#fff'}">${readme.replace(/<source[^>]*>/g, '').replace(/-light\.svg/g, `-${mode}.svg`)}</main>`;
await writeFile('preview.html', `<!doctype html><meta charset="utf-8"><title>Preview</title><style>body{margin:0}main{padding:24px}p{max-width:846px;margin:auto;text-align:center}</style>${col('light')}${col('dark')}`);
console.log('Rendered cards, README.md, preview.html');
