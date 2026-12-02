// The statistics behind the Patterns page's "more / less / about the same" wording (scripts/patterns-stats.mjs).
// PATTERNS_STATS lets a check point these tests at a deliberately broken copy (every test must then fail).
import test from 'node:test';
import assert from 'node:assert/strict';

const S = await import(process.env.PATTERNS_STATS || '../scripts/patterns-stats.mjs');
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('stats: median and quantile interpolate', () => {
  assert.equal(S.median([4, 1, 3, 2]), 2.5);
  assert.equal(S.median([5, 1, 9]), 5);
  assert.equal(S.quantile([0, 10], 0.25), 2.5);
  assert.equal(S.mean([1, 2, 6]), 3);
  assert.equal(S.mean([]), null);
});

test('stats: exact binomial tails match hand-worked values', () => {
  // 10 fair coin flips: P(X >= 9) = 11/1024, P(X <= 5) = 638/1024.
  const b = S.binomTails(9, 10, 0.5);
  near(b.ge, 11 / 1024, 1e-12);
  near(S.binomTails(5, 10, 0.5).le, 638 / 1024, 1e-12);
  near(b.two, 22 / 1024, 1e-12);
  assert.equal(S.binomTails(5, 10, 0.5).two, 1);
  // 22 women out of 50 winners against a 50% share is nowhere near unusual.
  assert.ok(S.binomTails(22, 50, 0.5).two > 0.4);
});

test('stats: the random generator is seeded, so results repeat exactly', () => {
  const a = S.rngFor('x'), b = S.rngFor('x'), c = S.rngFor('y');
  const seqA = [a(), a(), a()], seqB = [b(), b(), b()], seqC = [c(), c(), c()];
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, seqC);
  assert.ok(seqA.every(v => v >= 0 && v < 1));
  const rows = Array.from({ length: 60 }, (_, i) => ({ a: i % 3 === 0, s: i % 6, v: (i * 7) % 11 }));
  assert.equal(S.permStrat('same-label', rows, 500).p, S.permStrat('same-label', rows, 500).p);
});

test('stats: permutation test finds a real gap and ignores noise', () => {
  // 20 seasons of 3 finalists; the "winner" always has the top value: a real gap.
  const real = [], noise = [];
  const r = S.rngFor('fixture');
  for (let s = 0; s < 20; s++) for (let i = 0; i < 3; i++) {
    real.push({ a: i === 0, s, v: i === 0 ? 10 + r() : r() });
    noise.push({ a: i === 0, s, v: r() });
  }
  const t = S.permStrat('real', real, 2000);
  assert.ok(t.p < 0.001, `real gap p = ${t.p}`);
  assert.equal(t.nA, 20); assert.equal(t.nB, 40);
  near(t.diff, t.meanA - t.meanB, 1e-9);
  assert.ok(t.diff > 9);
  assert.ok(S.permStrat('noise', noise, 2000).p > 0.05);
});

test('stats: shuffling stays inside each season', () => {
  // Winners sit in high-scoring seasons, but inside each season everyone is equal: no within-season gap.
  const rows = [];
  for (let s = 0; s < 10; s++) for (let i = 0; i < 4; i++) rows.push({ a: s < 5 && i === 0, s, v: s < 5 ? 100 : 0 });
  const t = S.permStrat('strata', rows, 1000);
  assert.ok(t.diff > 50);        // raw means differ a lot…
  assert.equal(t.p, 1);          // …but no shuffle inside a season can change them
});

test('stats: several-group test', () => {
  const r = S.rngFor('groups');
  const differ = [], alike = [];
  for (let i = 0; i < 60; i++) { differ.push({ g: i % 3, v: (i % 3) * 5 + r() }); alike.push({ g: i % 3, v: r() }); }
  assert.ok(S.permGroups('differ', differ, 2000).p < 0.001);
  assert.ok(S.permGroups('alike', alike, 2000).p > 0.05);
});

test('stats: paired sign-flip test', () => {
  const up = Array.from({ length: 20 }, (_, i) => 1 + (i % 4));          // every pair went up
  const mixed = Array.from({ length: 20 }, (_, i) => (i % 2 ? 3 : -3));  // half up, half down
  const t = S.signFlip('up', up, 5000);
  assert.ok(t.p < 0.001, `p = ${t.p}`);
  assert.equal(t.n, 20);
  assert.equal(t.mean, 2.5);
  assert.equal(S.signFlip('mixed', mixed, 5000).p, 1);
});

test('stats: bootstrap interval brackets the mean and narrows with more data', () => {
  const r = S.rngFor('boot-fixture');
  const small = Array.from({ length: 20 }, () => 50 + (r() - 0.5) * 40);
  const big = Array.from({ length: 2000 }, () => 50 + (r() - 0.5) * 40);
  const [lo, hi] = S.bootCI('small', small), [lo2, hi2] = S.bootCI('big', big);
  assert.ok(lo < S.mean(small) && S.mean(small) < hi);
  assert.ok(lo2 < S.mean(big) && S.mean(big) < hi2);
  assert.ok(hi2 - lo2 < (hi - lo) / 3);
  assert.ok(hi - lo > 4 && hi - lo < 25);   // sd about 11.5, n 20: about ±5
  assert.deepEqual(S.bootCI('const', [7, 7, 7, 7]), [7, 7]);
});

test('stats: the cut-off for calling a difference is 1%', () => {
  assert.equal(S.ALPHA, 0.01);
  assert.equal(S.ITERS, 10000);
});
