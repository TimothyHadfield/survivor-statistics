// Seasons list and season pages: data/seasons.json + data/seasons/USnn.json (scripts/derive-seasons.mjs).
// Ground truth below comes from outside pages that were opened and read on 2026-12-01; the URL sits above each test.
// Every test here was watched failing once with its expected values broken (see docs/seasons-notes.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const J = p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const all = J('data/seasons.json');
const core = J('data/core.json');
const season = n => all.seasons.find(s => s.n === n);
const file = n => J(`data/seasons/US${String(n).padStart(2, '0')}.json`);
const full = id => core.players[id].full;

/** Helpers over one season file. */
function open(n) {
  const d = file(n);
  const name = Object.fromEntries(d.cast.map(c => [c.id, c.name]));
  const who = nm => { const c = d.cast.filter(x => x.name === nm); assert.equal(c.length, 1, `one ${nm} in season ${n}`); return c[0]; };
  const votersFor = nm => d.jury.votes.filter(v => v[1] === who(nm).id).map(v => name[v[0]]).sort();
  const bootOrder = d.cast.slice().sort((a, b) => b.place - a.place).map(c => c.name);
  return { d, who, votersFor, bootOrder };
}

// Tim, 2026-12-01: "don't include any data on season 51, because it's currently going and we don't want spoilers."
test('seasons: exactly US seasons 1-50, one file each, nothing from season 51', () => {
  assert.deepEqual(all.seasons.map(s => s.n), Array.from({ length: 50 }, (_, i) => i + 1));
  const files = fs.readdirSync(new URL('../data/seasons/', import.meta.url)).sort();
  assert.deepEqual(files, all.seasons.map(s => `${s.vs}.json`));
  assert.equal(all.seasons.at(-1).vs, 'US50'); // so season 50 has no "next" link
  assert.ok(!JSON.stringify(all).includes('US51'));
});

// https://en.wikipedia.org/wiki/Survivor:_Borneo
// "Richard Hatch ... defeating Kelly Wiglesworth in a 4-3 jury vote"; 16 castaways, 39 days; finale 51.7 million viewers;
// boot order and jury votes from the season summary and voting tables.
test('Borneo (S1): Hatch beat Kelly 4-3, 16 players, 39 days, finale 51.7M, boot order, jury split', () => {
  const s = season(1), { votersFor, bootOrder } = open(1);
  assert.equal(full(s.winnerId), 'Richard Hatch');
  assert.equal(s.vote, '4-3');
  assert.equal(s.cast, 16);
  assert.equal(s.days, 39);
  assert.equal(s.vFin.toFixed(1), '51.7');
  assert.deepEqual(bootOrder, ['Sonja', 'B.B.', 'Stacey', 'Ramona', 'Dirk', 'Joel', 'Gretchen', 'Greg', 'Jenna', 'Gervase',
    'Colleen', 'Sean', 'Sue', 'Rudy', 'Kelly', 'Richard']);
  assert.deepEqual(votersFor('Richard'), ['Greg', 'Rudy', 'Sean', 'Sue']);
  assert.deepEqual(votersFor('Kelly'), ['Colleen', 'Gervase', 'Jenna']);
});

// https://en.wikipedia.org/wiki/Survivor:_The_Australian_Outback
// 42 days (the only season longer than 39), 16 castaways, Tina Wesson beat Colby Donaldson 4-3; Michael Skupin was
// evacuated on day 17; Colby won the last five individual immunities; episode table: premiere 45.37M, finale 36.35M.
test('Australian Outback (S2): 42 days, Tina 4-3, Colby 5 immunities, Skupin evacuated day 17, viewers', () => {
  const s = season(2), { d, who } = open(2);
  assert.equal(full(s.winnerId), 'Tina Wesson');
  assert.equal(s.vote, '4-3');
  assert.equal(s.days, 42);
  assert.equal(s.cast, 16);
  assert.equal(who('Colby').ii, 5);
  assert.deepEqual(d.leaders.ii, { n: 5, ids: [who('Colby').id] });
  assert.equal(who('Michael').result, 'Medically evacuated');
  assert.equal(who('Michael').day, 17);
  assert.equal(s.medevacs, 1);
  assert.equal(s.vPrem, 45.37);
  assert.equal(s.vFin, 36.35);
});

