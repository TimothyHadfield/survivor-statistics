// Statistics for scripts/derive-traits.mjs, kept apart so tests/traits-stats.test.mjs can check each piece
// on a small example with a known answer. Every test that uses chance builds its own seeded generator from
// its label, so the numbers never change between runs.
//
// The rules these implement (docs/traits-plan.md, "Changed after review"):
//   - people are compared inside their own season (percentile among castmates who have a score);
//   - the null is "shuffle the scores inside each season";
//   - text volume is controlled by taking its straight-line part out of both sides (partial correlation);
//   - false discoveries are held to 10% across the twelve traits (Benjamini-Hochberg).

export function mulberry32(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const seedOf = s => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const rngFor = label => mulberry32(seedOf(label));
export const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };

export const sum = a => a.reduce((s, x) => s + x, 0);
export const mean = a => (a.length ? sum(a) / a.length : null);
/** Sample standard deviation (n − 1); null below two values. */
export const sd = a => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(sum(a.map(v => (v - m) ** 2)) / (a.length - 1)); };
export const quantile = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };

export const ITERS = 5000;      // shuffles per test (the plan asks for at least 2,000)
export const FDR_Q = 0.10;      // share of false discoveries allowed across the twelve traits
export const MIN_GROUP = 5;     // a season needs this many scored castmates before percentiles mean anything

/** Ranks 1..n; equal values share the average of their ranks. */
export function midRanks(a) {
  const idx = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]), r = Array(a.length);
  for (let i = 0; i < idx.length;) {
    let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return r;
}

/** Percentile of each value among the values that exist: (average rank − 0.5) / n, so 0 < p < 1. Nulls stay null. */
export function pctlWithin(vals) {
  const at = []; vals.forEach((v, i) => { if (v != null) at.push(i); });
  const r = midRanks(at.map(i => vals[i])), out = vals.map(() => null);
  at.forEach((i, k) => { out[i] = (r[k] - 0.5) / at.length; });
  return out;
}

/** Low / middle / high third of a within-season percentile: 0, 1, 2. Display only. */
export const third = p => (p == null ? null : p < 1 / 3 - 1e-9 ? 0 : p > 2 / 3 + 1e-9 ? 2 : 1);

/** How much text existed about each castmate: the average of their percentile on account length and on name mentions. */
export function volumePctl(rows) {
  const a = pctlWithin(rows.map(r => r.chars ?? 0)), b = pctlWithin(rows.map(r => r.mentions ?? 0));
  return rows.map((_, i) => (a[i] + b[i]) / 2);
}

const centre = a => { const m = mean(a); return a.map(v => v - m); };
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

/** Flatten groups [{x, y, z?}] into season-centred columns. A group of one carries no within-season information. */
function prep(groups, withZ) {
  const gs = groups.filter(g => g.x.length >= 2);
  const x = [], y = [], z = [], bounds = [];
  for (const g of gs) {
    bounds.push([x.length, x.length + g.x.length]);
    x.push(...centre(g.x)); y.push(...centre(g.y));
    if (withZ) z.push(...centre(g.z));
  }
  return { x, y, z, bounds, n: x.length, k: gs.length };
}

/** Correlation of x and y after centring both inside each group (season). groups: [{x: [], y: []}] */
export function withinCorr(groups) {
  const { x, y, n, k } = prep(groups, false);
  const sxx = dot(x, x), syy = dot(y, y);
  return { r: sxx > 1e-12 && syy > 1e-12 ? dot(x, y) / Math.sqrt(sxx * syy) : null, n, groups: k };
}

/**
 * The plan's test: is the within-season link between x and y bigger than shuffling x inside each season gives?
 * Two-sided. p = (shuffles at least as extreme + 1) / (shuffles + 1).
 */
export function permWithin(label, groups, iters = ITERS) {
  const { x, y, bounds, n, k } = prep(groups, false);
  const sxx = dot(x, x), syy = dot(y, y);
  if (!(sxx > 1e-12 && syy > 1e-12)) return { r: null, p: null, n, groups: k };
  const s0 = dot(x, y), rnd = rngFor(label), xs = bounds.map(([a, b]) => x.slice(a, b));
  let hits = 0;
  for (let it = 0; it < iters; it++) {
    let s = 0;
    for (let g = 0; g < xs.length; g++) { const v = shuffle(xs[g], rnd), a = bounds[g][0]; for (let i = 0; i < v.length; i++) s += v[i] * y[a + i]; }
    if (Math.abs(s) >= Math.abs(s0) - 1e-12) hits++;
  }
  return { r: s0 / Math.sqrt(sxx * syy), p: (hits + 1) / (iters + 1), n, groups: k };
}

/**
 * The same link with z (text volume) controlled: the partial correlation of x and y given z, everything centred
 * inside each group and one slope on z for all groups. Also returns x with z's part removed, per group (`rx`),
 * in the order of the groups that had two or more members.
 */
export function partialWithin(groups) {
  const { x, y, z, bounds, n, k } = prep(groups, true);
  const szz = dot(z, z);
  const bx = szz > 1e-12 ? dot(x, z) / szz : 0, by = szz > 1e-12 ? dot(y, z) / szz : 0;
  const rx = x.map((v, i) => v - bx * z[i]), ry = y.map((v, i) => v - by * z[i]);
  const sxx = dot(rx, rx), syy = dot(ry, ry);
  return { r: sxx > 1e-12 && syy > 1e-12 ? dot(rx, ry) / Math.sqrt(sxx * syy) : null, n, groups: k,
    rx: bounds.map(([a, b]) => rx.slice(a, b)), _: { rx, ry, z, szz, bounds, sxx, syy } };
}

