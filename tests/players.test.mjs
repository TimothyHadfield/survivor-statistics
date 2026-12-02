// Players data: structure checks, then ground truth from outside sources (each URL was opened on 2026-12-01).
// TDT = True Dork Times box scores (Jeff Pitman), complete through season 50.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { toRows, filterRows, sortRows, displayName, ordinal, cellParts, qualifies, DEFS } from '../js/pages/players.js';
import { bucketOf, rankText, exitText } from '../js/pages/player.js';

const read = name => JSON.parse(fs.readFileSync(new URL('../data/' + name, import.meta.url)));
const core = read('core.json');
const data = read('players.json');
const rows = toRows(data, core);
const buckets = fs.readdirSync(new URL('../data/', import.meta.url)).filter(f => /^players-d\d+\.json$/.test(f));
const detail = Object.assign({}, ...buckets.map(f => read(f).players));

const idOf = full => { const hit = Object.values(core.players).filter(p => p.full === full); assert.equal(hit.length, 1, 'one player named ' + full); return hit[0].id; };
const career = full => rows.career.find(r => r.id === idOf(full));
const season = (full, sn) => { const r = rows.seasons.find(x => x.id === idOf(full) && x.sn === sn); assert.ok(r, `${full} S${sn}`); return r; };
const leaders = (list, key) => { const max = Math.max(...list.map(r => r[key])); return list.filter(r => r[key] === max); };

// ---------- structure ----------
test('players: one career row per castaway, one season row per appearance', () => {
  const ids = Object.keys(core.players);
  assert.equal(rows.career.length, ids.length);
  assert.equal(data.total, ids.length);
  assert.equal(rows.seasons.length, ids.reduce((n, id) => n + core.players[id].seasons.length, 0));
  assert.deepEqual(Object.keys(detail).sort(), ids.sort());
});

test('players: career rows are the sum of the season rows', () => {
  for (const c of rows.career) {
    const mine = rows.seasons.filter(s => s.id === c.id);
    assert.equal(mine.length, c.n);
    for (const k of ['day', 'ii', 'tc', 'ts', 'va', 'vn', 'vc', 'idf', 'cf', 'jv', 'win']) assert.equal(c[k], mine.reduce((n, s) => n + s[k], 0), `${c.name} ${k}`);
    assert.equal(c.place, Math.min(...mine.map(s => s.place)));
  }
});

test('players: counts never exceed their chances', () => {
  for (const s of rows.seasons) {
    for (const [a, b] of [['ts', 'tc'], ['cv', 'cvN'], ['ii', 'iiN'], ['ir', 'irN'], ['ti', 'tiN'], ['tr', 'trN'], ['tm', 'tmN'], ['du', 'duN'], ['jv', 'jn'], ['cw', 'cp'], ['ids', 'idp']]) assert.ok(s[a] <= s[b], `${s.name} S${s.sn}: ${a} ${s[a]} > ${b} ${s[b]}`);
    assert.ok(s.place >= 1 && s.day >= 1);
  }
});

test('players: every stat on screen has a short label, and "?" texts stay under 25 words', () => {
  for (const [k, d] of Object.entries(DEFS)) {
    assert.ok(d.label.split(' ').length <= 3, k);
    if (d.why) assert.ok(d.why.split(/\s+/).length < 25, `${k}: ${d.why.split(/\s+/).length} words`);
  }
});

test('players: data files stay small enough for a phone', () => {
  for (const f of ['players.json', ...buckets]) assert.ok(fs.statSync(new URL('../data/' + f, import.meta.url)).size < 1_000_000, f);
  assert.equal(buckets.length, 8);
  const files = Object.fromEntries(buckets.map(f => [f, read(f).players]));
  for (const id of Object.keys(detail)) assert.ok(files[`players-d${bucketOf(id)}.json`][id], id + ' is in the file the page will ask for');
});

test('players: detail file matches the list file, with ranks and an episode strip', () => {
  const ozzy = detail[idOf('Oscar Lusth')];
  assert.equal(ozzy.s.length, 5);
  assert.deepEqual(ozzy.r.day, [1, 1]); // most days of anyone
  assert.equal(rankText(...ozzy.r.day, data.total, ordinal), '1st of 751');
  assert.equal(rankText(3, 2, 751, ordinal), 'T-3rd of 751');
  const s23 = ozzy.s.find(s => s.vs === 'US23');
  assert.equal(exitText(s23.exits), '7th voted out, day 18 → returned → 9th voted out, day 22 → returned → 17th voted out, day 38');
  assert.equal(s23.eps.reduce((n, e) => n + e[2], 0), season('Oscar Lusth', 23).va); // episode votes add up to the season
  assert.equal(s23.eps.filter(e => e[1] === 2).length, 3); // went home three times
  assert.deepEqual(detail[idOf('Oscar Lusth')].c.slice(1), data.career.find(a => a[0] === idOf('Oscar Lusth')).slice(2));
});

