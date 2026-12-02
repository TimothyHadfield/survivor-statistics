// Challenges page data (data/challenges.json, built by scripts/derive-challenges.mjs).
// Every "GROUND TRUTH" test checks a fact read from an outside source (URL above the test), not from the dataset.
// To prove a test can fail: set BREAK_EXPECTED=1 and every expected value is nudged, so every test must fail.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const core = JSON.parse(fs.readFileSync(new URL('../data/core.json', import.meta.url)));
const d = JSON.parse(fs.readFileSync(new URL('../data/challenges.json', import.meta.url)));

const BREAK = !!process.env.BREAK_EXPECTED;
/** The expected value (nudged when BREAK_EXPECTED is set, to watch the test fail). */
const want = v => !BREAK ? v
  : typeof v === 'number' ? v + 1
  : typeof v === 'boolean' ? !v
  : typeof v === 'string' ? v + '?'
  : Array.isArray(v) ? [...v, 'extra'] : v;

const ci = Object.fromEntries(d.cols.map((c, i) => [c, i + 2]));
const career = new Map(d.players.map(p => [p[0], p]));
const season = new Map(d.ps.map(p => [p[0] + '|' + p[1], p]));
/** Player id by full name (fails loudly when the name is missing or shared). */
const id = full => {
  const hits = Object.values(core.players).filter(p => p.full === full);
  assert.equal(hits.length, 1, 'one player called ' + full);
  return hits[0].id;
};
const car = (full, col) => career.get(id(full))[ci[col]];
const sea = (full, vs, col) => season.get(id(full) + '|' + vs)[ci[col]];
const tribe = (vs, name) => d.tribes.find(t => t[0] === vs && t[1] === name);
const names = ids => ids.map(i => core.players[i].full).sort();

// GROUND TRUTH 1. https://www.truedorktimes.com/survivor/boxscores/icwin-season.htm
// Six players share the single-season record of 5 individual immunity wins.
test('record: five individual immunities in one season, held by six players', () => {
  const top = Math.max(...d.ps.map(p => p[ci.ii]));
  assert.equal(top, want(5));
  const holders = d.ps.filter(p => p[ci.ii] === top).map(p => core.players[p[0]].full + ' ' + p[1]).sort();
  assert.deepEqual(holders, want(['Brad Culpepper US34', 'Colby Donaldson US02', 'Mike Holloway US30', 'Oscar Lusth US13', 'Terry Deitz US12', 'Tom Westman US10']));
});

// GROUND TRUTH 2. https://www.truedorktimes.com/survivor/boxscores/icwin-career.htm
// Career list: Boston Rob 9, Ozzy 8, then Joe Anglim, Joe Hunter and Spencer Bledsoe on 6 (US seasons only).
test('career individual immunity wins: Boston Rob 9, Ozzy 8, three players on 6', () => {
  assert.equal(car('Rob Mariano', 'ii'), want(9));
  assert.equal(car('Oscar Lusth', 'ii'), want(8));
  for (const n of ['Joe Anglim', 'Joe Hunter', 'Spencer Bledsoe']) assert.equal(car(n, 'ii'), want(6), n);
  const best = Math.max(...d.players.map(p => p[ci.ii]));
  assert.equal(best, want(9));
});

// GROUND TRUTH 3. https://www.truedorktimes.com/survivor/boxscores/duels.htm
// Matt Elrod won 7 Redemption Island duels in season 22 (10 counting duels he merely survived); Ozzy won 6 in season 23.
test('duels: Matt Elrod won 7 (survived 10), Ozzy won 6', () => {
  assert.equal(sea('Matt Elrod', 'US22', 'duW'), want(7));
  assert.equal(sea('Matt Elrod', 'US22', 'duS'), want(10));
  assert.equal(sea('Oscar Lusth', 'US23', 'duW'), want(6));
  assert.equal(Math.max(...d.players.map(p => p[ci.duW])), want(7));
});

// GROUND TRUTH 4. https://www.truedorktimes.com/survivor/boxscores/sitouts-season.htm
// Janu Tornell sat out 7 challenges in Palau, the most in one season (shared with Katie Gallagher, same season).
test('sit-outs: Janu Tornell sat out 7 challenges in Palau, the season record', () => {
  assert.equal(sea('Janu Tornell', 'US10', 'sit'), want(7));
  assert.equal(sea('Katie Gallagher', 'US10', 'sit'), want(7));
  assert.equal(Math.max(...d.ps.map(p => p[ci.sit])), want(7));
});