// https://en.wikipedia.org/wiki/Survivor:_Cagayan
// A 2-finalist season: Tony Vlachos beat Woo Hwang 8-1, and Tasha Fox cast the only vote for Woo.
// 18 castaways in three starting tribes, 39 days; Lindsey Ogle quit.
test('Cagayan (S28): Tony 8-1 over Woo (only Tasha voted Woo), 18 players, 3 tribes, Lindsey quit', () => {
  const s = season(28), { d, who, votersFor } = open(28);
  assert.equal(full(s.winnerId), 'Tony Vlachos');
  assert.equal(s.vote, '8-1');
  assert.equal(s.finalists, 2);
  assert.deepEqual(votersFor('Woo'), ['Tasha']);
  assert.equal(votersFor('Tony').length, 8);
  assert.equal(s.cast, 18);
  assert.equal(d.tribes.filter(t => t.status === 'Original').length, 3);
  assert.equal(s.days, 39);
  assert.equal(who('Lindsey').result, 'Quit');
  assert.equal(s.quits, 1);
});

// https://en.wikipedia.org/wiki/Survivor:_Edge_of_Extinction
// A 3-finalist season: Chris Underwood won 9-4-0 over Gavin Whitson and Julie Rosenberg. Chris was the 3rd person
// voted out (day 8) and came back from the Edge of Extinction in the finale; Rick Devens was voted out on day 11
// and came back at the merge. 18 castaways, four of them returning players; 13 jurors.
test('Edge of Extinction (S38): Chris won 9-4-0 after being voted out on day 8; Rick out day 11 and back', () => {
  const s = season(38), { d, who, votersFor } = open(38);
  assert.equal(full(s.winnerId), 'Chris Underwood');
  assert.equal(s.vote, '9-4-0');
  assert.equal(s.finalists, 3);
  assert.equal(votersFor('Gavin').length, 4);
  assert.equal(votersFor('Julie').length, 0);
  assert.equal(d.jury.votes.length, 13);
  assert.equal(d.limbo, 'Edge of Extinction');
  const chris = who('Chris'), rick = who('Rick');
  assert.deepEqual(chris.before, [{ ep: 3, day: 8, result: '3rd voted out' }]);
  assert.deepEqual(chris.back, [d.episodes.at(-1).ep]); // back in the finale
  assert.equal(rick.before[0].day, 11);
  assert.equal(rick.back.length, 1);
  assert.equal(rick.back[0], d.grid.merge); // back at the merge
  assert.equal(s.cast, 18);
  assert.equal(s.returnees, 4);
  assert.equal(s.quits, 0); // Keith and Wendy left the Edge after being voted out: not counted as quits
  assert.deepEqual(d.cast.filter(c => c.prev).map(c => c.name).sort(), ['Aubry', 'David', 'Joe', 'Kelley']);
});

// https://en.wikipedia.org/wiki/Survivor:_Winners_at_War
// 20 returning winners, 39 days; Tony Vlachos won 12-4-0 over Natalie Anderson and Michele Fitzgerald. Natalie was
// the 1st voted out (day 2) and returned from the Edge on day 35; Tyson was voted out on day 11 and returned at the
// merge; Sarah lost the final-four fire-making; 16 jurors.
test('Winners at War (S40): Tony 12-4-0, 20 returnees, Natalie out day 2 and back for the finale', () => {
  const s = season(40), { d, who, votersFor } = open(40);
  assert.equal(full(s.winnerId), 'Tony Vlachos');
  assert.equal(s.vote, '12-4-0');
  assert.equal(s.cast, 20);
  assert.equal(s.returnees, 20);
  assert.equal(s.days, 39);
  assert.equal(d.jury.votes.length, 16);
  assert.equal(votersFor('Natalie').length, 4);
  assert.equal(votersFor('Michele').length, 0);
  const natalie = who('Natalie'), tyson = who('Tyson');
  assert.deepEqual(natalie.before, [{ ep: 1, day: 2, result: '1st voted out' }]);
  assert.deepEqual(natalie.back, [d.episodes.at(-1).ep]);
  assert.equal(natalie.place, 2);
  assert.equal(tyson.before[0].day, 11);
  assert.deepEqual(tyson.back, [d.grid.merge]);
  assert.equal(who('Sarah').result, 'Lost final 4 fire challenge');
});

// https://en.wikipedia.org/wiki/Survivor_41
// "a shortened season spanning only 26 of the usual 39 days due to the COVID-19 pandemic"; Erika Casupanan won 7-1-0
// over Deshawn Radden and Xander Hastings; 18 castaways.
test('26 days starts at season 41: every earlier season is 39 (S2: 42), every later one 26; Erika won 7-1-0', () => {
  for (const s of all.seasons) assert.equal(s.days, s.n >= 41 ? 26 : s.n === 2 ? 42 : 39, `season ${s.n}`);
  const s = season(41), { votersFor } = open(41);
  assert.equal(full(s.winnerId), 'Erika Casupanan');
  assert.equal(s.vote, '7-1-0');
  assert.equal(s.cast, 18);
  assert.deepEqual(votersFor('Deshawn'), ['Danny']);
  assert.equal(votersFor('Xander').length, 0);
});

