// Votes tab data: ground truth from outside sources, plus checks that the numbers agree with each other.
// Run: node --test tests/votes.test.mjs   (after node scripts/derive-votes.mjs)
// Every expected value below was watched failing once (2026-12-01) by breaking `eq`/`ok` and re-running.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const load = f => JSON.parse(readFileSync(new URL(f, root), 'utf8'));
const D = load('data/votes.json'), X = load('data/votes-pairs.json'), C = load('data/core.json');

const eq = (actual, expected, msg) => assert.deepEqual(actual, expected, msg);
const ok = (cond, msg) => assert.ok(cond, msg);

/** Player id from the full name in core.json (never typed by hand). */
const id = full => {
  const m = Object.values(C.players).filter(p => p.full === full);
  assert.equal(m.length, 1, `exactly one player called ${full}`);
  return m[0].id;
};
// career row: [id, seasons, attended, survived, votedOut, votedAt, correct, votesCounted, votesCancelled]
const career = full => { const r = D.career.find(x => x[0] === id(full)); assert.ok(r, 'career row for ' + full); return { seasons: r[1], att: r[2], surv: r[3], out: r[4], voted: r[5], right: r[6], votes: r[7], nulled: r[8] }; };
// season row: [id, vs, attended, survived, votedOut, votedAt, correct, votesCounted, votesCancelled, place, flag]
const season = (full, vs) => { const r = D.seasons.find(x => x[0] === id(full) && x[1] === vs); assert.ok(r, `season row for ${full} ${vs}`); return { att: r[2], surv: r[3], out: r[4], voted: r[5], right: r[6], votes: r[7], nulled: r[8], place: r[9], flag: r[10] }; };
const final = vs => D.jury.finals.find(f => f.vs === vs);

// ---- Ground truth ---------------------------------------------------------------------------------------------------

test('career votes against match True Dork Times', () => {
  // https://truedorktimes.com/survivor/boxscores/vap-career.htm  (VAP = votes against, revotes and voided votes left out)
  eq(career('Oscar Lusth').votes, 41, 'Ozzy');
  eq(career('Andrea Boehlke').votes, 36, 'Andrea');
  eq(career('Ciera Eastin').votes, 32, 'Ciera');
  eq(career('Aubry Bracco').votes, 27, 'Aubry');
});

test('single-season votes against match True Dork Times', () => {
  // https://truedorktimes.com/survivor/boxscores/vap-season.htm
  eq(season('Laura Morett', 'US27').votes, 19, 'Laura Morett, Blood vs. Water');
  eq(season('Phillip Sheppard', 'US22').votes, 17, 'Phillip, Redemption Island');
  eq(season('Oscar Lusth', 'US23').votes, 17, 'Ozzy, South Pacific');
  const top = Math.max(...D.seasons.map(r => r[7]));
  eq(top, 19, 'nobody has more than Laura Morett in one season');
});

test('voting for the person voted out: Russell Hantz and Natalie White went 14 for 14 in Samoa', () => {
  // https://truedorktimes.com/survivor/boxscores/tribal.htm  (VFB = voted for the boot)
  for (const who of ['Russell Hantz', 'Natalie White']) {
    const s = season(who, 'US19');
    eq([s.right, s.voted], [14, 14], who);
  }
  eq(Math.max(...D.seasons.map(r => r[6])), 14, '14 is the single-season record');
});

test('most career votes on the wrong side: Keith Nale and Ozzy, 14 each', () => {
  // https://truedorktimes.com/survivor/boxscores/nonvfb-career.htm
  for (const who of ['Keith Nale', 'Oscar Lusth']) { const c = career(who); eq(c.voted - c.right, 14, who); }
  eq(Math.max(...D.career.map(r => r[5] - r[6])), 14, 'nobody has more than 14');
  // Eddie Fox, Caramoan: 9 of 11 votes missed (same page family, single season).
  const e = season('Edward Fox', 'US26');
  eq([e.voted - e.right, e.voted], [9, 11], 'Eddie Fox');
});

