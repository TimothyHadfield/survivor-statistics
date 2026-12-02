// The statistics behind the Traits page (scripts/traits-stats.mjs), each checked on a small example with a known answer.
// TRAITS_STATS lets a check point these tests at a deliberately broken copy (every test must then fail).
import test from 'node:test';
import assert from 'node:assert/strict';

const S = await import(process.env.TRAITS_STATS || '../scripts/traits-stats.mjs');
const near = (a, b, tol, what = '') => assert.ok(a != null && Math.abs(a - b) <= tol, `${what} ${a} is not within ${tol} of ${b}`);
const corr = (x, y) => S.withinCorr([{ x, y }]).r;

test('traits stats: ranks share ties, percentiles sit inside 0–1, missing scores stay missing', () => {
  assert.deepEqual(S.midRanks([10, 20, 20, 40]), [1, 2.5, 2.5, 4]);
  assert.deepEqual(S.pctlWithin([10, null, 20, 20, 40]), [0.125, null, 0.5, 0.5, 0.875]);
  assert.deepEqual(S.pctlWithin([null, null]), [null, null]);
  assert.deepEqual(S.pctlWithin([3]), [0.5]);
});

test('traits stats: thirds split a cast 3 / 3 / 3, and ties never invent a difference', () => {
  const nine = S.pctlWithin([1, 2, 3, 4, 5, 6, 7, 8, 9]).map(S.third);
  assert.deepEqual(nine, [0, 0, 0, 1, 1, 1, 2, 2, 2]);
  assert.deepEqual(S.pctlWithin([5, 1, 3, 2, 6, 4]).map(S.third), [2, 0, 1, 0, 2, 1]);
  assert.deepEqual(S.pctlWithin([3, 3, 3, 3]).map(S.third), [1, 1, 1, 1]);   // everyone equal: all "middle"
  assert.deepEqual(S.pctlWithin([1, 3, 3, 3, 3, 5]).map(S.third), [0, 1, 1, 1, 1, 2]);
  assert.equal(S.third(null), null);
});

test('traits stats: text volume is the average of two within-cast percentiles', () => {
  const v = S.volumePctl([{ chars: 100, mentions: 1 }, { chars: 300, mentions: 9 }, { chars: 200, mentions: 5 }, { chars: null, mentions: 3 }]);
  // chars ranks 2,4,3,1 and mentions ranks 1,4,3,2 of 4 -> percentiles (rank − 0.5) / 4
  assert.deepEqual(v, [(0.375 + 0.125) / 2, 0.875, 0.625, (0.125 + 0.375) / 2]);
});

test('traits stats: the correlation is taken inside seasons, not across them', () => {
  // Hand-worked: centred x is [-1,0,1] twice; centred y is [-1,0,1] and [-1,-1,2]. sxy 5, sxx 4, syy 8.
  const g = [{ x: [0, 1, 2], y: [0, 1, 2] }, { x: [0, 1, 2], y: [0, 0, 3] }];
  near(S.withinCorr(g).r, 5 / Math.sqrt(32), 1e-12);
  assert.equal(S.withinCorr(g).n, 6);
  // A season where everything is higher adds nothing: the same answer after shifting one season by 100.
  near(S.withinCorr([g[0], { x: [100, 101, 102], y: [500, 500, 503] }]).r, 5 / Math.sqrt(32), 1e-12);
  // Opposite links in two seasons cancel exactly.
  near(S.withinCorr([{ x: [1, 2, 3], y: [1, 2, 3] }, { x: [1, 2, 3], y: [103, 102, 101] }]).r, 0, 1e-12);
  assert.equal(S.withinCorr([{ x: [2, 2, 2], y: [1, 2, 3] }]).r, null);
});

test('traits stats: the shuffle p-value matches the exact answer on a case small enough to count by hand', () => {
  // One season of three, perfectly ordered. Of the 6 orderings only 2 (same and reversed) are as extreme: p = 1/3.
  const t = S.permWithin('exact', [{ x: [1, 2, 3], y: [1, 2, 3] }], 20000);
  near(t.r, 1, 1e-12);
  near(t.p, 1 / 3, 0.015, 'p');
  // Two seasons of three: 36 orderings, 2 as extreme: p = 1/18.
  near(S.permWithin('exact2', [{ x: [1, 2, 3], y: [1, 2, 3] }, { x: [1, 2, 3], y: [4, 5, 6] }], 20000).p, 1 / 18, 0.008, 'p');
  assert.equal(S.permWithin('same', [{ x: [1, 2, 3], y: [3, 1, 2] }], 500).p, S.permWithin('same', [{ x: [1, 2, 3], y: [3, 1, 2] }], 500).p);
});