/**
 * Shuffle test for the controlled link (Freedman-Lane): y's leftovers after z are shuffled inside each season,
 * z's part is taken out again, and the partial correlation recomputed. Two-sided.
 */
export function permWithinControlled(label, groups, iters = ITERS) {
  const pw = partialWithin(groups), { rx, ry, z, szz, bounds, sxx, syy } = pw._;
  if (pw.r == null) return { r: null, p: null, n: pw.n, groups: pw.groups };
  const rnd = rngFor(label), es = bounds.map(([a, b]) => ry.slice(a, b));
  let hits = 0;
  for (let it = 0; it < iters; it++) {
    let sxe = 0, sez = 0;
    for (let g = 0; g < es.length; g++) {
      const e = shuffle(es[g], rnd), a = bounds[g][0];
      for (let i = 0; i < e.length; i++) { sxe += rx[a + i] * e[i]; sez += z[a + i] * e[i]; }
    }
    // Leftover sum of squares of the shuffled y after z; rx is already clear of z, so its cross-product needs no fix.
    const see = syy - (szz > 1e-12 ? sez * sez / szz : 0);
    const r = see > 1e-12 ? sxe / Math.sqrt(sxx * see) : 0;
    if (Math.abs(r) >= Math.abs(pw.r) - 1e-12) hits++;
  }
  return { r: pw.r, p: (hits + 1) / (iters + 1), n: pw.n, groups: pw.groups };
}

/**
 * Benjamini-Hochberg: which p-values count as discoveries when at most a share q of discoveries may be false.
 * Step-up: find the largest k with p(k) <= k/m * q and keep the k smallest. Nulls (no test) are left out of m.
 * `adj` is each p-value's smallest q at which it would pass.
 */
export function bh(ps, q = FDR_Q) {
  const idx = ps.map((p, i) => [p, i]).filter(e => e[0] != null).sort((a, b) => a[0] - b[0]), m = idx.length;
  let k = 0;
  idx.forEach(([p], j) => { if (p <= (j + 1) / m * q + 1e-15) k = j + 1; });
  const pass = ps.map(() => false), adj = ps.map(() => null);
  idx.slice(0, k).forEach(([, i]) => { pass[i] = true; });
  let run = 1;
  for (let j = m - 1; j >= 0; j--) { run = Math.min(run, idx[j][0] * m / (j + 1)); adj[idx[j][1]] = run; }
  return { pass, adj, m };
}

/** 95% range of a statistic when whole groups (seasons) are redrawn with replacement. */
export function bootGroups(label, groups, stat, iters = 1000) {
  const rnd = rngFor('boot:' + label), out = [];
  for (let it = 0; it < iters; it++) {
    const v = stat(groups.map(() => groups[Math.floor(rnd() * groups.length)]));
    if (v != null && !Number.isNaN(v)) out.push(v);
  }
  return out.length ? [quantile(out, 0.025), quantile(out, 0.975)] : [null, null];
}

/**
 * Winner against the finalists they beat. finals: [{w: winner's score, others: [losing finalists' scores]}].
 * Each final scores the share of losing finalists the winner sits above (a tie counts half): 0.5 is chance.
 * Null: any of the finalists could have been the winner. Two-sided around 0.5.
 */
export function withinFinal(label, finals, iters = ITERS) {
  finals = finals.filter(f => f.w != null && f.others.length);
  const score = (w, others) => mean(others.map(o => (w > o ? 1 : w === o ? 0.5 : 0)));
  let higher = 0, tied = 0, lower = 0, top = 0;
  for (const f of finals) {
    for (const o of f.others) { if (f.w > o) higher++; else if (f.w === o) tied++; else lower++; }
    if (f.others.every(o => f.w > o)) top++;
  }
  const base = { finals: finals.length, pairs: higher + tied + lower, higher, tied, lower, top };
  if (!finals.length) return { ...base, stat: null, p: null };
  const obs = mean(finals.map(f => score(f.w, f.others)));
  const rnd = rngFor(label), all = finals.map(f => [f.w, ...f.others]);
  let hits = 0;
  for (let it = 0; it < iters; it++) {
    let s = 0;
    for (const a of all) {
      const k = Math.floor(rnd() * a.length);
      let t = 0; for (let i = 0; i < a.length; i++) if (i !== k) t += a[k] > a[i] ? 1 : a[k] === a[i] ? 0.5 : 0;
      s += t / (a.length - 1);
    }
    if (Math.abs(s / all.length - 0.5) >= Math.abs(obs - 0.5) - 1e-12) hits++;
  }
  return { ...base, stat: obs, p: (hits + 1) / (iters + 1) };
}

/** Paired differences: is the average different from zero? (random sign flips, two-sided) */
export function signFlip(label, diffs, iters = ITERS) {
  if (!diffs.length) return { mean: null, n: 0, p: null };
  const rnd = rngFor(label), d0 = Math.abs(mean(diffs));
  let hits = 0;
  for (let it = 0; it < iters; it++) { let s = 0; for (const d of diffs) s += rnd() < 0.5 ? d : -d; if (Math.abs(s / diffs.length) >= d0 - 1e-12) hits++; }
  return { mean: mean(diffs), n: diffs.length, p: (hits + 1) / (iters + 1) };
}
