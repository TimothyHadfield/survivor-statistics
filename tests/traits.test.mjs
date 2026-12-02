// data/traits-analysis.json (scripts/derive-traits.mjs): facts checked against outside sources, and the numbers the
// Traits page shows recomputed here in a second, independent way from data/traits.json + data/core.json.
// Works for the 3 pilot seasons and for all 50. The statistics themselves are tested in traits-stats.test.mjs.
// TRAITS_ANALYSIS lets a check point these tests at a deliberately damaged copy (every test must then fail).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as S from '../scripts/traits-stats.mjs';

const read = f => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url)));
const A = process.env.TRAITS_ANALYSIS ? JSON.parse(fs.readFileSync(process.env.TRAITS_ANALYSIS, 'utf8')) : read('traits-analysis.json');
const T = read('traits.json'), REL = read('traits-reliability.json'), core = read('core.json'), ERAS = read('seasons.json').eras;

const season = Object.fromEntries(core.seasons.map(s => [s.vs, s]));
const app = (id, vs) => core.players[id].seasons.find(s => s.vs === vs);
const bySeason = {};
for (const r of T.rows) (bySeason[r.vs] ||= []).push(r);
const rated = Object.keys(bySeason).sort();
const NT = T.traits.length, each = f => T.traits.map((t, i) => f(i, t));
const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const near = (a, b, tol, what) => assert.ok(a != null && b != null && Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);
const same = (a, b, tol, what) => (b == null ? assert.equal(a, null, what) : near(a, b, tol, what));
// Share of the cast below, ties counting half: the same thing as (mid-rank − 0.5) / n, written differently.
const pctl = (vals, v) => (vals.filter(x => x < v).length + vals.filter(x => x === v).length / 2) / vals.length;
const thirdOf = p => (p < 1 / 3 - 1e-9 ? 0 : p > 2 / 3 + 1e-9 ? 2 : 1);
const finish = r => (season[r.vs].cast - app(r.id, r.vs).place) / (season[r.vs].cast - 1);
/** The castaways scored on trait i, season by season, leaving out seasons with too few of them. */
const groups = i => rated.map(vs => bySeason[vs].filter(r => r.s[i] != null)).filter(rows => rows.length >= A.minGroup);
const MIN_ROWS = 20; // a trait needs this many scored castaways before it is tested (derive-traits.mjs)

// ---------------------------------------------------------------- ground truth, opened 2026-12-01
// cast, players who made the merge, jury size, finalists, winner. From each season's Wikipedia page:
//   https://en.wikipedia.org/wiki/Survivor:_Borneo             16 cast, 10 merged, jury 7, final 2, Richard Hatch (4-3)
//   https://en.wikipedia.org/wiki/Survivor:_Africa             16 cast, 10 merged, jury 7, final 2, Ethan Zohn (5-2)
//   https://en.wikipedia.org/wiki/Survivor:_Cook_Islands       20 cast, 9 merged, jury 9 (3 of them voted out before
//                                                              the merge), final 3, Yul Kwon (5-4-0)
//   https://en.wikipedia.org/wiki/Survivor:_Cagayan            18 cast, 11 merged, jury 9, final 2, Tony Vlachos (8-1)
//   https://en.wikipedia.org/wiki/Survivor:_Edge_of_Extinction 18 cast, 13 at the merge (Rick back) + Chris back later
//                                                              = 14 played after it, jury 13, final 3, Chris Underwood (9-4-0)
//   https://en.wikipedia.org/wiki/Survivor:_Winners_at_War     20 cast, 12 at the merge (Tyson back) + Natalie back later
//                                                              = 13, jury 16, final 3, Tony Vlachos (12-4-0)
//   https://en.wikipedia.org/wiki/Survivor_45                  18 cast, 12 merged, jury 8, final 3, Dee Valladares (5-3-0)
//   https://en.wikipedia.org/wiki/Survivor_48                  18 cast, 12 merged, jury 8, final 3, Kyle Fraser (5-2-1)
// "phase" is this page's "reached the jury phase": jurors + finalists, except that in the two Edge of Extinction
// seasons (38, 40) everyone voted out became a juror, so there it is the players who were in the game after the merge.
const TRUTH = [
  { vs: 'US01', cast: 16, merge: 10, jury: 7, final: 2, phase: 9, winner: 'Richard Hatch' },
  { vs: 'US03', cast: 16, merge: 10, jury: 7, final: 2, phase: 9, winner: 'Ethan Zohn' },
  { vs: 'US13', cast: 20, merge: 9, jury: 9, final: 3, phase: 12, winner: 'Yul Kwon' },
  { vs: 'US28', cast: 18, merge: 11, jury: 9, final: 2, phase: 11, winner: 'Tony Vlachos' },
  { vs: 'US38', cast: 18, merge: 14, jury: 13, final: 3, phase: 14, winner: 'Chris Underwood' },
  { vs: 'US40', cast: 20, merge: 13, jury: 16, final: 3, phase: 13, winner: 'Tony Vlachos' },
  { vs: 'US45', cast: 18, merge: 12, jury: 8, final: 3, phase: 11, winner: 'Dee Valladares' },
  { vs: 'US48', cast: 18, merge: 12, jury: 8, final: 3, phase: 11, winner: 'Kyle Fraser' },
];