test('traits stats: the shuffle test finds a real within-season link and ignores a between-season one', () => {
  const r = S.rngFor('fixture'), real = [];
  for (let s = 0; s < 20; s++) {
    const x = Array.from({ length: 16 }, () => r());
    real.push({ x, y: x.map(v => v + r() * 0.8) });
  }
  const t = S.permWithin('real', real, 2000);
  assert.ok(t.p < 0.001 && t.r > 0.5, `real link r ${t.r} p ${t.p}`);
  assert.equal(t.n, 320); assert.equal(t.groups, 20);
  // 80 made-up shows where later seasons score higher on both sides but, inside a season, the two are unrelated.
  // Pooled it looks like a huge link every time; the within-season test should cry wolf about 5% of the time.
  let wolf = 0;
  for (let k = 0; k < 80; k++) {
    const gs = [];
    for (let s = 0; s < 8; s++) gs.push({ x: Array.from({ length: 12 }, () => r() + s), y: Array.from({ length: 12 }, () => r() + s) });
    assert.ok(corr(gs.flatMap(g => g.x), gs.flatMap(g => g.y)) > 0.9);
    if (S.permWithin('null' + k, gs, 400).p < 0.05) wolf++;
  }
  assert.ok(wolf <= 10, `false alarms in 80 null shows: ${wolf} (expected about 4)`);
});

test('traits stats: the controlled correlation equals the textbook partial correlation', () => {
  const x = [2, 4, 5, 7, 9, 12, 13, 15], y = [1, 5, 4, 9, 8, 14, 11, 18], z = [1, 2, 3, 4, 5, 6, 7, 8];
  const rxy = corr(x, y), rxz = corr(x, z), ryz = corr(y, z);
  const want = (rxy - rxz * ryz) / Math.sqrt((1 - rxz ** 2) * (1 - ryz ** 2));
  const got = S.partialWithin([{ x, y, z }]);
  near(got.r, want, 1e-10);
  // What is left of x has nothing to do with z any more.
  near(corr(got.rx[0], z), 0, 1e-10);
  // Controlling for something unrelated changes nothing much; controlling for x itself leaves nothing.
  assert.equal(S.partialWithin([{ x, y, z: x }]).r, null);
});

test('traits stats: a link that is only text volume vanishes when volume is controlled; a real one stays', () => {
  const r = S.rngFor('volume'), onlyVolume = [], direct = [];
  for (let s = 0; s < 25; s++) {
    const z = Array.from({ length: 16 }, () => r());
    // Trait and finish both follow volume, and nothing else joins them.
    onlyVolume.push({ z, x: z.map(v => v + r() * 0.5), y: z.map(v => v + r() * 0.5) });
    const x = z.map(v => v + r() * 0.5);
    direct.push({ z, x, y: x.map((v, i) => v + z[i] + r() * 0.5) });
  }
  const plain = S.permWithin('vol', onlyVolume, 2000), ctl = S.permWithinControlled('vol:ctl', onlyVolume, 2000);
  assert.ok(plain.p < 0.001 && plain.r > 0.4, `plain r ${plain.r} p ${plain.p}`);
  assert.ok(ctl.p > 0.05 && Math.abs(ctl.r) < 0.12, `controlled r ${ctl.r} p ${ctl.p}`);
  const kept = S.permWithinControlled('direct:ctl', direct, 2000);
  assert.ok(kept.p < 0.001 && kept.r > 0.4, `direct link, controlled: r ${kept.r} p ${kept.p}`);
  near(kept.r, S.partialWithin(direct).r, 1e-12);
  // Calibration: 80 small made-up shows where volume is the only thing joining trait and finish.
  // The plain test fires on most of them; the controlled one should fire about 5% of the time.
  let plainHits = 0, ctlHits = 0;
  for (let k = 0; k < 80; k++) {
    const gs = [];
    for (let s = 0; s < 8; s++) { const z = Array.from({ length: 12 }, () => r()); gs.push({ z, x: z.map(v => v + r() * 0.6), y: z.map(v => v + r() * 0.6) }); }
    if (S.permWithin('cal' + k, gs, 400).p < 0.05) plainHits++;
    if (S.permWithinControlled('cal:ctl' + k, gs, 400).p < 0.05) ctlHits++;
  }
  assert.ok(plainHits >= 60, `plain test fired on ${plainHits} of 80`);
  assert.ok(ctlHits <= 10, `controlled test fired on ${ctlHits} of 80 (expected about 4)`);
});

