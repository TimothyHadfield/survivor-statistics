// Cast page: ground truth from outside sources (each opened 2026-12-01) + internal consistency.
// Every expected value lives in E so the mutation check (docs/cast-notes.md) can break each one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build, occGroup, fisher, wilson, regionOf, ageBand } from '../scripts/derive-cast.mjs';

const file = JSON.parse(fs.readFileSync(new URL('../data/cast.json', import.meta.url)));
const core = JSON.parse(fs.readFileSync(new URL('../data/core.json', import.meta.url)));
const built = build();
const rows = built._rows;
const name = id => core.players[id].full;
const row = (re, vs) => { const r = rows.filter(x => re.test(name(x.id)) && x.vs === vs); assert.equal(r.length, 1, `${re} in ${vs}`); return r[0]; };
const dim = key => file.groups.find(d => d.key === key);
const grp = (key, k) => dim(key).groups.find(g => g.k === k);

const E = {
  // https://en.wikipedia.org/wiki/Rudy_Boesch : "At age 75, Boesch was the oldest contestant ever, topping the record he set four years prior."
  oldest: { who: /Rudy Boesch/, age: 75, vs: 'US08', earlierAge: 72 },
  // https://en.wikipedia.org/wiki/Survivor:_Millennials_vs._Gen_X (Will Wahl, 18, Long Valley, New Jersey)
  // https://en.wikipedia.org/wiki/Survivor:_Ghost_Island (Michael Yerger, 18, Los Angeles, California)
  youngestAge: 18, youngest: ['Michael Yerger', 'Will Wahl'], willState: 'New Jersey', willCity: 'Long Valley',
  // https://en.wikipedia.org/wiki/Survivor:_Nicaragua : "Birza became the youngest person to ever win the game, at age 21 years and 6 months"
  youngestWinner: { who: /Jud Birza/, age: 21, vs: 'US21' },
  // https://en.wikipedia.org/wiki/Survivor:_Gabon : "Crowley is the oldest survivor winner to date, by both birthday and age at victory." (57, Portland, Maine)
  // DISAGREEMENT (city only): Wikipedia's table says Portland; the dataset says South Portland, the neighbouring city. Pinned to the dataset.
  oldestWinner: { who: /Crowley/, age: 57, vs: 'US17', state: 'Maine', city: 'South Portland' },
  // https://en.wikipedia.org/wiki/Survivor_(American_TV_series) season table, winners of seasons 1-50. Women won these seasons
  // (Tina, Vecepia, Jenna M., Sandra, Amber, Danni, Parvati, Natalie W., Sandra, Sophie, Kim, Denise, Natalie A., Michele, Sarah,
  // Erika, Maryanne, Dee, Kenzie, Rachel, Savannah, Aubry): 22 wins by 21 women (Sandra Diaz-Twine twice).
  womenWonSeasons: [2, 4, 6, 7, 8, 11, 16, 19, 20, 23, 24, 25, 29, 32, 34, 41, 42, 45, 46, 47, 49, 50], womenWinners: 21,
  // https://en.wikipedia.org/wiki/Survivor:_Borneo contestants table: Richard Hatch, 39, Newport, Rhode Island.
  // https://en.wikipedia.org/wiki/Richard_Hatch_(Survivor_contestant) : "Hatch was a corporate trainer and consultant for his own business"
  hatch: { age: 39, state: 'Rhode Island', city: 'Newport', occ: 'Business & finance' },
  // Same Borneo table: Sonja Christopher 63, Walnut Creek, California; B.B. Andersen 64, Mission Hills, Kansas.
  sonja: { age: 63, state: 'California' }, bb: { age: 64, state: 'Kansas' },
  // https://en.wikipedia.org/wiki/Survivor:_The_Australian_Outback : Tina Wesson, 40, Knoxville, Tennessee.
  tina: { age: 40, state: 'Tennessee', city: 'Knoxville' },
  // https://en.wikipedia.org/wiki/Survivor:_Nicaragua : Jimmy Johnson, 67, Islamorada, Florida.
  jimmy: { age: 67, state: 'Florida' },
  // https://en.wikipedia.org/wiki/Tony_Vlachos : "is an American police officer and reality television personality"
  tonyOcc: 'Police, fire & military',
  // https://en.wikipedia.org/wiki/Survivor_47 contestants table: Sue Smey, 58, Putnam Valley, New York, 2nd runner-up.
  sue: { age: 58, place: 3, state: 'New York' },
  // CBS, 2020-11-09: at least 50% BIPOC casts "beginning with the 2021-22 broadcast TV season"
  // https://tvline.com/2020/11/09/cbs-reality-shows-diversity-2021-22-tv-season/
  // https://www.cnbc.com/2020/11/09/cbs-reality-shows-must-now-have-50percent-non-white-casts-network-says.html
  // https://en.wikipedia.org/wiki/Survivor_(American_TV_series) : "Survivor 41 was the first season to implement this rule."
  targetSeason: 41, targetSeasonStart: '2021-09-01', targetSeasonEnd: '2022-08-31',
  // DISAGREEMENT: https://en.wikipedia.org/wiki/Survivor_41 lists Erika Casupanan as 31; the dataset says 32 (see docs/cast-notes.md).
  erikaDatasetAge: 32,
  // Internal totals.
  spots: 917, people: 751, seasons: 50, winners: 50, first3: 150, meanPctl: 50,
  fisherTea: 0.4857, wilsonLo: 0.2366, wilsonHi: 0.7634,
};

