// Merges the readers' rating files into data/traits.json and measures how far the readers agree.
// Run: node scripts/traits/merge-ratings.mjs            (merge + reliability report)
//      node scripts/traits/merge-ratings.mjs --make-third   (also write third-read packets for disputed castaways)
//      node scripts/traits/merge-ratings.mjs --dry      (report only, write nothing into data/)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ROOT, round, write } from '../lib.mjs';
import { TRAITS, TRAIT_KEYS, RUBRIC_VERSION } from './rubric.mjs';
import { checkRating } from './check-rating.mjs';
import { toMarkdown } from './packet-md.mjs';

const CACHE = process.env.SURVIVOR_WIKI_CACHE || path.join(os.tmpdir(), 'claude', 'survivor-wiki');
const RATINGS = path.join(CACHE, 'ratings'), PACKETS = path.join(CACHE, 'packets');
const dry = process.argv.includes('--dry'), makeThird = process.argv.includes('--make-third');
const core = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'core.json'), 'utf8'));
const chars = JSON.parse(fs.readFileSync(path.join(CACHE, 'chars.json'), 'utf8'));

// ---------- small statistics ----------
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export function pearson(x, y) {
  const n = x.length; if (n < 3) return null;
  const mx = mean(x), my = mean(y); let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}
export function ranks(a) { // average ranks for ties
  const idx = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]), r = Array(a.length);
  for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2 + 1; i = j + 1; }
  return r;
}
export const spearman = (x, y) => pearson(ranks(x), ranks(y));

// ---------- load ----------
const files = fs.existsSync(RATINGS) ? fs.readdirSync(RATINGS).filter(f => /^US\d+-[ABCH]\.json$/.test(f)) : [];
const byFile = {};
for (const f of files) {
  const r = JSON.parse(fs.readFileSync(path.join(RATINGS, f), 'utf8'));
  const packet = JSON.parse(fs.readFileSync(path.join(PACKETS, f), 'utf8'));
  const errs = checkRating(r, packet);
  if (errs.length) { console.log(`SKIPPED ${f}: ${errs.length} problems (${errs[0]})`); continue; }
  byFile[f] = r;
}
const sc = v => (v ? v[0] : null), ev = v => (v ? v[1] : 0);

// ---------- reader offsets from the shared anchor accounts ----------
// Each file's reader rated the same anchors; its offset on a trait is how far it sits from the all-reader
// average on those anchors (shrunk toward 0 because there are only a few anchors).
const anchorAll = {}; // key|trait -> scores
for (const r of Object.values(byFile)) for (const a of r.anchors || []) for (const k of TRAIT_KEYS) if (a[k]) (anchorAll[a.key + '|' + k] ||= []).push(a[k][0]);
const offsets = {};
for (const [f, r] of Object.entries(byFile)) {
  offsets[f] = {};
  for (const k of TRAIT_KEYS) {
    const d = (r.anchors || []).filter(a => a[k] && anchorAll[a.key + '|' + k].length >= 4).map(a => a[k][0] - mean(anchorAll[a.key + '|' + k]));
    offsets[f][k] = d.length ? mean(d) * d.length / (d.length + 2) : 0;
  }
}

// ---------- rows ----------
const rows = {}; // vs|id -> {A:{}, B:{}, C:{}, H:{}}
for (const [f, r] of Object.entries(byFile)) for (const x of r.ratings) ((rows[r.vs + '|' + x.id] ||= { vs: r.vs, id: x.id })[r.reader] = { x, f });
const clamp = v => Math.max(1, Math.min(5, v));
const adj = (cell, k) => (cell && cell.x[k] ? clamp(cell.x[k][0] - offsets[cell.f][k]) : null);