test('traits stats: false-discovery control (Benjamini-Hochberg) on worked examples', () => {
  // Twelve p-values at 10%: the cut-offs are 0.0083, 0.0167, 0.025 ... so only the two smallest pass.
  const ps = [0.041, 0.001, 0.205, 0.008, 0.039, 0.042, 0.06, 0.074, 0.212, 0.216, 0.222, 0.251];
  const a = S.bh(ps, 0.1);
  assert.deepEqual(a.pass, [false, true, false, true, false, false, false, false, false, false, false, false]);
  assert.equal(a.m, 12);
  near(a.adj[1], 0.012, 1e-12); near(a.adj[3], 0.048, 1e-12);
  near(a.adj[4], 0.042 * 12 / 5, 1e-12); // 0.039's own value is 0.156, but a larger p-value passes at 0.1008
  // Step-up: 0.011 misses its own cut-off (0.01) yet passes because a larger p-value makes its own cut-off.
  assert.deepEqual(S.bh([0.011, 0.02, 0.03, 0.04, 0.05], 0.05).pass, [true, true, true, true, true]);
  assert.deepEqual(S.bh([0.011, 0.02, 0.03, 0.04, 0.051], 0.05).pass, [true, true, true, true, false]);
  assert.deepEqual(S.bh([0.011, 0.021, 0.031, 0.041, 0.051], 0.05).pass, [false, false, false, false, false]);
  // A trait with no test is left out of the count.
  const b = S.bh([null, 0.04, 0.9], 0.1);
  assert.deepEqual(b.pass, [false, true, false]); assert.equal(b.m, 2); assert.equal(b.adj[0], null);
  assert.equal(S.FDR_Q, 0.1);
  assert.ok(S.ITERS >= 2000);
});

test('traits stats: winner against the finalists they beat, counted and tested', () => {
  // Three two-person finals, the winner rated higher each time. 8 equally likely outcomes, 2 as extreme: p = 1/4.
  const t = S.withinFinal('finals', [{ w: 4, others: [3] }, { w: 5, others: [2] }, { w: 3.5, others: [3] }], 20000);
  assert.deepEqual([t.finals, t.pairs, t.higher, t.tied, t.lower, t.top], [3, 3, 3, 0, 0, 3]);
  assert.equal(t.stat, 1);
  near(t.p, 0.25, 0.012, 'p');
  // Three-person final: above one, level with the other = (1 + 0.5) / 2.
  const u = S.withinFinal('mixed', [{ w: 3, others: [2, 3] }, { w: 2, others: [4, 5] }], 500);
  near(u.stat, (0.75 + 0) / 2, 1e-12);
  assert.deepEqual([u.higher, u.tied, u.lower, u.top], [1, 1, 2, 0]);
  // All level: exactly chance.
  const v = S.withinFinal('ties', [{ w: 3, others: [3, 3] }, { w: 2, others: [2] }], 500);
  assert.equal(v.stat, 0.5); assert.equal(v.p, 1);
  // Finals where the winner has no score, or nobody to compare with, are not counted.
  assert.equal(S.withinFinal('none', [{ w: null, others: [3] }, { w: 3, others: [] }], 100).finals, 0);
  // Many finals with the winner on top: far from chance.
  assert.ok(S.withinFinal('many', Array.from({ length: 30 }, () => ({ w: 5, others: [3, 4] })), 5000).p < 0.001);
});

test('traits stats: paired sign-flip test and the season bootstrap', () => {
  const up = Array.from({ length: 20 }, (_, i) => 1 + (i % 4));
  const t = S.signFlip('up', up, 5000);
  assert.ok(t.p < 0.001); assert.equal(t.n, 20); assert.equal(t.mean, 2.5);
  assert.equal(S.signFlip('mixed', Array.from({ length: 20 }, (_, i) => (i % 2 ? 3 : -3)), 2000).p, 1);
  assert.deepEqual(S.signFlip('empty', []), { mean: null, n: 0, p: null });
  // Bootstrap over seasons: brackets the value, and is a single point when every season is the same.
  const r = S.rngFor('boot'), gs = [];
  for (let s = 0; s < 30; s++) { const x = Array.from({ length: 12 }, () => r()); gs.push({ x, y: x.map(v => v + r()) }); }
  const full = S.withinCorr(gs).r, [lo, hi] = S.bootGroups('b', gs, g => S.withinCorr(g).r, 500);
  assert.ok(lo < full && full < hi && hi - lo > 0.02 && hi - lo < 0.4, `${lo} ${full} ${hi}`);
  const same = Array.from({ length: 5 }, () => ({ x: [1, 2, 3], y: [1, 2, 4] }));
  const [a, b] = S.bootGroups('same', same, g => S.withinCorr(g).r, 100);
  near(a, b, 1e-12); near(a, S.withinCorr(same).r, 1e-12);
  near(S.sd([2, 4, 4, 4, 5, 5, 7, 9]), Math.sqrt(32 / 7), 1e-12);
});