test('truth: oldest castaway ever is Rudy Boesch at 75 (All-Stars), 72 in Borneo', () => {
  const top = file.extremes.oldest[0];
  assert.match(name(top.id), E.oldest.who); assert.equal(top.age, E.oldest.age); assert.equal(top.vs, E.oldest.vs);
  assert.equal(row(/Rudy Boesch/, 'US01').age, E.oldest.earlierAge);
  assert.equal(Math.max(...rows.map(r => r.age)), E.oldest.age);
});

test('truth: the youngest castaways were 18 (Will Wahl, Michael Yerger)', () => {
  const youngest = file.extremes.youngest.filter(r => r.age === E.youngestAge).map(r => name(r.id)).sort();
  assert.deepEqual(youngest, E.youngest);
  assert.equal(Math.min(...rows.map(r => r.age)), E.youngestAge);
  const will = row(/Will Wahl/, 'US33'); assert.equal(will.state, E.willState); assert.equal(will.city, E.willCity);
});

test('truth: youngest winner is Jud "Fabio" Birza at 21; oldest is Bob Crowley at 57', () => {
  const y = file.extremes.youngestWinners[0], o = file.extremes.oldestWinners[0];
  assert.match(name(y.id), E.youngestWinner.who); assert.equal(y.age, E.youngestWinner.age); assert.equal(y.vs, E.youngestWinner.vs);
  assert.match(name(o.id), E.oldestWinner.who); assert.equal(o.age, E.oldestWinner.age); assert.equal(o.vs, E.oldestWinner.vs);
  const bob = row(/Crowley/, 'US17'); assert.equal(bob.state, E.oldestWinner.state); assert.equal(bob.city, E.oldestWinner.city);
});

test('truth: women won 22 of the 50 seasons (21 different women)', () => {
  const won = rows.filter(r => r.win && r.g.gender === 'Female').map(r => r.s).sort((a, b) => a - b);
  assert.deepEqual(won, E.womenWonSeasons);
  assert.equal(file.extremes.womenWins, E.womenWonSeasons.length);
  assert.equal(file.extremes.womenWinners, E.womenWinners);
  assert.equal(grp('gender', 'Female').win.x, E.womenWonSeasons.length);
});

test('truth: Richard Hatch was 39, from Newport, Rhode Island, a corporate trainer', () => {
  const r = row(/Richard Hatch/, 'US01');
  assert.equal(r.age, E.hatch.age); assert.equal(r.state, E.hatch.state); assert.equal(r.city, E.hatch.city); assert.equal(r.g.occ, E.hatch.occ);
  assert.equal(r.g.region, 'Northeast'); assert.equal(r.g.age, '30–39');
});

test('truth: ages and home states of Sonja, B.B., Tina Wesson, Jimmy Johnson', () => {
  for (const [re, vs, e] of [[/Sonja Christopher/, 'US01', E.sonja], [/B\.B\. Andersen/, 'US01', E.bb], [/Tina Wesson/, 'US02', E.tina], [/Jimmy Johnson/, 'US21', E.jimmy]]) {
    const r = row(re, vs); assert.equal(r.age, e.age, String(re)); assert.equal(r.state, e.state, String(re));
    if (e.city) assert.equal(r.city, e.city);
  }
});

