// Patterns page: ground truth from outside sources, then the honesty and shape rules for data/patterns.json.
// PATTERNS_JSON lets a check point these tests at a deliberately wrong copy (every test must then fail).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const file = process.env.PATTERNS_JSON || new URL('../data/patterns.json', import.meta.url);
const D = JSON.parse(fs.readFileSync(file, 'utf8'));
const core = JSON.parse(fs.readFileSync(new URL('../data/core.json', import.meta.url), 'utf8'));
const W = D.facts.winners;
const all = D.sections.flatMap(s => s.findings);
const seasonNo = vs => Number(vs.slice(2));
const seasonsWhere = fn => W.filter(fn).map(w => seasonNo(w.vs));
const winnerOf = n => W.find(w => seasonNo(w.vs) === n);
const strip = s => s.replace(/\[\[\w:[^|\]]+\|([^\]]+)\]\]/g, '$1');
const words = s => strip(s).trim().split(/\s+/).length;

// ───────────────────────── ground truth (each source was opened and read on 2026-12-01)

// https://en.wikipedia.org/wiki/Survivor_(American_TV_series) : winners table, seasons 1–50.
// https://www.yahoo.com/entertainment/why-men-keep-winning-survivor-123052064.html (EW, Dalton Ross):
//   "13 men and 12 women" won seasons 1–25; men won "eleven of the last 14 seasons" (26–39).
test('truth: 22 women and 28 men have won through season 50', () => {
  assert.equal(W.length, 50);
  assert.deepEqual(D.facts.winnersByGender, { female: 22, male: 28 });
  const first25 = W.filter(w => seasonNo(w.vs) <= 25);
  assert.equal(first25.filter(w => w.gender === 'Female').length, 12);
  assert.equal(first25.filter(w => w.gender === 'Male').length, 13);
  assert.equal(W.filter(w => seasonNo(w.vs) >= 26 && seasonNo(w.vs) <= 39 && w.gender === 'Male').length, 11);
});

// Merge sizes (opened 2026-12-01): https://en.wikipedia.org/wiki/Survivor_48 "Charity was eliminated before
// the remaining 12 were officially merged"; https://en.wikipedia.org/wiki/Survivor:_Thailand "merged into the
// Chuay Jai tribe when eight contestants remained"; https://en.wikipedia.org/wiki/Survivor:_Cook_Islands
// "Aitutaki merged in the minority, four to Rarotonga's five". survivoR's boot_mapping leaves Shauhin off
// season 48's first merged stage (and lists him twice in the next), so the merge cast must not trust one stage.
test('truth: merge sizes on merge day: S48 12, S5 8, S13 9', () => {
  const rows = all.find(x => x.id === 'pred-seasons').chart.rows;
  const n = s => rows.find(r => seasonNo(r.vs) === s).n;
  assert.equal(n(48), 12);
  assert.equal(n(5), 8);
  assert.equal(n(13), 9);
});

// https://en.wikipedia.org/wiki/Survivor_(American_TV_series) : Sandra Diaz-Twine won seasons 7 and 20,
// Tony Vlachos won seasons 28 and 40; nobody else has won twice.
test('truth: the only two-time winners are Sandra (S7, S20) and Tony (S28, S40)', () => {
  assert.deepEqual([...D.facts.twoTimeWinners].sort(), ['US0112', 'US0424']);
  assert.match(core.players.US0112.full, /Sandra Diaz-Twine/);
  assert.match(core.players.US0424.full, /Tony Vlachos/);
  assert.deepEqual(seasonsWhere(w => w.id === 'US0112'), [7, 20]);
  assert.deepEqual(seasonsWhere(w => w.id === 'US0424'), [28, 40]);
});

// https://www.cheatsheet.com/news/survivor-champs-won-without-receiving-any-votes-against-them.html (May 2020):
//   Tina, Ethan, Brian, Sandra (S7), Tom, J.T., Cochran, Natalie Anderson, Nick, Tony (S40).
// https://survivingtribal.com/only-3-new-era-survivor-finalists-earned-exclusive-title : adds Mike Gabler (S43).
test('truth: eleven winning games drew zero votes against', () => {
  assert.deepEqual(seasonsWhere(w => w.va === 0), [2, 3, 5, 7, 10, 18, 26, 29, 37, 40, 43]);
});

// https://survivingtribal.com/is-winning-challenges-in-survivor-the-best-way-to-make-it-to-the-end :
//   twelve winners never won individual immunity; winners average 1.82 wins.
test('truth: twelve winners never won individual immunity; the average winner won 1.82', () => {
  assert.deepEqual(seasonsWhere(w => w.ii === 0), [2, 7, 13, 14, 15, 19, 20, 28, 34, 35, 39, 42]);
  assert.equal(W.reduce((s, w) => s + w.ii, 0), 91);
  const fnd = all.find(f => f.id === 'immunity');
  assert.equal(fnd.stat.winners, 1.82);
});