test('biggest single plays: Kelley Wentworth cancelled 9 votes, Kaleb\'s Shot in the Dark 11', () => {
  // https://truedorktimes.com/survivor/boxscores/votes-voided-play.htm
  // https://en.wikipedia.org/wiki/Survivor:_Cambodia  (Savage voted out 3 votes to 0 after 9 votes for Kelley were cancelled)
  const kelley = D.idols.topPlays.find(p => p.vs === 'US31' && p.by === id('Kelley Wentworth') && p.votes === 9);
  ok(kelley && kelley.saved, 'Kelley, Cambodia, 9 votes, saved her');
  eq(Math.max(...D.idols.topPlays.map(p => p.votes)), 9, '9 is the most for an idol');
  const kaleb = D.idols.sitd.find(s => s.id === id('Kaleb Gebrewold'));
  eq([kaleb.vs, kaleb.votes, kaleb.safe, kaleb.out], ['US45', 11, true, false], 'Kaleb, season 45');
  // https://en.wikipedia.org/wiki/Survivor:_Island_of_the_Idols  (7 votes against Karishma cancelled on day 30)
  ok(D.idols.topPlays.some(p => p.vs === 'US39' && p.for === id('Karishma Patel') && p.votes === 7), 'Karishma, 7 votes');
  eq(season('Karishma Patel', 'US39').nulled, 7, 'Karishma season total of cancelled votes');
});

test('Rick Devens found 4 idols in Edge of Extinction', () => {
  // https://truedorktimes.com/survivor/boxscores/idolsfound-season.htm
  const rick = D.idols.players.find(p => p.id === id('Rick Devens'));
  eq([rick.bestFound, rick.bestVs], [4, 'US38'], 'Rick Devens');
  eq(Math.max(...D.idols.players.map(p => p.bestFound)), 4, '4 is the single-season record');
});

test('Heroes vs. Villains: Parvati\'s idol for Jerri cancelled 5 votes', () => {
  // https://en.wikipedia.org/wiki/Survivor:_Heroes_vs._Villains  (J.T. voted out 5-0; five votes against Jerri did not count)
  const play = D.idols.topPlays.find(p => p.vs === 'US20' && p.by === id('Parvati Shallow') && p.for === id('Jerri Manthey'));
  ok(play, 'the play is listed');
  eq([play.votes, play.saved], [5, true], 'votes cancelled, and it saved Jerri');
});

test('final votes: Aubry 8-3-0, Jeremy 10-0-0, Adam 10-0-0', () => {
  // https://en.wikipedia.org/wiki/Survivor_50:_In_the_Hands_of_the_Fans
  // https://en.wikipedia.org/wiki/Survivor:_Cambodia
  // https://en.wikipedia.org/wiki/Survivor:_Millennials_vs._Gen_X
  for (const [vs, winner, votes] of [['US50', 'Aubry Bracco', [8, 3, 0]], ['US31', 'Jeremy Collins', [10, 0, 0]], ['US33', 'Adam Klein', [10, 0, 0]]]) {
    const f = final(vs);
    eq(f.finalists[0].id, id(winner), vs + ' winner');
    eq(f.finalists.map(x => x.votes), votes, vs + ' vote');
    eq(C.seasons.find(s => s.vs === vs).winnerId, id(winner), vs + ' agrees with core.json');
  }
});

test('Millennials vs. Gen X: Jessica Lewis went home on a rock draw after a 5-5 tie', () => {
  // https://en.wikipedia.org/wiki/Survivor:_Millennials_vs._Gen_X
  const t = D.tribal.ties.find(x => x.vs === 'US33' && x.res === 'rocks');
  ok(t, 'a rock draw in season 33');
  eq([t.out, t.vote, t.day], [id('Jessica Lewis'), '5-5', 30], 'who, first vote, day');
  eq(D.tribal.totals.rocks, 3, 'three rock draws in 50 seasons');
});

test('season 46: Jem, Hunter, Tiffany and Venus were all voted out holding an idol', () => {
  // https://www.yahoo.com/entertainment/survivor-season-46-breaks-record-020324574.html
  const held = new Set(D.idols.outWith.filter(o => o.vs === 'US46' && o.idol).map(o => o.id));
  for (const who of ['Jem Hussain-Adams', 'Hunter McKnight', 'Tiffany Nicole Ervin', 'Venus Vafa']) ok(held.has(id(who)), who);
});