// https://en.wikipedia.org/wiki/Survivor_50:_In_the_Hands_of_the_Fans
// Aubry Bracco won 8-3-0 over Jonathan Young (runner-up) and Joe Hunter; 24 returning players, 26 days; the sixth
// season with an all-returnee cast; Rizo Velovic lost the fire-making to Jonathan; finale aired May 20, 2026.
test('Season 50: Aubry Bracco 8-3-0 over Jonathan and Joe, 24 returnees, sixth all-returnee season', () => {
  const s = season(50), { d, who, votersFor } = open(50);
  assert.equal(full(s.winnerId), 'Aubry Bracco');
  assert.equal(s.vote, '8-3-0');
  assert.equal(s.cast, 24);
  assert.equal(s.returnees, 24);
  assert.equal(s.days, 26);
  assert.equal(who('Jonathan').place, 2);
  assert.equal(votersFor('Jonathan').length, 3);
  assert.equal(who('Joe').place, 3);
  assert.equal(votersFor('Joe').length, 0);
  assert.equal(who('Rizo').how, 'fire-making');
  assert.equal(s.ended, '2026-05-20');
  assert.equal(d.episodes.at(-1).kind, 'finale');
  assert.deepEqual(all.seasons.filter(x => x.returnees === x.cast).map(x => x.n), [8, 20, 31, 34, 40, 50]);
});

// https://www.tvline.com/2035397/survivor-eras-ranked/ (Nov 26, 2025): Classic 1-8, Golden Age 9-20, then three eras
// covering 21-40 (21-26, 27-32, 33-40), New Era 41+. The page merges the three middle ones so each era has 8+ seasons.
test('eras: cut-offs after seasons 8, 20 and 40; every season in exactly one era; totals add up', () => {
  assert.deepEqual(all.eras.map(e => [e.name, e.from, e.to, e.seasons]),
    [['Classic', 1, 8, 8], ['Golden age', 9, 20, 12], ['Middle', 21, 40, 20], ['New era', 41, 50, 10]]);
  assert.equal(all.eras.reduce((n, e) => n + e.winnersF + e.winnersM, 0), 50);
  assert.equal(all.eras.reduce((n, e) => n + e.players, 0), all.seasons.reduce((n, s) => n + s.cast, 0));
  assert.equal(all.eras.at(-1).days, 26);
  assert.equal(all.eras[0].final3, 0); // Borneo to All-Stars all had a final two
  assert.ok(all.eras.every(e => e.seasons >= 8));
});

// Internal: the page's numbers agree with each other and with the dataset's own summary table.
test('every season: vote string matches the dataset summary and the jury ballots; map and cast line up', () => {
  const summary = Object.fromEntries(J('data/raw/season_summary.json').filter(r => r.version === 'US').map(r => [r.version_season, r]));
  for (const s of all.seasons) {
    const d = file(s.n), r = summary[s.vs];
    assert.equal(s.vote, r.final_vote, `${s.vs} vote`);
    assert.equal(s.cast, d.cast.length, `${s.vs} cast`);
    assert.equal(s.cast, r.n_cast, `${s.vs} cast vs summary`);
    const tally = d.jury.finalists.map(f => d.jury.votes.filter(v => v[1] === f).length);
    assert.equal(tally.join('-'), s.vote, `${s.vs} ballots`);
    assert.equal(d.jury.finalists[0], s.winnerId, `${s.vs} winner tops the jury vote`);
    assert.equal(d.cast.filter(c => c.winner).length, 1, `${s.vs} one winner`);
    assert.deepEqual(d.cast.map(c => c.place), d.cast.map((_, i) => i + 1), `${s.vs} places 1..n`);
    for (const c of d.cast) {
      assert.equal(d.grid.rows[c.id].length, d.grid.eps.length, `${s.vs} ${c.name} map row`);
      assert.equal(c.before.length, c.back.length, `${s.vs} ${c.name}: every earlier exit has a return`);
      if (c.finalist) assert.equal(c.jv, d.jury.votes.filter(v => v[1] === c.id).length, `${s.vs} ${c.name} jury votes`);
    }
    assert.ok(Math.abs(s.vAvg - r.viewers_mean / 1e6) < 0.011, `${s.vs} average viewers`);
  }
});