test('traits: how far each cast got matches Wikipedia (8 seasons: cast, merge, jury phase, final, one winner)', () => {
  const stage = Object.fromEntries(A.stages.map(s => [s.vs, s.c]));
  for (const t of TRUTH) {
    assert.deepEqual(stage[t.vs], [t.cast, t.merge, t.phase, t.final, 1], `${t.vs} [cast, merge, jury phase, final, won]`);
    if (!['US38', 'US40'].includes(t.vs)) assert.equal(t.phase, t.jury + t.final, `${t.vs}: jury + finalists`);
  }
  assert.equal(A.stages.length, core.seasons.length);
  for (const s of A.stages) {
    const [cast, merge, phase, fin, won] = s.c;
    assert.equal(cast, season[s.vs].cast, `${s.vs} cast size`);
    assert.equal(won, 1, `${s.vs} has one winner`);
    assert.ok(fin >= 2 && fin <= 3 && fin <= phase && phase < cast && merge < cast && merge >= fin, `${s.vs} stage counts make sense: ${s.c}`);
    assert.equal(s.rated, bySeason[s.vs]?.length ?? 0, `${s.vs} rated count`);
  }
});

test('traits: the winners on the page are the real winners, each with their own ratings', () => {
  for (const t of TRUTH) assert.equal(core.players[season[t.vs].winnerId].full, t.winner, `${t.vs} winner`);
  const expected = rated.filter(vs => bySeason[vs].some(r => r.id === season[vs].winnerId));
  assert.deepEqual(A.winners.list.map(w => w.vs).sort(), expected);
  for (const w of A.winners.list) {
    assert.equal(w.id, season[w.vs].winnerId, `${w.vs} winner id`);
    assert.equal(app(w.id, w.vs).winner, true);
    assert.deepEqual(w.s, bySeason[w.vs].find(r => r.id === w.id).s, `${w.vs} winner's ratings`);
  }
});

test('traits: season 51 appears nowhere, and the counts match the ratings file', () => {
  const text = JSON.stringify(A);
  assert.ok(!/US51|"n":51\b/.test(text), 'no season 51');
  assert.ok(T.rows.every(r => season[r.vs] && season[r.vs].n <= 50), 'every rated row is in seasons 1–50');
  assert.equal(A.seasonsTotal, 50);
  assert.equal(A.seasonsRated, rated.length);
  assert.equal(A.rows, T.rows.length);
  assert.deepEqual(A.traits.map(t => t.key), T.traits.map(t => t.key));
  assert.equal(NT, 12);
  each((i, t) => assert.equal(A.traits[i].rated, T.rows.filter(r => r.s[i] != null).length, `${t.key} rated count`));
  assert.ok(A.iters >= 2000, 'at least 2,000 shuffles');
  assert.equal(A.fdr, 0.1);
});

test('traits: every survival link, recomputed here from the ratings and finish places', () => {
  each((i, t) => {
    let sxy = 0, sxx = 0, syy = 0, n = 0;
    const gs = groups(i);
    for (const rows of gs) {
      const vals = rows.map(r => r.s[i]), xs = vals.map(v => pctl(vals, v)), ys = rows.map(finish), mx = avg(xs), my = avg(ys);
      rows.forEach((_, k) => { sxy += (xs[k] - mx) * (ys[k] - my); sxx += (xs[k] - mx) ** 2; syy += (ys[k] - my) ** 2; n++; });
    }
    const l = A.survival[i];
    assert.equal(l.n, n, `${t.key} n`);
    assert.equal(l.seasons, gs.length, `${t.key} seasons`);
    const tested = gs.length >= 2 && n >= MIN_ROWS;
    same(l.plain.r, tested ? sxy / Math.sqrt(sxx * syy) : null, 0.0011, `${t.key} r`);
    for (const x of [l.plain, l.ctl, l.pre.plain, l.pre.ctl, l.post.plain, l.post.ctl]) {
      assert.equal(x.r == null, x.p == null);
      if (x.r != null) assert.ok(x.r >= -1 && x.r <= 1 && x.p >= 1 / (A.iters + 1) - 1e-9 && x.p <= 1, `${t.key} r ${x.r}, p ${x.p}`);
    }
    assert.ok(l.post.n <= l.pre.n && l.pre.n <= n, `${t.key}: the after-merge group is part of the whole`);
  });
});