// GROUND TRUTH 5. https://en.wikipedia.org/wiki/Survivor:_Palau (season summary table)
// Koror won all seven tribal immunity challenges; Ulong lost every one.
test('tribes: Ulong went 0-7 on immunity, Koror 7-0', () => {
  assert.deepEqual(tribe('US10', 'Ulong').slice(2, 4), want([0, 7]));
  assert.deepEqual(tribe('US10', 'Koror').slice(2, 4), want([7, 0]));
});

// GROUND TRUTH 6. https://en.wikipedia.org/wiki/Survivor:_Philippines
// "Matsing lost the first four immunity challenges" and was then dissolved.
test('tribes: Matsing went 0-4 on immunity', () => {
  assert.deepEqual(tribe('US25', 'Matsing').slice(2, 4), want([0, 4]));
});

// GROUND TRUTH 7. https://en.wikipedia.org/wiki/Survivor:_Cagayan (season summary table)
// Tasha and Spencer each won three individual immunities; the winner, Tony, won none.
test('Cagayan: Tasha 3, Spencer 3, winner Tony 0 individual immunities', () => {
  assert.equal(sea('Latasha Fox', 'US28', 'ii'), want(3));
  assert.equal(sea('Spencer Bledsoe', 'US28', 'ii'), want(3));
  assert.equal(sea('Tony Vlachos', 'US28', 'ii'), want(0));
  assert.equal(core.seasons.find(s => s.vs === 'US28').winnerId, id('Tony Vlachos'));
});

// GROUND TRUTH 8. https://en.wikipedia.org/wiki/Survivor:_Fiji (season summary table)
// Earl won the season without an individual immunity; Dreamz won the final immunity challenge and did not win the season.
test('Fiji: Earl won with no individual immunity; Dreamz won final immunity', () => {
  const w = d.matter.winners.find(x => x[1] === 'US14');
  assert.equal(core.players[w[0]].full, want('Earl Cole'));
  assert.equal(w[2], want(0));
  const f = d.matter.finalImm.find(x => x[0] === 'US14');
  assert.deepEqual(names(f[1]), want(['Andria Herd']));
  assert.equal(f[2], want(0));
});

// GROUND TRUTH 9. https://en.wikipedia.org/wiki/Survivor_49 (season summary table)
// Savannah won four individual immunities (episodes 8, 9, 12, 13), Steven two (9, 11), Sophie two (7, 10), Sophi the final one.
test('Season 49: Savannah 4 individual immunities, Steven 2, Sophie 2, Sophi the final one', () => {
  assert.equal(sea('Savannah Louie', 'US49', 'ii'), want(4));
  assert.equal(sea('Steven Ramm', 'US49', 'ii'), want(2));
  assert.equal(sea('Sophie Segreti', 'US49', 'ii'), want(2));
  assert.deepEqual(names(d.matter.finalImm.find(x => x[0] === 'US49')[1]), want(['Sophi Balerdi']));
});

// GROUND TRUTH 10. https://en.wikipedia.org/wiki/Survivor:_David_vs._Goliath (season summary table)
// Nick Wilson won the last three immunity challenges and then the season.
test('David vs. Goliath: Nick won the last three immunities and the season', () => {
  const s = d.streaks.find(x => x[1] === 'US37' && x[0] === id('Nick Wilson'));
  assert.equal(s?.[2], want(3));
  const f = d.matter.finalImm.find(x => x[0] === 'US37');
  assert.deepEqual(names(f[1]), want(['Nick Wilson']));
  assert.equal(f[2], want(1));
});

// GROUND TRUTH 11. https://www.truedorktimes.com/survivor/boxscores/trchw-season.htm
// Boo Bernis and Stacy Kimball won 14 of 16 tribal/team challenges in Fiji, the season record.
test('Fiji: Boo and Stacy won 14 of 16 tribal and team challenges', () => {
  for (const n of ['Kenward Bernis', 'Stacy Kimball']) {
    assert.equal(sea(n, 'US14', 'trW') + sea(n, 'US14', 'tmW'), want(14), n);
    assert.equal(sea(n, 'US14', 'trA') + sea(n, 'US14', 'tmA'), want(16), n);
  }
});