// https://screenrant.com/survivor-best-immunity-challenge-winners/ : Kim (S24) 4, Mike (S30) 5, Tom (S10) 5,
// Boston Rob (S22) 4 individual immunity wins in their winning seasons.
test('truth: individual immunity wins of four well-known winners', () => {
  assert.equal(winnerOf(24).ii, 4);
  assert.equal(winnerOf(30).ii, 5);
  assert.equal(winnerOf(10).ii, 5);
  assert.equal(winnerOf(22).ii, 4);
});

// https://en.wikipedia.org/wiki/Survivor:_Gabon : Bob Crowley won at 57, the oldest winner.
// https://en.wikipedia.org/wiki/Survivor:_Nicaragua : Jud "Fabio" Birza, "youngest person to ever win the game,
//   at age 21 years and 6 months". (Jenna Morasca was also 21 when season 6 was filmed: see docs/patterns-notes.md.)
test('truth: oldest winner Bob Crowley at 57, youngest winners are 21', () => {
  assert.deepEqual(D.facts.oldestWinner, { id: 'US0265', vs: 'US17', age: 57 });
  assert.match(core.players.US0265.full, /Crowley/);
  assert.ok(D.facts.youngestWinners.every(w => w.age === 21));
  assert.ok(D.facts.youngestWinners.some(w => w.id === 'US0321' && w.vs === 'US21'));
  assert.match(core.players.US0321.full, /Birza/);
  assert.equal(Math.min(...W.map(w => w.age)), 21);
  assert.equal(Math.max(...W.map(w => w.age)), 57);
});

// https://en.wikipedia.org/wiki/Survivor:_Micronesia (Parvati Shallow), .../Survivor:_Redemption_Island (Rob Mariano),
// .../Survivor:_Caramoan (John Cochran), .../Survivor:_Blood_vs._Water (Tyson Apostol; "the ninth season overall
// to feature returning contestants").
test('truth: returnees won four mixed seasons: Parvati, Boston Rob, Cochran, Tyson', () => {
  assert.deepEqual(D.facts.returneeWinnersMixed, [
    { vs: 'US16', id: 'US0197' }, { vs: 'US22', id: 'US0055' }, { vs: 'US26', id: 'US0348' }, { vs: 'US27', id: 'US0274' },
  ]);
  assert.match(core.players.US0197.full, /Parvati Shallow/);
  assert.match(core.players.US0055.full, /Mariano/);
  assert.match(core.players.US0348.full, /Cochran/);
  assert.match(core.players.US0274.full, /Tyson Apostol/);
  const withReturnees = [...D.facts.mixedSeasons, ...D.facts.allReturneeSeasons].map(seasonNo).sort((a, b) => a - b);
  assert.deepEqual(withReturnees.filter(n => n <= 27), [8, 11, 16, 20, 22, 23, 25, 26, 27]);
  assert.deepEqual(D.facts.allReturneeSeasons.map(seasonNo), [8, 20, 31, 34, 40, 50]);
});

// https://survivingtribal.com/survivor-by-the-numbers-historic-stats (June 2026): 751 castaways through season 50,
// and "179 idols found". Ours counts 180 (one idol was found by three players together): within 3 of theirs.
test('truth: 751 different castaways in 50 seasons; about 179 idols found', () => {
  assert.equal(D.facts.uniquePlayers, 751);
  assert.equal(D.seasons, 50);
  assert.equal(Object.keys(core.players).length, 751);
  assert.ok(Math.abs(D.facts.idolsFound - 179) <= 3, `idols found: ${D.facts.idolsFound}`);
});

// https://en.wikipedia.org/wiki/Survivor_(American_TV_series) : winners table (spot checks by name).
test('truth: winners match the Wikipedia table (Hatch, Fabio, Gabler, Bracco) and the site core', () => {
  const full = n => core.players[winnerOf(n).id].full;
  assert.match(full(1), /Richard Hatch/);
  assert.match(full(21), /Birza/);
  assert.match(full(43), /Gabler/);
  assert.match(full(50), /Aubry Bracco/);
  for (const s of core.seasons) assert.equal(winnerOf(s.n).id, s.winnerId, `season ${s.n}`);
});

// ───────────────────────── honesty rules

test('honesty: "more/less" only below the 1% line, "about the same" wording otherwise', () => {
  assert.equal(D.alpha, 0.01);
  const SAME = /about|no clear|not clearly/i;
  let checked = 0;
  for (const f of all) {
    if (!f.verdict) continue;
    assert.ok(['same', 'more', 'less', 'differs'].includes(f.verdict), f.id);
    if (f.stat && typeof f.stat.p === 'number') {
      checked++;
      assert.equal(f.verdict === 'same', f.stat.p >= D.alpha, `${f.id}: verdict ${f.verdict} with p ${f.stat.p}`);
    }
    if (f.stat && f.stat.pairs) assert.equal(f.verdict === 'same', f.stat.pairs.every(x => x.p >= D.alpha), f.id);
    if (f.verdict === 'same') assert.match(strip(f.head), SAME, `${f.id} is not different but does not say so`);
    else assert.doesNotMatch(strip(f.head), /about the same|about as|no clear|not clearly/i, f.id);
  }
  assert.ok(checked >= 25, `only ${checked} tested findings`);
  assert.equal(D.facts.tests, all.filter(f => f.stat && f.stat.p != null).length);
});

