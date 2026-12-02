// Statistics helpers for scripts/derive-patterns.mjs (kept apart so tests/patterns-stats.test.mjs can check them).
// Every test builds its own seeded random generator from its label, so results never change between runs.
import { groupBy } from './lib.mjs';

// ───────────────────────── statistics helpers (deterministic: every test has its own seeded generator)
export function mulberry32(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const seedOf = s => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const rngFor = label => mulberry32(seedOf(label));
export const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const sum = a => a.reduce((s, x) => s + x, 0);
export const mean = a => (a.length ? sum(a) / a.length : null);
export const quantile = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
export const median = a => quantile(a, 0.5);
export const ITERS = 10000;
// About 30 comparisons share the page, so a difference is only called "more/less" below 1% (not the usual 5%).
export const ALPHA = 0.01;

/** Two-group difference in means; labels shuffled inside each stratum (season). rows: [{a:bool, s, v}] */
export function permStrat(label, rows, iters = ITERS) {
  rows = rows.filter(r => r.v != null && !Number.isNaN(r.v));
  const rnd = rngFor(label);
  const strata = Object.values(groupBy(rows, r => r.s)).map(rs => ({ vals: rs.map(r => r.v), k: rs.filter(r => r.a).length }));
  const nA = rows.filter(r => r.a).length, nB = rows.length - nA, total = sum(rows.map(r => r.v));
  const sumA0 = sum(rows.filter(r => r.a).map(r => r.v));
  const stat = sA => sA / nA - (total - sA) / nB;
  const d0 = stat(sumA0);
  let hits = 0;
  for (let it = 0; it < iters; it++) {
    let sA = 0;
    for (const st of strata) { if (!st.k) continue; shuffle(st.vals, rnd); for (let i = 0; i < st.k; i++) sA += st.vals[i]; }
    if (Math.abs(stat(sA)) >= Math.abs(d0) - 1e-12) hits++;
  }
  return { meanA: sumA0 / nA, meanB: (total - sumA0) / nB, diff: d0, nA, nB, p: (hits + 1) / (iters + 1) };
}

/** Several groups: is the spread of group means bigger than chance? rows: [{g, s, v}] (s optional). */
export function permGroups(label, rows, iters = ITERS) {
  rows = rows.filter(r => r.v != null && r.g != null);
  const rnd = rngFor(label);
  const stat = rs => { const by = groupBy(rs, r => r.g); return sum(Object.values(by).map(g => g.length * mean(g.map(r => r.v)) ** 2)); };
  const d0 = stat(rows);
  const strata = Object.values(groupBy(rows, r => r.s ?? 'all'));
  let hits = 0;
  for (let it = 0; it < iters; it++) {
    const perm = [];
    for (const st of strata) { const gs = shuffle(st.map(r => r.g), rnd); st.forEach((r, i) => perm.push({ g: gs[i], v: r.v })); }
    if (stat(perm) >= d0 - 1e-12) hits++;
  }
  return { p: (hits + 1) / (iters + 1) };
}

/** Paired differences: is the mean different from zero? (random sign flips) */
export function signFlip(label, diffs, iters = ITERS) {
  const rnd = rngFor(label), d0 = Math.abs(mean(diffs));
  let hits = 0;
  for (let it = 0; it < iters; it++) { let s = 0; for (const d of diffs) s += rnd() < 0.5 ? d : -d; if (Math.abs(s / diffs.length) >= d0 - 1e-12) hits++; }
  return { mean: mean(diffs), n: diffs.length, p: (hits + 1) / (iters + 1) };
}

/** 95% bootstrap interval for a mean. */
export function bootCI(label, vals, iters = 2000) {
  const rnd = rngFor('boot:' + label), n = vals.length, ms = [];
  for (let it = 0; it < iters; it++) { let s = 0; for (let i = 0; i < n; i++) s += vals[Math.floor(rnd() * n)]; ms.push(s / n); }
  return [quantile(ms, 0.025), quantile(ms, 0.975)];
}

/** Exact binomial tail P(X >= k) and P(X <= k). */
export function binomTails(k, n, p) {
  const logC = (n, k) => { let s = 0; for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i); return s; };
  const pmf = i => Math.exp(logC(n, i) + i * Math.log(p) + (n - i) * Math.log(1 - p));
  let ge = 0, le = 0;
  for (let i = 0; i <= n; i++) { if (i >= k) ge += pmf(i); if (i <= k) le += pmf(i); }
  return { ge, le, two: Math.min(1, 2 * Math.min(ge, le)) };
}
