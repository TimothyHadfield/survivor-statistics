// Tribes page data (data/tribes.json, built by scripts/derive-tribes.mjs).
// Ground truth = facts read from an outside source (URL in the comment above each test), not from the dataset.
// Every test here was watched failing once against deliberately wrong data (see docs/tribes-notes.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const file = new URL('../data/tribes.json', import.meta.url);
const d = JSON.parse(fs.readFileSync(file));
const core = JSON.parse(fs.readFileSync(new URL('../data/core.json', import.meta.url)));

const S = n => d.seasons.find(s => s.n === n);
const T = (n, t) => d.tribes.find(x => x.n === n && x.t === t);
const rec = (n, t) => `${T(n, t).w}-${T(n, t).l}`;
const groups = b => Object.fromEntries(b.groups.map(g => [g.t, g.n]));
const winnerName = n => core.players[S(n).winner].full;

// ---------- ground truth ----------

// https://en.wikipedia.org/wiki/Survivor:_Palau  (episode table: Koror won all seven tribal immunity challenges;
// Ulong lost them all and was down to Stephenie alone; Tom Westman of Koror won)
test('truth: Palau, Ulong 0-7 and Koror 7-0, one Ulong member left to join Koror', () => {
  assert.equal(rec(10, 'Ulong'), '0-7');
  assert.equal(rec(10, 'Koror'), '7-0');
  assert.equal(T(10, 'Ulong').merge, 1);
  assert.equal(T(10, 'Koror').merge, 8);
  assert.match(core.players[T(10, 'Koror').win].full, /Tom Westman/);
});

// https://en.wikipedia.org/wiki/Survivor:_Philippines  (Matsing lost the first four immunity challenges and was
// dissolved with two members left; Kalabaw and Tandang never lost before that; Denise Stapley of Matsing won)
test('truth: Philippines, Matsing 0-4, the other two tribes 4-0, winner from Matsing', () => {
  assert.equal(rec(25, 'Matsing'), '0-4');
  assert.equal(rec(25, 'Kalabaw'), '4-0');
  assert.equal(rec(25, 'Tandang'), '4-0');
  assert.equal(T(25, 'Matsing').merge, 2);
  assert.match(core.players[T(25, 'Matsing').win].full, /Denise Stapley/);
  assert.deepEqual(S(25).swaps, [{ ep: 5, left: 14, from: 3, to: 2 }]);
});

// https://en.wikipedia.org/wiki/Survivor:_Borneo  (Tagi and Pagong each lost three immunity challenges; merge at 10,
// five each; then Gretchen, Greg, Jenna, Gervase and Colleen, all Pagong, went in a row; Richard Hatch of Tagi won)
test('truth: Borneo, 3-3 records, a 5-5 merge, and five Pagong out in a row', () => {
  assert.equal(rec(1, 'Tagi'), '3-3');
  assert.equal(rec(1, 'Pagong'), '3-3');
  assert.equal(S(1).mergeN, 10);
  assert.deepEqual(groups(S(1).orig), { Pagong: 5, Tagi: 5 });
  assert.deepEqual(S(1).orig.first, ['Pagong', 'Pagong', 'Pagong', 'Pagong', 'Pagong']);
  assert.equal(S(1).orig.sweep, 'Tagi');
  assert.equal(S(1).orig.maj, null);            // an even merge: no "bigger tribe"
  assert.match(winnerName(1), /Richard Hatch/);
  assert.equal(S(1).orig.win, 'Tagi');
});

// https://en.wikipedia.org/wiki/Survivor:_Africa  (episode 5 "The Twist": first tribe switch in the show, after four
// boots, so 12 players left; Boran lost the first two immunity challenges, Samburu the next two; merge at 10)
test('truth: Africa, the first swap came in episode 5 with 12 players left', () => {
  assert.deepEqual(S(3).swaps, [{ ep: 5, left: 12, from: 2, to: 2 }]);
  assert.equal(T(3, 'Boran').seq, 'LLWW');
  assert.equal(T(3, 'Samburu').seq, 'WWLL');
  assert.equal(S(3).mergeN, 10);
});

// https://en.wikipedia.org/wiki/Survivor:_Cagayan  (contestant table: at the merge of 11 there were 4 original Aparri,
// 4 Solana and 3 Luzon; after the swap the two tribes held 6 (Aparri) and 5 (Solana); Tony Vlachos began on Aparri)
test('truth: Cagayan merge, 4/4/3 by starting tribe and 6/5 by swapped tribe', () => {
  assert.equal(S(28).mergeN, 11);
  assert.deepEqual(groups(S(28).orig), { Aparri: 4, Solana: 4, Luzon: 3 });
  assert.deepEqual(groups(S(28).last), { Aparri: 6, Solana: 5 });
  assert.equal(S(28).orig.win, 'Aparri');
  assert.match(winnerName(28), /Tony Vlachos/);
  assert.equal(rec(28, 'Aparri'), '4-0');
  assert.equal(rec(28, 'Luzon'), '1-3');
});