// GROUND TRUTH 12. https://www.truedorktimes.com/survivor/boxscores/icwin-season.htm and the Borneo, Outback, Panama pages on Wikipedia.
// Colby won the last five immunities of season 2; Terry won the first five of season 12; Kelly the last four of season 1.
test('streaks: Colby 5, Terry 5, Kelly Wiglesworth 4 in a row', () => {
  const len = (full, vs) => d.streaks.find(x => x[0] === id(full) && x[1] === vs)?.[2];
  assert.equal(len('Colby Donaldson', 'US02'), want(5));
  assert.equal(len('Terry Deitz', 'US12'), want(5));
  assert.equal(len('Kelly Wiglesworth', 'US01'), want(4));
  assert.equal(Math.max(...d.streaks.map(x => x[2])), want(5));
});

// ---- Consistency checks on the derived file (no outside source needed) ----

test('shape: 50 seasons, 751 players, every player-season present', () => {
  assert.equal(d.meta.seasons, want(50));
  assert.equal(d.players.length, want(751));
  assert.equal(d.players.length, Object.keys(core.players).length + (BREAK ? 1 : 0));
  const expected = Object.values(core.players).reduce((s, p) => s + p.seasons.length, 0);
  assert.equal(d.ps.length, want(expected));
  assert.equal(d.matter.winners.length, want(50));
  assert.equal(d.matter.finalImm.length, want(50));
});

test('no season 51 anywhere in the challenges file', () => {
  const text = JSON.stringify(d);
  assert.equal(/US51\b/.test(text), want(false));
  assert.equal(/season 51|survivor 51/i.test(text), want(false));
  const late = (text.match(/US0\d{3}\b/g) || []).filter(x => Number(x.slice(2)) > 751);
  assert.equal(late.length, want(0));
});

test('wins never exceed attempts, and career rows are the sum of season rows', () => {
  const pairs = [['ii', 'iiA'], ['ir', 'irA'], ['ind', 'indA'], ['trW', 'trA'], ['tiW', 'tiA'], ['tmW', 'tmA'], ['duW', 'duA'], ['duS', 'duA'], ['duW', 'duS']];
  let bad = 0;
  for (const p of [...d.players, ...d.ps]) for (const [w, a] of pairs) if (p[ci[w]] > p[ci[a]]) bad++;
  assert.equal(bad, want(0));
  let diff = 0;
  for (const c of d.cols) {
    if (c === 'streak') continue;
    const sum = new Map();
    for (const p of d.ps) sum.set(p[0], (sum.get(p[0]) || 0) + p[ci[c]]);
    for (const p of d.players) if (Math.abs(p[ci[c]] - (sum.get(p[0]) || 0)) > 0.06) diff++;
  }
  assert.equal(diff, want(0));
});

test('winners table matches the season rows, and 12 winners had no individual immunity', () => {
  let mismatch = 0;
  for (const [pid, vs, ii] of d.matter.winners) {
    if (core.seasons.find(s => s.vs === vs).winnerId !== pid) mismatch++;
    if (season.get(pid + '|' + vs)[ci.ii] !== ii) mismatch++;
  }
  assert.equal(mismatch, want(0));
  assert.equal(d.matter.winners.filter(w => w[2] === 0).length, want(12));
  assert.equal(d.matter.groups.Winners.ii, d.matter.winners.reduce((s, w) => s + w[2], 0) + (BREAK ? 1 : 0));
});

test('who wins: gender entries add up and expected wins equal real wins overall', () => {
  const g = d.who.gender;
  // Expected wins at even odds must add up to the real number of wins (all genders together).
  const wins = d.players.reduce((s, p) => s + p[ci.ind], 0);
  const exp = d.players.reduce((s, p) => s + p[ci.indX], 0);
  assert.ok(Math.abs(wins - exp) < (BREAK ? -1 : 1.5), `wins ${wins} vs expected ${exp}`);
  assert.ok(g.Female[1] > (BREAK ? 1e9 : 1000) && g.Male[1] > 1000);
  for (const k of Object.keys(d.who.typeGender)) assert.ok(d.who.typeGender[k][1] >= (BREAK ? 1e9 : 50), k + ' has enough entries');
});

test('tribes: every tribal immunity win has a loss somewhere in the same season', () => {
  let bad = 0;
  for (const s of core.seasons) {
    const ts = d.tribes.filter(t => t[0] === s.vs);
    if (!ts.length) continue;
    const w = ts.reduce((a, t) => a + t[2], 0), l = ts.reduce((a, t) => a + t[3], 0);
    if (w > 0 && l === 0) bad++;
  }
  assert.equal(bad, want(0));
  assert.ok(d.tribes.length >= (BREAK ? 1e9 : 100));
});