// ---------- page logic ----------
test('list: names, search, filters and sort', () => {
  assert.equal(displayName(core.players[idOf('Oscar Lusth')]), 'Ozzy Lusth');
  assert.equal(displayName(core.players[idOf('Rob Mariano')]), 'Boston Rob Mariano');
  assert.equal(displayName(core.players[idOf('Russell Hantz')]), 'Russell Hantz');
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 103].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '103rd']);
  assert.deepEqual(filterRows(rows, { q: 'boston rob' }).map(r => r.name), ['Boston Rob Mariano']);
  assert.equal(filterRows(rows, { q: 'coach' })[0].name, 'Coach Wade');
  // Season 40 was all winners: 20 rows, numbers for that season only.
  const s40 = filterRows(rows, { season: 40 });
  assert.equal(s40.length, 20);
  assert.equal(s40.find(r => r.name === 'Tony Vlachos').jv, 12);
  // 48 different people have won (50 seasons, Sandra and Tony twice).
  assert.equal(filterRows(rows, { winners: true }).length, 48);
  assert.ok(filterRows(rows, { minSeasons: 4 }).every(r => r.n >= 4));
  // A 1-for-1 voter must not outrank someone with a real record.
  const byRate = sortRows(rows.career, 'cvr', false);
  assert.ok(qualifies(byRate[0], 'cvr') && byRate[0].cvN >= 10);
  assert.equal(sortRows(rows.career, 'place', true)[0].place, 1);
  assert.deepEqual(cellParts(career('Tony Vlachos'), 'jv'), ['20', '/25']);
});

// ---------- ground truth ----------
test('truth: career individual immunity wins: Boston Rob 9, Ozzy 8, then Joe A., Joe H. and Spencer on 6', () => {
  // https://truedorktimes.com/survivor/boxscores/icwin-career.htm (updated May 26, 2026)
  assert.equal(career('Rob Mariano').ii, 9);
  assert.equal(career('Oscar Lusth').ii, 8);
  for (const n of ['Joe Anglim', 'Joe Hunter', 'Spencer Bledsoe']) assert.equal(career(n).ii, 6, n);
  assert.deepEqual(leaders(rows.career, 'ii').map(r => r.name), ['Boston Rob Mariano']);
});

test('truth: most individual immunity wins in one season is 5, by exactly six players', () => {
  // https://truedorktimes.com/survivor/boxscores/index.htm ("Individual immunity wins, single-season")
  const top = leaders(rows.seasons, 'ii').map(r => `${r.name} S${r.sn}`).sort();
  assert.deepEqual(top, ['Brad Culpepper S34', 'Colby Donaldson S2', 'Mike Holloway S30', 'Ozzy Lusth S13', 'Terry Deitz S12', 'Tom Westman S10']);
  assert.equal(season('Colby Donaldson', 2).ii, 5);
});

test('truth: most votes against: Ozzy 41 career; Laura Morett 19 in season 27', () => {
  // https://truedorktimes.com/survivor/boxscores/index.htm (VAP, career) and
  // https://truedorktimes.com/survivor/boxscores/vap-season.htm (first votes only, idoled votes erased: same rule as ours)
  assert.equal(career('Oscar Lusth').va, 41);
  assert.deepEqual(leaders(rows.career, 'va').map(r => r.name), ['Ozzy Lusth']);
  assert.equal(season('Laura Morett', 27).va, 19);
  assert.deepEqual(leaders(rows.seasons, 'va').map(r => r.name), ['Laura Morett']);
  assert.equal(season('Oscar Lusth', 23).va, 17);
  assert.equal(season('Phillip Sheppard', 22).va, 17);
  assert.equal(season('Baylor Wilson', 29).va, 16);
});

test('truth: days played: Ozzy 149, Boston Rob 131, Aubry 115', () => {
  // https://truedorktimes.com/survivor/boxscores/longevity-ingame.htm (Cirie leads there only with an Australian season added)
  assert.equal(career('Oscar Lusth').day, 149);
  assert.equal(career('Rob Mariano').day, 131);
  assert.equal(career('Aubry Bracco').day, 115);
  assert.equal(career('Colby Donaldson').day, 111);
  assert.deepEqual(leaders(rows.career, 'day').map(r => r.name), ['Ozzy Lusth']);
});