// https://en.wikipedia.org/wiki/Survivor:_Cook_Islands  (after the mutiny Aitutaki had four members against Rarotonga's
// eight; the merge came at nine, Rarotonga 5 and Aitutaki 4; the "Aitu four" then outlasted all five; Yul Kwon began on Puka Puka)
test('truth: Cook Islands, the Aitu four were down 5-4 at the merge and outlasted Rarotonga', () => {
  assert.equal(S(13).k, 4);
  assert.equal(S(13).mergeN, 9);
  assert.deepEqual(groups(S(13).last), { Rarotonga: 5, Aitutaki: 4 });
  assert.equal(S(13).last.maj, 'Rarotonga');
  assert.equal(S(13).last.sweep, 'Aitutaki');
  assert.equal(S(13).last.win, 'Aitutaki');
  assert.equal(S(13).orig.win, 'Puka Puka');
  assert.match(winnerName(13), /Yul Kwon/);
  assert.equal(S(13).swaps.length, 1);          // the mutiny is not a swap
});

// https://en.wikipedia.org/wiki/Survivor:_Game_Changers  (two swaps: episode 2 into three tribes with 18 left, episode 5
// back to two tribes with 15 left; merge at 13 with Mana 7 and Nuku 6; Sarah Lacina began on Nuku)
test('truth: Game Changers, two swaps and a 7-6 merge by swapped tribe', () => {
  assert.deepEqual(S(34).swaps, [{ ep: 2, left: 18, from: 2, to: 3 }, { ep: 5, left: 15, from: 3, to: 2 }]);
  assert.equal(S(34).mergeN, 13);
  assert.deepEqual(groups(S(34).last), { Mana: 7, Nuku: 6 });
  assert.deepEqual(groups(S(34).orig), { Nuku: 9, Mana: 4 });
  assert.equal(S(34).orig.win, 'Nuku');
});

// https://en.wikipedia.org/wiki/Survivor:_Fiji  (Moto won every tribal immunity challenge before the swap, including
// episode 4 where it won and gave immunity up to keep its camp; Earl Cole began on Ravu)
test('truth: Fiji, Moto 5-0 and Ravu 0-5 before the swap, winner from Ravu', () => {
  assert.equal(rec(14, 'Moto'), '5-0');
  assert.equal(rec(14, 'Ravu'), '0-5');
  assert.match(core.players[T(14, 'Ravu').win].full, /Earl Cole/);
  assert.deepEqual(S(14).swaps, [{ ep: 6, left: 13, from: 2, to: 2 }]);
});

// https://en.wikipedia.org/wiki/Survivor:_Samoa  (Galu led 8 to 4 at the merge of 12; Natalie White, the winner, and
// all three finalists began on Foa Foa)
test('truth: Samoa, Foa Foa down 8-4 at the merge and still won', () => {
  assert.equal(S(19).mergeN, 12);
  assert.deepEqual(groups(S(19).orig), { Galu: 8, 'Foa Foa': 4 });
  assert.equal(S(19).orig.maj, 'Galu');
  assert.equal(S(19).orig.win, 'Foa Foa');
  assert.equal(T(19, 'Foa Foa').final, 3);
  assert.equal(T(19, 'Galu').final, 0);
  assert.match(winnerName(19), /Natalie White/);
});

// https://en.wikipedia.org/wiki/Survivor:_One_World  (episode 4: Manono won immunity, then chose to go to tribal council
// in Salani's place, so the challenge still counts as a Manono win; Kim Spradlin began on Salani)
// https://en.wikipedia.org/wiki/Survivor_41  (Luvu never went to tribal council before the merge)
test('truth: One World forfeit counts as a challenge win; Luvu unbeaten in 41', () => {
  assert.equal(T(24, 'Manono').seq, 'WWLW');
  assert.equal(T(24, 'Salani').seq, 'LLWL');
  assert.equal(S(24).orig.win, 'Salani');
  assert.equal(rec(41, 'Luvu'), '5-0');
});

// Second place is safe in a three-tribe challenge, but the dataset marks it "Lost". Each fix below was checked on
// the season's episode table:
// https://en.wikipedia.org/wiki/Survivor:_Philippines  (episodes 2 and 4: Matsing lost, Kalabaw was safe)
// https://en.wikipedia.org/wiki/Survivor:_Cagayan  (episode 1: Luzon lost both challenges)
// https://en.wikipedia.org/wiki/Survivor:_Worlds_Apart  (episode 2: Nagarote lost, Escameca was safe)
// https://en.wikipedia.org/wiki/Survivor:_Heroes_vs._Healers_vs._Hustlers  (episode 2: Yawa lost, Levu was safe)
test('truth: the six second-place results the script corrects', () => {
  assert.deepEqual(d.corrections.map(c => `${c.vs} ep${c.ep} ${c.tribe}`),
    ['US25 ep2 Kalabaw', 'US25 ep4 Kalabaw', 'US28 ep1 Aparri', 'US28 ep1 Solana', 'US30 ep2 Escameca', 'US35 ep2 Levu']);
  assert.equal(T(30, 'Nagarote').seq[1], 'L');
  assert.equal(T(30, 'Escameca').seq[1], 'W');
  assert.equal(T(35, 'Yawa').seq[1], 'L');
  assert.equal(T(35, 'Levu').seq[1], 'W');
});