test('honesty: every tested finding keeps its p-value behind the "?"', () => {
  for (const f of all) if (f.stat && (typeof f.stat.p === 'number' || f.stat.pairs)) assert.match(f.help, /p [=<] 0\.\d+/, f.id);
});

test('honesty: no causal wording in any headline or list line', () => {
  const CAUSAL = /\b(because|causes?|caused|leads? to|thanks to|helps?|hurts?|makes? you|results? in|due to|predicts?)\b/i;
  for (const f of all) for (const t of [f.head, ...(f.list || [])]) assert.doesNotMatch(strip(t), CAUSAL, `${f.id}: ${t}`);
});

test('honesty: every finding shows its counts, and no charted group has fewer than 10 cases', () => {
  for (const f of all) {
    if (f.chart.type !== 'tiles') assert.match(f.counts || '', /^n: \d/, f.id);
    for (const it of f.chart.items || []) if (it.n != null) assert.ok(it.n >= 10, `${f.id} ${it.label}: n = ${it.n}`);
  }
});

// ───────────────────────── shape rules

test('shape: five sections, unique ids, text short enough to skim', () => {
  assert.deepEqual(D.sections.map(s => s.id), ['profile', 'far', 'edit', 'returnees', 'eras']);
  assert.equal(new Set(all.map(f => f.id)).size, all.length);
  assert.ok(all.length >= 30);
  for (const s of D.sections) assert.ok(s.label.split(' ').length <= 2, s.label);
  for (const f of all) {
    assert.ok(f.kicker.split(/\s+/).length <= 3, `${f.id} title: ${f.kicker}`);
    assert.ok(words(f.head) <= 17, `${f.id} headline has ${words(f.head)} words`);
    assert.ok(words(f.help) <= 25, `${f.id} help has ${words(f.help)} words`);
    assert.match(f.head, /\d/, `${f.id} headline states no number`);
  }
});

test('shape: every chart is one of the kinds the page can draw', () => {
  const need = {
    tiles: c => c.items.every(i => i.label && i.value != null),
    bars: c => c.items.length >= 2 && c.items.every(i => i.label && typeof i.value === 'number' && i.n > 0),
    dots: c => c.items.length >= 2 && c.items.every(i => typeof i.value === 'number' && i.value >= c.min && i.value <= c.max) && c.ref >= c.min && c.ref <= c.max,
    cols: c => c.series.every(s => s.values.length === c.cats.length && s.counts.length === c.cats.length),
    line: c => c.series.every(s => s.points.length >= 10 && s.points.every(p => typeof p.x === 'number' && typeof p.y === 'number')),
    table: c => ['edit', 'mixed', 'champs', 'pred'].includes(c.kind) && c.rows.length > 0,
  };
  for (const f of all) {
    assert.ok(need[f.chart.type], `${f.id}: unknown chart ${f.chart.type}`);
    assert.ok(need[f.chart.type](f.chart), `${f.id}: bad ${f.chart.type} chart`);
  }
});

test('shape: every linked player and season exists on the site', () => {
  const seasons = new Set(core.seasons.map(s => s.vs));
  const text = JSON.stringify(D);
  const links = [...text.matchAll(/\[\[(p|s):([A-Z0-9]+)\|/g)];
  assert.ok(links.length >= 10);
  for (const [, kind, id] of links) assert.ok(kind === 'p' ? core.players[id] : seasons.has(id), `dead link ${kind}:${id}`);
  for (const id of text.match(/US\d{4}/g)) assert.ok(core.players[id], `unknown player ${id}`);
  for (const vs of text.match(/US\d{2}(?!\d)/g)) assert.ok(seasons.has(vs), `unknown season ${vs}`);
});

test('shape: seasons 1–50 only (no season 51), finish scale centred, file small', () => {
  const text = JSON.stringify(D);
  const hit = text.match(/US51|\bS51\b|seasons? 51|S\d+–51\b|\b1–51\b/i);
  assert.equal(hit, null, `mentions season 51: ${hit && hit[0]}`);
  assert.equal(D.players, 917);
  assert.equal(D.facts.meanFinish, 0.5);
  assert.deepEqual(W.map(w => seasonNo(w.vs)), Array.from({ length: 50 }, (_, i) => i + 1));
  assert.ok(text.length < 1.5e6);
});