const out = [], rawOut = [], disputed = {};
for (const row of Object.values(rows)) {
  if (!row.A || !row.B) continue;
  const s = [], e = [], a = [], b = [], c = [];
  let bigGaps = 0, hugeGap = false;
  TRAIT_KEYS.forEach(k => {
    const va = adj(row.A, k), vb = adj(row.B, k), vc = adj(row.C, k);
    a.push(sc(row.A.x[k])); b.push(sc(row.B.x[k])); c.push(row.C ? sc(row.C.x[k]) : null);
    const vals = [va, vb, vc].filter(v => v != null);
    if (va != null && vb != null) { const g = Math.abs(sc(row.A.x[k]) - sc(row.B.x[k])); if (g >= 2) bigGaps++; if (g >= 3) hugeGap = true; }
    // Both readers must have seen evidence, or (after a third read) two of three.
    const enough = vals.length >= 2;
    s.push(enough ? round(row.C && vals.length === 3 ? median(vals) : mean(vals), 1) : null);
    e.push(enough ? Math.max(ev(row.A.x[k]), ev(row.B.x[k]), row.C ? ev(row.C.x[k]) : 0) : 0);
  });
  if ((hugeGap || bigGaps >= 3) && !row.C) (disputed[row.vs] ||= []).push(row.id);
  const shift = {};
  for (const k of TRAIT_KEYS) { const v = (row.A.x.shift?.[k] || 0) + (row.B.x.shift?.[k] || 0); if (Math.abs(v) === 2) shift[k] = v / 2; } // both readers agree
  const [nChars, nMentions] = chars[row.vs]?.[row.id] ?? [null, null]; // evidence volume: own account length, name mentions in episode texts
  out.push({ id: row.id, vs: row.vs, s, e, chars: nChars, mentions: nMentions, ...(Object.keys(shift).length ? { shift } : {}) });
  rawOut.push({ id: row.id, vs: row.vs, a, b, ...(row.C ? { c } : {}) });
}

// ---------- reliability ----------
const place = {}; // vs|id -> finish percentile (1 = winner, 0 = first out)
for (const p of Object.values(core.players)) for (const ps of p.seasons) { const n = core.seasons.find(x => x.vs === ps.vs).cast; place[ps.vs + '|' + p.id] = ps.place ? 1 - (ps.place - 1) / (n - 1) : null; }
const seasonsWithBoth = [...new Set(Object.values(rows).filter(r => r.A && r.B).map(r => r.vs))].sort();
const rel = {};
TRAIT_KEYS.forEach((k, ti) => {
  let wsum = 0, w = 0, gaps = [], bothNull = 0, oneNull = 0, n = 0; const px = [], py = [];
  for (const vs of seasonsWithBoth) {
    const rs = Object.values(rows).filter(r => r.vs === vs && r.A && r.B);
    const pairs = rs.map(r => [sc(r.A.x[k]), sc(r.B.x[k])]);
    for (const [x, y] of pairs) { n++; if (x == null && y == null) bothNull++; else if (x == null || y == null) oneNull++; else { gaps.push(Math.abs(x - y)); px.push(x); py.push(y); } }
    const both = pairs.filter(p => p[0] != null && p[1] != null);
    const rho = both.length >= 6 ? spearman(both.map(p => p[0]), both.map(p => p[1])) : null;
    if (rho != null) { wsum += rho * both.length; w += both.length; }
  }
  const fin = out.filter(r => r.s[ti] != null && place[r.vs + '|' + r.id] != null);
  rel[k] = { n, rated: px.length, rho: round(w ? wsum / w : null, 2), pooledR: round(pearson(px, py), 2), gap: round(mean(gaps), 2),
    bothNull: round(bothNull / n, 2), oneNull: round(oneNull / n, 2),
    withFinish: round(spearman(fin.map(r => r.s[ti]), fin.map(r => place[r.vs + '|' + r.id])), 2) };
});

// Trait-to-trait correlations (are any two traits really one?)
const overlap = [];
for (let i = 0; i < TRAIT_KEYS.length; i++) for (let j = i + 1; j < TRAIT_KEYS.length; j++) {
  const both = out.filter(r => r.s[i] != null && r.s[j] != null);
  const r = both.length >= 20 ? pearson(both.map(x => x.s[i]), both.map(x => x.s[j])) : null;
  if (r != null) overlap.push([TRAIT_KEYS[i], TRAIT_KEYS[j], round(r, 2), both.length]);
}
overlap.sort((p, q) => Math.abs(q[2]) - Math.abs(p[2]));

