// Rated traits panels (js/traits-widget.js): pure helpers on synthetic data with known answers,
// plus invariants on data/traits.json (works for the 3 pilot seasons and for all 50).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { castRank, percentile, appearances, castAverage, ordinal } from '../js/traits-widget.js';

const read = f => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url)));
const traits = read('traits.json');
const core = read('core.json');

test('castRank: highest is 1st, ties share a rank, nulls are skipped', () => {
  const s = [3, null, 5, 3, 1, 4];
  assert.deepEqual(castRank(s, 2), { rank: 1, tied: 1, n: 5 });
  assert.deepEqual(castRank(s, 5), { rank: 2, tied: 1, n: 5 });
  assert.deepEqual(castRank(s, 0), { rank: 3, tied: 2, n: 5 }); // two 3s both "T-3rd"
  assert.deepEqual(castRank(s, 3), { rank: 3, tied: 2, n: 5 });
  assert.deepEqual(castRank(s, 4), { rank: 5, tied: 1, n: 5 }); // 4th place is skipped after the tie
  assert.equal(castRank(s, 1), null);
});

test('percentile: share of rated castmates below, ties count half, 0-1', () => {
  const s = [3, null, 5, 3, 1, 4];
  assert.equal(percentile(s, 2), 1);           // above all 4 others
  assert.equal(percentile(s, 4), 0);           // below all
  assert.equal(percentile(s, 0), 1.5 / 4);     // above the 1, tied with one 3
  assert.equal(percentile(s, 1), null);
  assert.equal(percentile([2, null], 0), null); // nobody to compare with
});

test('appearances: a returning player\'s rows come back in season order', () => {
  const rows = [{ id: 'A', vs: 'US40' }, { id: 'B', vs: 'US28' }, { id: 'A', vs: 'US28' }, { id: 'A', vs: 'US34' }];
  const n = { US28: 28, US34: 34, US40: 40 };
  assert.deepEqual(appearances(rows, 'A', n).map(r => r.vs), ['US28', 'US34', 'US40']);
  assert.deepEqual(appearances(rows, 'C', n), []);
});

test('castAverage: mean over scored rows only, with the count', () => {
  const rows = [{ s: [2, null] }, { s: [4, null] }, { s: [null, null] }];
  assert.deepEqual(castAverage(rows, 0), { avg: 3, n: 2 });
  assert.equal(castAverage(rows, 1), null);
});

test('ordinal', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 112].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '112th']);
});

test('traits.json: 12 traits, every row has 12 scores (1-5 or null) and 12 evidence flags (0-2)', () => {
  assert.equal(traits.traits.length, 12);
  assert.ok(traits.rows.length > 0);
  for (const r of traits.rows) {
    assert.equal(r.s.length, 12, r.id + r.vs);
    assert.equal(r.e.length, 12, r.id + r.vs);
    r.s.forEach((v, k) => {
      assert.ok(v === null || (typeof v === 'number' && v >= 1 && v <= 5), `${r.id} ${r.vs} trait ${k}: ${v}`);
      if (v !== null) assert.ok([1, 2].includes(r.e[k]), `${r.id} ${r.vs} trait ${k}: scored but flag ${r.e[k]}`);
    });
    r.e.forEach(v => assert.ok([0, 1, 2].includes(v)));
    if (r.shift) for (const [k, v] of Object.entries(r.shift)) {
      assert.ok(traits.traits.some(t => t.key === k), 'shift key ' + k);
      assert.ok(v === 1 || v === -1);
    }
  }
});

test('traits.json: every row\'s castaway played that season (core.json), no duplicates', () => {
  const seen = new Set();
  for (const r of traits.rows) {
    const p = core.players[r.id];
    assert.ok(p, 'unknown castaway ' + r.id);
    assert.ok(p.seasons.some(s => s.vs === r.vs), `${r.id} did not play ${r.vs}`);
    assert.ok(!seen.has(r.id + r.vs), 'duplicate ' + r.id + r.vs);
    seen.add(r.id + r.vs);
  }
});

test('traits.json: within every rated season, ranks run 1..n and percentiles stay in 0-1', () => {
  const by = {};
  for (const r of traits.rows) (by[r.vs] ||= []).push(r);
  for (const [vs, cast] of Object.entries(by)) for (let k = 0; k < 12; k++) {
    const s = cast.map(r => r.s[k]);
    const ranks = s.map((_, i) => castRank(s, i)).filter(Boolean);
    if (!ranks.length) continue;
    assert.equal(Math.min(...ranks.map(x => x.rank)), 1, vs + k);
    assert.ok(ranks.every(x => x.rank <= x.n && x.n === ranks.length), vs + k);
    s.forEach((_, i) => { const p = percentile(s, i); assert.ok(p === null || (p >= 0 && p <= 1)); });
  }
});