test('truth: idols: Rick Devens found 4 in season 38; Kelley Wentworth blocked 12 votes in season 31', () => {
  // https://truedorktimes.com/survivor/boxscores/index.htm ("Idols found, single-season", "Votes voided, single-season")
  // https://truedorktimes.com/survivor/boxscores/idolsfound-career.htm (Ben Driebergen 11 and Russell Hantz 11 votes voided, Tony 0)
  assert.equal(season('Rick Devens', 38).idf, 4);
  assert.deepEqual(leaders(rows.seasons, 'idf').map(r => r.name), ['Rick Devens']);
  assert.equal(season('Kelley Wentworth', 31).nul, 12);
  assert.equal(career('Ben Driebergen').nul, 11);
  assert.equal(career('Russell Hantz').nul, 11);
  assert.equal(career('Tony Vlachos').idf, 4);
  assert.equal(career('Tony Vlachos').nul, 0);
});

test('truth: Russell Hantz and Natalie White each voted for the boot 14 times in Samoa', () => {
  // https://truedorktimes.com/survivor/boxscores/index.htm ("Votes for Boot (VFB), single-season")
  assert.equal(season('Russell Hantz', 19).cv, 14);
  assert.equal(season('Natalie White', 19).cv, 14);
  assert.equal(Math.max(...rows.seasons.map(r => r.cv)), 14);
});

test('truth: Tony Vlachos and Spencer Bledsoe, Cagayan (season 28) box score', () => {
  // https://truedorktimes.com/survivor/boxscores/s28.htm : Tony VFB 9, VAP 5, TCA 9, jury 8 of 9; Spencer VFB 6, VAP 8, TCA 12.
  // TDT's TCA counts only tribals where they cast a ballot, which is our cvN. Our "Tribals" (tc) also counts
  // the final-three tribal where Tony was there but had no vote, hence 10.
  const tony = season('Tony Vlachos', 28), spencer = season('Spencer Bledsoe', 28);
  assert.deepEqual([tony.cv, tony.va, tony.cvN, tony.jv, tony.jn], [9, 5, 9, 8, 9]);
  assert.equal(tony.tc, 10);
  assert.equal(tony.ts, 10);
  assert.deepEqual([spencer.cv, spencer.va, spencer.cvN], [6, 8, 12]);
  assert.equal(spencer.ii, 3);
});

test('truth: Richard Hatch and Kelly Wiglesworth, Borneo (season 1) box score', () => {
  // https://truedorktimes.com/survivor/boxscores/s1.htm : Hatch VFB 9, VAP 6, TCA 10, jury 4 of 7; Kelly VAP 0, jury 3 of 7.
  const hatch = season('Richard Hatch', 1), kelly = season('Kelly Wiglesworth', 1);
  assert.deepEqual([hatch.cv, hatch.va, hatch.cvN, hatch.jv, hatch.jn], [9, 6, 10, 4, 7]);
  assert.deepEqual([kelly.va, kelly.jv, kelly.jn], [0, 3, 7]);
  assert.equal(season('Rudy Boesch', 1).va, 8);
});

test('truth: J.T. Thomas played a perfect game in Tocantins: no votes against, 7-0 jury', () => {
  // https://en.wikipedia.org/wiki/J.T._Thomas_(Survivor_contestant) : "the first to receive no votes throughout
  // the season in addition to a unanimous jury vote"; Earl Cole (Fiji) was the first unanimous winner.
  const jt = season('James Thomas Jr.', 18);
  assert.deepEqual([jt.win, jt.va, jt.vn, jt.jv, jt.jn], [1, 0, 0, 7, 7]);
  const earl = season('Earl Cole', 14);
  assert.deepEqual([earl.win, earl.jv, earl.jn], [1, 9, 9]);
  assert.ok(earl.va > 0); // unanimous, but not perfect
  // No winner before J.T. did both.
  assert.deepEqual(rows.seasons.filter(s => s.win && s.sn < 18 && s.va + s.vn === 0 && s.jv === s.jn), []);
});

test('truth: Redemption Island: Matt Elrod survived 10 duels, Ozzy 6; Ozzy was voted out 3 times in one season', () => {
  // https://truedorktimes.com/survivor/boxscores/duels.htm ("Wins + non-losses": Matt 10, Ozzy 6, Laura Morett 6, Tina Wesson 5)
  // https://truedorktimes.com/survivor/boxscores/index.htm ("Times voted out": Ozzy 3 in S23, 6 career)
  assert.equal(season('Matt Elrod', 22).du, 10);
  assert.equal(season('Oscar Lusth', 23).du, 6);
  assert.equal(season('Laura Morett', 27).du, 6);
  assert.equal(season('Tina Wesson', 27).du, 5);
  assert.equal(season('Oscar Lusth', 23).vo, 3);
  assert.equal(career('Oscar Lusth').vo, 6);
});

test('truth: Janu Tornell sat out 7 challenges in Palau', () => {
  // https://truedorktimes.com/survivor/boxscores/index.htm ("Most sit-outs, single-season")
  assert.equal(season('Janu Tornell', 10).so, 7);
  assert.equal(Math.max(...rows.seasons.map(r => r.so)), 7);
});