test('winners with the most votes against: Ben 11, Aras 9, Chris Underwood 9, Boston Rob 7', () => {
  // https://screenrant.com/survivor-winners-most-least-votes-cast/  (counts every vote cast, idol-cancelled ones included)
  for (const [who, vs, total] of [['Ben Driebergen', 'US35', 11], ['Aras Baskauskas', 'US12', 9], ['Chris Underwood', 'US38', 9], ['Rob Mariano', 'US22', 7]]) {
    const s = season(who, vs);
    eq(s.flag, 2, who + ' won that season');
    eq(s.votes + s.nulled, total, who);
  }
});

// ---- The numbers agree with each other ------------------------------------------------------------------------------

test('no spoilers and nothing oversized', () => {
  eq(C.seasons.length, 50, 'core covers 50 seasons');
  for (const f of ['data/votes.json', 'data/votes-pairs.json']) {
    const text = readFileSync(new URL(f, root), 'utf8');
    ok(!/US51/.test(text), f + ' has no season 51');
    ok(statSync(new URL(f, root)).size < 1.5e6, f + ' is under 1.5 MB');
    for (const m of text.match(/US\d{4}/g) || []) ok(C.players[m], `${f}: ${m} is a known player`);
  }
  eq(D.jury.finals.length, 50, 'one final vote per season');
  eq(D.idols.seasons.length, 50, 'one idol row per season');
  eq(D.shape.seasons.length, 50, 'one vote-shape row per season');
});

test('tribal totals add up', () => {
  const T = D.tribal.totals, m = D.tribal.margins;
  eq(m.tie + m[1] + m[2] + m[3] + m['4+'], T.withVote - T.allCancelled, 'every counted vote has a margin');
  eq(m.tie, T.ties, 'ties'); eq(m[1], T.oneVote, 'one-vote margins');
  eq(D.tribal.ties.length, T.ties + T.allCancelled, 'tie list');
  eq(D.tribal.ties.filter(t => t.res === 'rocks').length, T.rocks, 'rock draws');
  eq(D.tribal.f4fire.length, T.f4fire, 'final-four fire');
  eq(D.tribal.f4fire.map(f => f.vs), Array.from({ length: 16 }, (_, i) => 'US' + (35 + i)), 'final-four fire every season since 35');
  const S = D.shape, B = S.bootVote;
  eq(S.targets.one + S.targets.two + S.targets.three, T.withVote, 'names written');
  eq(B.alone + B.company + B.noVote, T.withVote, 'the boot voted alone, with someone, or not at all');
  eq(S.seasons.reduce((a, s) => a + s.votes, 0), T.withVote, 'votes by season');
  eq(S.seasons.reduce((a, s) => a + s.unanimous, 0), T.unanimous, 'unanimous by season');
  eq(S.stages.reduce((a, s) => a + s.unanimous, 0), T.unanimous, 'unanimous by stage');
});

test('career rows are the sum of season rows', () => {
  const sum = new Map(); // players who sat at one tribal or more (a few left before their first)
  for (const r of D.seasons.filter(x => D.career.some(c => c[0] === x[0]))) { const s = sum.get(r[0]) || [0, 0, 0, 0, 0, 0, 0, 0]; s[0]++; for (let i = 1; i <= 7; i++) s[i] += r[i + 1]; sum.set(r[0], s); }
  eq(D.career.length, new Set(D.seasons.filter(r => r[2] > 0).map(r => r[0])).size, 'one career row per player who attended a tribal');
  for (const r of D.career) eq(r.slice(1), sum.get(r[0]), 'career row ' + r[0]);
  for (const r of D.seasons) {
    eq(r[2], r[3] + r[4], `attended = survived + voted out (${r[0]} ${r[1]})`);
    ok(r[6] <= r[5] && r[5] <= r[2] + 3, `right <= voted (${r[0]} ${r[1]})`);
    ok(r[4] <= 3, 'voted out at most three times in a season (Redemption Island, Edge of Extinction)');
  }
  // Every vote against someone is a vote somebody cast.
  const votesAgainst = D.career.reduce((a, r) => a + r[7] + r[8], 0);
  ok(votesAgainst <= D.tribal.totals.ballots && votesAgainst > D.tribal.totals.ballots * 0.97, `votes against (${votesAgainst}) vs votes cast (${D.tribal.totals.ballots})`);
});