// Hindsight: scores from the first third of an account vs the full account.
const hind = {};
TRAIT_KEYS.forEach((k, ti) => {
  const rs = Object.values(rows).filter(r => r.H && r.A && r.B);
  const pairs = rs.map(r => [sc(r.H.x[k]), mean([sc(r.A.x[k]), sc(r.B.x[k])].filter(v => v != null)), place[r.vs + '|' + r.id]]).filter(p => p[0] != null && p[1] != null && p[2] != null);
  hind[k] = pairs.length >= 15 ? { n: pairs.length, r: round(pearson(pairs.map(p => p[0]), pairs.map(p => p[1])), 2),
    shift: round(mean(pairs.map(p => p[1] - p[0])), 2),
    earlyWithFinish: round(spearman(pairs.map(p => p[0]), pairs.map(p => p[2])), 2), fullWithFinish: round(spearman(pairs.map(p => p[1]), pairs.map(p => p[2])), 2) } : { n: pairs.length };
});

// ---------- report ----------
console.log(`\n${Object.keys(byFile).length} valid rating files; ${out.length} castaway-seasons with both readers; seasons: ${seasonsWithBoth.length}`);
console.log('\ntrait         rated  rho(within season)  pooled r  avg gap  both null  one null  corr with finish');
for (const k of TRAIT_KEYS) { const r = rel[k]; console.log(`${k.padEnd(13)} ${String(r.rated).padStart(5)}  ${String(r.rho).padStart(8)}          ${String(r.pooledR).padStart(6)}   ${String(r.gap).padStart(5)}     ${String(r.bothNull).padStart(5)}     ${String(r.oneNull).padStart(5)}    ${String(r.withFinish).padStart(6)}`); }
console.log('\nmost overlapping trait pairs:', overlap.slice(0, 8).map(o => `${o[0]}~${o[1]} ${o[2]}`).join(', '));
console.log('\nhindsight (first third vs full):', JSON.stringify(hind));
const maxOff = Math.max(0, ...Object.values(offsets).flatMap(o => Object.values(o).map(Math.abs)));
console.log(`\nlargest reader offset from anchors: ${round(maxOff, 2)} points`);
const nDisputed = Object.values(disputed).reduce((s, a) => s + a.length, 0);
console.log(`disputed castaway-seasons (a 3+ gap, or three 2+ gaps): ${nDisputed}`);

if (makeThird) for (const [vs, ids] of Object.entries(disputed)) {
  const p = JSON.parse(fs.readFileSync(path.join(PACKETS, vs + '-A.json'), 'utf8'));
  const sub = { ...p, reader: 'C', castaways: p.castaways.filter(c => ids.includes(c.id)).reverse() };
  fs.writeFileSync(path.join(PACKETS, vs + '-C.json'), JSON.stringify(sub, null, 1));
  fs.writeFileSync(path.join(PACKETS, vs + '-C.md'), toMarkdown(sub));
  console.log(`third-read packet ${vs}-C: ${sub.castaways.length} castaways, ${toMarkdown(sub).split('\n').length} lines`);
}
if (!dry) {
  out.sort((p, q) => p.vs.localeCompare(q.vs) || p.id.localeCompare(q.id));
  write('traits.json', { rubric: RUBRIC_VERSION, scale: [1, 5], traits: TRAITS.map(([key, label, def]) => ({ key, label, def })), rows: out });
  write('traits-raw.json', { rubric: RUBRIC_VERSION, note: 'Each reader\'s own scores before averaging (a, b, and c where a third read was needed).', keys: TRAIT_KEYS, rows: rawOut });
  write('traits-reliability.json', { rubric: RUBRIC_VERSION, seasons: seasonsWithBoth.length, castawaySeasons: out.length, thirdReads: Object.values(rows).filter(r => r.C).length, traits: rel, overlap: overlap.slice(0, 15), hindsight: hind, maxReaderOffset: round(maxOff, 2) });
}