test('truth: Tony Vlachos is a police officer', () => {
  assert.equal(row(/Tony Vlachos/, 'US28').g.occ, E.tonyOcc);
});

test('truth: Sue Smey (58, season 47, 3rd) is the oldest castaway to reach a final', () => {
  const top = file.extremes.oldestFinalists[0];
  assert.match(name(top.id), /Sue Smey/); assert.equal(top.age, E.sue.age); assert.equal(top.place, E.sue.place);
  assert.equal(row(/Sue Smey/, 'US47').state, E.sue.state);
  assert.equal(Math.max(...rows.filter(r => r.ftc).map(r => r.age)), E.sue.age);
});

test('truth: the CBS 50% casting target began with season 41 (2021-22 broadcast season)', () => {
  assert.equal(file.time.targetFirstSeason, E.targetSeason);
  const premiered = n => core.seasons.find(s => s.n === n).premiered;
  const inSeason = d => d >= E.targetSeasonStart && d <= E.targetSeasonEnd;
  const firstInWindow = core.seasons.filter(s => inSeason(s.premiered)).map(s => s.n).sort((a, b) => a - b)[0];
  assert.equal(firstInWindow, E.targetSeason);
  assert.ok(premiered(E.targetSeason - 1) < E.targetSeasonStart);
  // before / after are split at that season and cover every cast spot
  assert.equal(file.time.before.cast + file.time.after.cast, E.spots);
  assert.equal(file.time.after.cast, rows.filter(r => r.s >= E.targetSeason).length);
  assert.equal(file.time.after.bipoc, rows.filter(r => r.s >= E.targetSeason && r.flags.bipoc).length);
});

test('known disagreement: Erika Casupanan is 32 in the dataset (Wikipedia: 31)', () => {
  assert.equal(row(/Erika Casupanan/, 'US41').age, E.erikaDatasetAge);
});

test('totals: 917 cast spots, 751 people, 50 seasons, and every split adds up', () => {
  assert.equal(rows.length, E.spots); assert.equal(file.who.people, E.people); assert.equal(file.who.seasons, E.seasons);
  assert.equal(file.overall.pctl.v, E.meanPctl);
  for (const d of file.groups) {
    if (d.overlap || d.key === 'expMixed') continue;
    const sum = m => d.groups.reduce((a, g) => a + (m ? g[m].x : g.n), 0);
    assert.equal(sum(), E.spots, d.key + ' spots');
    assert.equal(sum('win'), E.winners, d.key + ' winners');
    assert.equal(sum('first'), E.seasons, d.key + ' first out');
    assert.equal(sum('first3'), E.first3, d.key + ' first three');
  }
  for (const list of [file.who.gender, file.who.occ, file.who.collar, file.who.regions, file.who.age.bands])
    assert.equal(list.reduce((a, g) => a + g.n, 0), E.people);
  assert.equal(file.who.states.reduce((a, s) => a + s.n, 0) + file.who.outside.reduce((a, s) => a + s.n, 0), E.people);
  assert.equal(file.who.age.hist.reduce((a, [, n]) => a + n, 0), E.people);
});

test('per season: cast sizes match core.json, one winner, one first out, percentiles run 0 to 100', () => {
  for (const s of core.seasons) {
    const l = rows.filter(r => r.vs === s.vs);
    assert.equal(l.length, s.cast, s.vs);
    assert.equal(l.filter(r => r.win).length, 1, s.vs + ' winner');
    assert.equal(l.filter(r => r.first).length, 1, s.vs + ' first out');
    assert.equal(l.filter(r => r.first3).length, 3, s.vs + ' first three');
    assert.equal(Math.max(...l.map(r => r.pctl)), 100); assert.equal(Math.min(...l.map(r => r.pctl)), 0);
    assert.equal(l.filter(r => r.ftc).length, s.finalists, s.vs + ' finalists');
    const t = file.time.seasons.find(x => x.vs === s.vs);
    assert.equal(t.cast, s.cast); assert.equal(t.female + t.male + t.nonbinary, s.cast);
  }
});