test('idol totals add up', () => {
  const I = D.idols, T = I.totals;
  eq(T.saved + T.hit + T.miss, T.played, 'every play saved, cancelled votes, or missed');
  for (const k of ['found', 'played', 'saved', 'hit', 'miss', 'votes']) eq(I.seasons.reduce((a, s) => a + s[k], 0), T[k], k + ' by season');
  eq(I.players.reduce((a, p) => a + p.found, 0), T.found, 'found by player');
  eq(I.players.reduce((a, p) => a + p.played, 0), T.played - 1, 'played by player (one season-47 idol was played jointly by three people)');
  for (const p of I.topPlays) ok(C.players[p.by] && C.players[p.for], 'a listed play names real players');
  eq(I.seasons.filter(s => s.n < 11).reduce((a, s) => a + s.found + s.played, 0), 0, 'no idols before season 11');
  eq(I.typeEra.Idol.reduce((a, b) => a + b, 0) >= T.found, true, 'idol type count covers the idols found');
  eq(I.sitd.length, I.sitdTotals.played, 'shot in the dark list');
  eq(I.sitd.filter(s => s.safe).length, I.sitdTotals.safe, 'shot in the dark safe');
  ok(I.sitd.every(s => +s.vs.slice(2) >= 41), 'shot in the dark starts in season 41');
  eq(I.outWith.filter(o => o.idol).length, T.outWithIdol, 'voted out with an idol');
});

test('jury totals add up', () => {
  const J = D.jury, T = J.totals;
  for (const f of J.finals) {
    const votes = f.finalists.reduce((a, x) => a + x.votes, 0);
    eq(votes, f.jurors, f.vs + ' jury votes add up (season 36 counts the finalist who broke the tie)');
    eq(f.finalists[0].id, C.seasons.find(s => s.vs === f.vs).winnerId, f.vs + ' winner listed first');
    eq(f.margin, f.finalists[0].votes - f.finalists[1].votes, f.vs + ' margin');
    ok(f.finalists.length === 2 || f.finalists.length === 3, f.vs + ' has 2 or 3 finalists');
  }
  eq(J.finals.filter(f => f.finalists.length === 2).length, T.two, 'final twos');
  eq(J.finals.filter(f => f.finalists.length === 3).length, T.three, 'final threes');
  eq(J.finals.filter(f => f.tiebreak).map(f => f.vs), ['US36'], 'one tied jury (Ghost Island)');
  eq(J.finals.reduce((a, f) => a + f.finalists.filter(x => x.votes === 0).length, 0), T.zeroFinalists, 'finalists with zero votes');
  eq(J.finals.reduce((a, f) => a + f.finalists.length, 0), T.finalists, 'finalists');
  eq(T.fewestYes + T.fewestTied + T.fewestNo, T.seasons, 'fewest-votes question covers every season');
  eq(D.seasons.filter(r => r[10] === 2).length, 50, 'fifty winners in the season rows');
  eq(D.seasons.filter(r => r[10] >= 1).length, T.finalists, 'finalists in the season rows');
});

test('voting pairs are well formed', () => {
  eq(Object.keys(X.seasons).length, 50, 'pairs for every season');
  for (const [vs, rows] of Object.entries(X.seasons)) for (const [a, b, same, shared] of rows) {
    ok(a !== b && same <= shared && shared >= X.min, `${vs} ${a} ${b}`);
  }
  for (const p of X.career) ok(p.seasons.length >= 2 && p.shared >= X.careerMin && p.same <= p.shared, `career pair ${p.a} ${p.b}`);
  // Russell Hantz and Natalie White both voted for the boot at all 14 Samoa tribals (see above), so they never split.
  const rn = X.perfect.find(p => p.vs === 'US19' && [p.a, p.b].includes(id('Russell Hantz')) && [p.a, p.b].includes(id('Natalie White')));
  eq(rn?.shared, 14, 'Russell + Natalie, 14 of 14');
});