// ---------- the numbers add up ----------

test('shape: 50 seasons, 120 starting tribes, nothing from the hidden season', () => {
  assert.equal(d.seasons.length, 50);
  assert.deepEqual(d.seasons.map(s => s.n), Array.from({ length: 50 }, (_, i) => i + 1));
  assert.equal(d.tribes.length, 120);
  assert.equal(d.tribes.length, d.seasons.reduce((a, s) => a + s.k, 0));
  const text = fs.readFileSync(file, 'utf8');
  assert.ok(!/US51\b/.test(text));
  assert.ok(text.length < 1_500_000);
});

test('sums: tribe sizes, merge groups and winners agree with the season', () => {
  for (const s of d.seasons) {
    const ts = d.tribes.filter(t => t.vs === s.vs);
    assert.equal(ts.length, s.k, s.vs);
    // Palau: Jonathan and Wanda were not picked for a tribe and left on day 2 (https://en.wikipedia.org/wiki/Survivor:_Palau)
    assert.equal(ts.reduce((a, t) => a + t.size, 0), s.cast - (s.vs === 'US10' ? 2 : 0), `${s.vs} cast`);
    assert.equal(ts.filter(t => t.win).length, 1, `${s.vs} one winning tribe`);
    assert.equal(ts.find(t => t.win).win, core.seasons.find(c => c.vs === s.vs).winnerId, `${s.vs} winner`);
    for (const key of ['orig', 'last']) assert.equal(s[key].groups.reduce((a, g) => a + g.n, 0), s.mergeN, `${s.vs} ${key} groups`);
    assert.equal(ts.reduce((a, t) => a + t.atMerge, 0), s.mergeN, `${s.vs} at merge`);
    for (const t of ts) {
      assert.ok(t.merge <= t.size && t.final <= t.merge && t.atMerge <= t.merge, `${s.vs} ${t.t}`);
      assert.equal(t.seq.length, t.w + t.l);
    }
    // every counted challenge has a loser, and a winner among the starting tribes, with one exception:
    // Pearl Islands episode 7, where the Outcasts beat both Drake and Morgan and both lost a member
    // (https://en.wikipedia.org/wiki/Survivor:_Pearl_Islands).
    for (let i = 0; i < s.nCh; i++) {
      const col = ts.map(t => t.seq[i]);
      assert.ok(col.includes('L'), `${s.vs} challenge ${i + 1} has a loser`);
      assert.equal(col.includes('W'), !(s.vs === 'US07' && i === 6), `${s.vs} challenge ${i + 1} has a winner`);
    }
  }
});

test('sums: headline counts are built from the season rows', () => {
  for (const key of ['orig', 'last']) {
    const m = d.merge[key], uneven = d.seasons.filter(s => s[key].maj);
    assert.equal(m.uneven, uneven.length);
    assert.equal(m.uneven + m.even, 50);
    assert.equal(m.winMaj, uneven.filter(s => s[key].win === s[key].maj).length);
    assert.equal(m.firstMin, uneven.filter(s => s[key].first[0] !== s[key].maj).length);
    assert.equal(m.overtaken, uneven.filter(s => s[key].overtaken).length);
    assert.equal(m.sweeps, d.seasons.filter(s => s[key].sweep).length);
    assert.equal(m.firstK[0].hit, m.firstMin);
  }
  const sw = d.swaps;
  assert.equal(sw.seasons, d.seasons.filter(s => s.swaps.length).length);
  assert.equal(sw.events, d.seasons.reduce((a, s) => a + s.swaps.length, 0));
  assert.equal(sw.twice, d.seasons.filter(s => s.swaps.length === 2).length);
  assert.equal(sw.byEra.reduce((a, e) => a + e.withSwap, 0), sw.seasons);
  assert.equal(sw.min[0] + sw.maj[0], sw.tribals);          // every counted tribal sent exactly one person home
  assert.equal(d.swapSeasons.reduce((a, s) => a + s.tribals, 0), sw.tribals);
  const L = d.loyalty;
  for (const ph of ['swap', 'merge']) {
    assert.equal(L.eras.reduce((a, e) => a + e[ph].votes, 0), L.all[ph].votes);
    assert.equal(L.eras.reduce((a, e) => a + e[ph].own, 0), L.all[ph].own);
    assert.equal(L.seasons.reduce((a, s) => a + s[ph][1], 0), L.all[ph].votes);
    assert.ok(L.all[ph].own <= L.all[ph].votes);
  }
  const w = d.winning;
  assert.equal(w.best.tribes + w.middle.tribes + w.worst.tribes + w.tied.tribes, d.tribes.filter(t => t.rank).length);
  assert.equal(w.winnerFromBest.k, w.best.win);
  assert.equal(w.winnerFromWorst.k, w.worst.win);
  assert.equal(d.formats.reduce((a, f) => a + f.seasons, 0), 50);
});