test('traits: thirds are counted inside each cast and add up', () => {
  const wins = A.winners.list.length;
  each((i, t) => {
    const bins = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; // n, reached the final, won
    for (const rows of groups(i)) {
      const vals = rows.map(r => r.s[i]);
      for (const r of rows) { const b = bins[thirdOf(pctl(vals, r.s[i]))], a = app(r.id, r.vs); b[0]++; b[1] += a.finalist ? 1 : 0; b[2] += a.winner ? 1 : 0; }
    }
    const th = A.survival[i].thirds;
    th.plain.forEach((row, b) => assert.deepEqual([row[0], row[3], row[4]], bins[b], `${t.key} third ${b}: n, final, won`));
    for (const side of [th.plain, th.ctl]) {
      assert.equal(side.reduce((s, row) => s + row[0], 0), A.survival[i].n, `${t.key}: thirds add up to n`);
      for (const [n, merge, phase, fin, won] of side) assert.ok(merge <= n && phase <= n && fin <= phase && won <= fin, `${t.key}: ${[n, merge, phase, fin, won]}`);
      assert.ok(side.reduce((s, row) => s + row[4], 0) <= wins);
    }
    // Controlling for text volume re-sorts the same people: every column total stays the same.
    for (let k = 0; k < 5; k++) assert.equal(th.ctl.reduce((s, row) => s + row[k], 0), th.plain.reduce((s, row) => s + row[k], 0), `${t.key} column ${k}`);
  });
});

test('traits: the false-alarm control and the verdict words follow the stated rules', () => {
  for (const [name, fam] of [['survival', A.survival], ['winner vs cast', A.winners.vsCast]]) {
    for (const side of ['plain', 'ctl']) {
      const { pass } = S.bh(fam.map(l => l[side].p), A.fdr);
      fam.forEach((l, i) => assert.equal(!!l[side].sig, pass[i], `${name} ${T.traits[i].key} ${side}`));
    }
  }
  const word = (i, l) => (A.traits[i].grey ? 'disagree' : l.plain.r == null ? 'few'
    : l.plain.sig && l.ctl.sig && Math.sign(l.plain.r) === Math.sign(l.ctl.r) ? (Math.abs(l.ctl.r) < Math.abs(l.plain.r) / 2 ? 'shrinks' : 'holds')
      : l.plain.sig ? 'fades' : l.ctl.sig ? 'hidden' : 'none');
  assert.equal(A.shrink, 0.5);
  A.survival.forEach((l, i) => assert.equal(l.verdict, word(i, l), `${T.traits[i].key} verdict`));
  A.winners.vsCast.forEach((l, i) => assert.equal(l.verdict, l.winners < A.minCount ? 'few' : word(i, l), `${T.traits[i].key} winner verdict`));
});

test('traits: a trait the readers disagree on is greyed and never makes a headline', () => {
  assert.equal(A.agreeMin, 0.5);
  each((i, t) => {
    const rho = REL.traits[t.key]?.rho ?? null, a = A.traits[i];
    assert.equal(a.rho, rho, `${t.key} agreement`);
    assert.equal(a.grey, !(rho >= 0.5), `${t.key} grey`);
    if (a.grey) {
      assert.equal(A.survival[i].verdict, 'disagree');
      assert.ok(['disagree', 'few'].includes(A.winners.vsCast[i].verdict));
      assert.ok(!A.winners.vsFinal[i].sig && !A.time.returnees[i].sig);
    }
    // Hindsight test: shown only with enough cases; "drop" = early-text scores track the finish clearly less.
    const hs = REL.hindsight?.[t.key];
    assert.equal(a.hind != null, !!hs && hs.n >= 15, `${t.key}: hindsight shown only with enough cases`);
    if (a.hind) {
      assert.deepEqual([a.hind.n, a.hind.early, a.hind.full], [hs.n, hs.earlyWithFinish, hs.fullWithFinish]);
      const d = Math.abs(hs.fullWithFinish) - Math.abs(hs.earlyWithFinish);
      assert.equal(a.hind.flag, d > 0.0999 ? 'drop' : d < -0.0999 ? 'rise' : 'same', `${t.key} hindsight flag`);
    }
  });
});