test('first-time vs returning: all-returnee seasons are 8, 20, 31, 34, 40, 50', () => {
  const all = file.who.returning.filter(r => r.ret === r.cast).map(r => r.s);
  assert.deepEqual(all, [8, 20, 31, 34, 40, 50]);
  assert.equal(grp('exp', 'First time').n, E.people);
  assert.equal(grp('exp', 'First time').n + grp('exp', 'Returning').n, E.spots);
});

test('verdicts: a group is only called higher/lower when it has enough cast spots, and zero counts are not "lower"', () => {
  for (const d of file.groups) for (const g of d.groups) for (const m of ['pctl', 'merge', 'jury', 'ftc', 'win', 'first', 'first3']) {
    const st = g[m];
    assert.ok(['same', 'higher', 'lower', 'few'].includes(st.verdict));
    if (g.n < file.meta.minN) assert.equal(st.verdict, 'few', `${d.key}/${g.k}/${m}`);
    if (st.verdict === 'higher') assert.ok(st.v > st.rest); if (st.verdict === 'lower') assert.ok(st.v < st.rest);
    if (st.lo != null) assert.ok(st.lo <= st.v + 1e-9 && st.v <= st.hi + 1e-9, `${d.key}/${g.k}/${m} interval holds the value`);
  }
  const tech = grp('occ', 'Tech & science');
  assert.equal(tech.win.x, 0); assert.equal(tech.win.verdict, 'same'); assert.ok(tech.win.hi > 0);
});

test('statistics helpers: Fisher exact and Wilson match textbook values', () => {
  assert.equal(Math.round(fisher(3, 4, 1, 4) * 1e4) / 1e4, E.fisherTea); // lady tasting tea
  assert.equal(fisher(5, 10, 5, 10), 1);
  const [lo, hi] = wilson(5, 10);
  assert.equal(Math.round(lo * 1e4) / 1e4, E.wilsonLo); assert.equal(Math.round(hi * 1e4) / 1e4, E.wilsonHi);
});

test('job groups: the keyword rule puts well-known jobs where a person would, and "Other" stays small', () => {
  const cases = {
    'Attorney': 'Law', 'Law Student': 'Student', 'Pharmaceutical Sales': 'Sales & marketing', 'ER Doctor': 'Health',
    'Firefighter': 'Police, fire & military', 'Marine Animal Trainer': 'Trades & outdoors', 'General Contractor': 'Trades & outdoors',
    'Factory Worker': 'Trades & outdoors', 'Hairstylist': 'Service & hospitality', 'Make-Up Artist': 'Service & hospitality',
    'Corporate Lawyer': 'Law', 'Software Engineer': 'Tech & science', 'Personal Trainer': 'Sports & fitness', 'Teacher': 'Education',
    'Pro Poker Player': 'Other', 'Social Worker': 'Community & faith', 'Waiter;Photographer': 'Service & hospitality', 'Homemaker': 'Home & family',
  };
  for (const [title, group] of Object.entries(cases)) assert.equal(occGroup(title), group, title);
  const other = file.who.occ.find(o => o.k === 'Other');
  assert.ok(other.n / E.people < 0.05, `Other is ${other.n}`);
  assert.equal(regionOf('D.C.'), 'South'); assert.equal(regionOf('Ontario'), 'Outside the states'); assert.equal(regionOf('Tennasse'), 'South');
  assert.equal(ageBand(24), '18–24'); assert.equal(ageBand(25), '25–29'); assert.equal(ageBand(50), '50+');
});

test('data/cast.json is exactly what scripts/derive-cast.mjs builds (same numbers on every run)', () => {
  const { _rows, ...fresh } = built;
  assert.equal(JSON.stringify(JSON.parse(JSON.stringify(fresh))), JSON.stringify(file));
});

test('no spoilers: nothing beyond season 50 in the cast data', () => {
  const text = fs.readFileSync(new URL('../data/cast.json', import.meta.url), 'utf8');
  assert.ok(!/US51\b/.test(text));
  assert.equal(Math.max(...file.time.seasons.map(s => s.s)), E.seasons);
  assert.equal(file.time.seasons.length, E.seasons);
  const ids = text.match(/US0\d{3}\b/g) || [];
  assert.ok(ids.every(id => Number(id.slice(2)) <= 751));
  const page = fs.readFileSync(new URL('../js/pages/cast.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../docs/cast-notes.md', import.meta.url), 'utf8');
  assert.ok(!/season 51|\bS51\b|US51|\b51st\b/i.test(page));
});