test('traits: nothing from fewer than ten cases is marked as a finding', () => {
  assert.equal(A.minCount, 10);
  const W = A.winners;
  each((i, t) => {
    if (W.vsCast[i].winners < 10) assert.equal(W.vsCast[i].verdict, 'few', `${t.key} winner vs cast`);
    if (W.vsFinal[i].finals < 10) assert.equal(W.vsFinal[i].sig, false, `${t.key} winner vs finalists`);
    if (A.time.returnees[i].n < 10) assert.equal(A.time.returnees[i].sig, false, `${t.key} returnees`);
    const f = W.vsFinal[i];
    assert.equal(f.higher + f.tied + f.lower, f.pairs, `${t.key}: pairs add up`);
    assert.ok(f.finals <= W.list.length && f.pairs <= f.finals * 2);
    assert.ok(A.time.returnees[i].up + A.time.returnees[i].down <= A.time.returnees[i].n);
  });
  if (W.list.length < 10) assert.ok(W.list.every(w => w.dist == null && w.far.length === 0), 'no typical / unusual winner from under ten winners');
});

test('traits: winner minus cast average, and the average winner, recomputed', () => {
  for (const w of A.winners.list) {
    each((i, t) => {
      const cast = bySeason[w.vs].filter(r => r.s[i] != null).map(r => r.s[i]);
      same(w.d[i], w.s[i] == null ? null : w.s[i] - avg(cast), 0.0051, `${w.vs} ${t.key} winner minus cast`);
    });
  }
  each((i, t) => same(A.winners.avg[i], avg(A.winners.list.filter(w => w.s[i] != null).map(w => w.s[i])), 0.0051, `${t.key} average winner`));
});

test('traits: over time — season averages recomputed, eras are the Seasons page eras', () => {
  assert.deepEqual(A.time.seasons.map(s => s.vs), rated);
  for (const s of A.time.seasons) {
    assert.equal(s.n, season[s.vs].n);
    const w = bySeason[s.vs].find(r => r.id === season[s.vs].winnerId);
    each((i, t) => {
      const col = bySeason[s.vs].filter(r => r.s[i] != null).map(r => r.s[i]);
      assert.equal(s.k[i], col.length, `${s.vs} ${t.key} count`);
      same(s.m[i], avg(col), 0.0051, `${s.vs} ${t.key} cast average`);
      assert.equal(s.w[i], w ? w.s[i] : null, `${s.vs} ${t.key} winner`);
      if (s.m[i] != null) assert.ok(s.m[i] >= 1 && s.m[i] <= 5);
    });
  }
  assert.deepEqual(A.eras.map(e => [e.key, e.from, e.to]), ERAS.map(e => [e.key, e.from, e.to]));
  A.eras.forEach((e, k) => assert.equal(A.time.eras[k].seasons, rated.filter(vs => season[vs].n >= e.from && season[vs].n <= e.to).length, `${e.name} seasons`));
  assert.equal(A.time.eras.reduce((s, e) => s + e.seasons, 0), rated.length, 'every rated season is in exactly one era');
  // Returning players: only people rated in their first season and a later one.
  const twice = Object.values(Object.groupBy(T.rows, r => r.id)).filter(rs => rs.length > 1 && rs.some(r => r.vs === core.players[r.id].seasons[0].vs));
  assert.equal(A.time.players, twice.length);
  each((i, t) => assert.ok(A.time.returnees[i].n <= twice.length, `${t.key} returnee pairs`));
});

test('traits: base rates are the rated castaways who got that far', () => {
  const rows = T.rows.map(r => app(r.id, r.vs));
  assert.equal(A.base[0], T.rows.length);
  assert.equal(A.base[3], rows.filter(a => a.finalist).length);
  assert.equal(A.base[4], rows.filter(a => a.winner).length);
  const stage = Object.fromEntries(A.stages.map(s => [s.vs, s]));
  const full = rated.every(vs => stage[vs].rated === stage[vs].c[0]);
  for (let k = 0; k < 5; k++) {
    const all = rated.reduce((s, vs) => s + stage[vs].c[k], 0);
    assert.ok(full ? A.base[k] === all : A.base[k] <= all, `stage ${k}: ${A.base[k]} rated vs ${all} in those casts`);
  }
});
