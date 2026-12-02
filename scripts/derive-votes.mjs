// data/votes.json + data/votes-pairs.json: everything the Votes tab shows.
// Definitions (and what was checked against outside sources) are in docs/votes-notes.md.
//
// One "tribal" = one (season, boot order) in survivoR's vote_history. Each row there is one castaway at that
// tribal in one round of voting (vote_order 1 = first vote, 2+ = revotes / tiebreakers).
import { raw, write, round, groupBy } from './lib.mjs';

const DEBUG = process.argv.includes('--debug');

// ---------- raw tables ----------
const castaways = raw('castaways');
const details = new Map(raw('castaway_details', { allVersions: true }).map(d => [d.castaway_id, d]));
const summary = raw('season_summary');
const seasonN = Object.fromEntries(summary.map(s => [s.version_season, s.season]));
const completeSeasons = new Set(castaways.filter(c => c.winner).map(c => c.version_season));

// Rows the dataset is missing, each checked against an outside source (see docs/votes-notes.md).
const PATCH_ROWS = [
  // Heroes vs. Villains ep 6: James was voted out 5-1; survivoR lists four of the five votes (Amanda's is missing).
  // https://en.wikipedia.org/wiki/Survivor:_Heroes_vs._Villains (voting history table)
  { vs: 'US20', order: 7, voter: 'Amanda', vote: 'James' },
];

const vh = [...raw('vote_history')];
for (const p of PATCH_ROWS) {
  const same = vh.filter(r => r.version_season === p.vs && r.order === p.order);
  if (!same.length) throw new Error('patch target tribal not found: ' + p.vs + ' ' + p.order);
  // Ids come from the season's own cast list by name, never typed by hand.
  const byName = name => { const m = castaways.filter(c => c.version_season === p.vs && c.castaway === name); if (m.length !== 1) throw new Error('patch name not unique in ' + p.vs + ': ' + name); return m[0].castaway_id; };
  const voterId = byName(p.voter), voteId = byName(p.vote);
  if (same.some(r => r.castaway_id === voterId)) { console.warn('patch no longer needed (row exists):', p.voter, p.vs, p.order); continue; }
  const r0 = same.find(r => r.vote_order === 1);
  if (r0.voted_out_id !== voteId) throw new Error('patch expects the vote to be for the person voted out: ' + JSON.stringify(p));
  vh.push({ ...r0, castaway: p.voter, castaway_id: voterId, vote: p.vote, vote_id: voteId, nullified: false, tie: false, immunity: undefined, vote_event: undefined, vote_event_outcome: undefined, split_vote: undefined, patched: true });
}

// ---------- the tribal model ----------
const NOT_THERE = new Set(['Removed from tribal']); // exiled / kidnapped / safety without power: left before the vote
const tally = ballots => { const m = new Map(); for (const b of ballots) m.set(b.target, (m.get(b.target) || 0) + 1); return m; };
const sorted = m => [...m.entries()].sort((a, b) => b[1] - a[1]);

const tribals = Object.values(groupBy(vh, r => r.version_season + '|' + r.order)).map(rows => {
  const r0 = rows[0];
  const t = {
    vs: r0.version_season, n: r0.season, order: r0.order, sog: r0.sog_id, ep: r0.episode, day: r0.day,
    tribes: [...new Set(rows.map(r => r.tribe))], out: r0.voted_out_id,
    merged: rows.some(r => r.tribe_status === 'Merged' || r.tribe_status === 'Mergatory'),
    status: r0.tribe_status,
  };
  const events = new Set(rows.map(r => r.vote_event).filter(Boolean));
  const firstVo = Math.min(...rows.map(r => r.vote_order));
  const firstEvents = new Set(rows.filter(r => r.vote_order === firstVo).map(r => r.vote_event).filter(Boolean));
  t.attendees = new Set(rows.filter(r => !NOT_THERE.has(r.vote_event_outcome)).map(r => r.castaway_id));

  // No written vote was held at these.
  const noVote = events.has('Fire challenge (f4)') ? 'f4fire'
    : firstEvents.has('Player quit') ? 'quit'
      : firstEvents.has('Unanimous decision') ? 'decision'   // Game Changers: Jeff Varner removed by a spoken unanimous decision
        : null;
  const ballot = r => ({ voter: r.castaway_id, target: r.vote_id,
    // An idol cannot have saved the person who was voted out (Island of the Idols F5: Janet's idol was itself nullified).
    nullified: !!r.nullified && r.vote_id !== r.voted_out_id,
    extra: /Extra vote|Steal a vote|banked vote/i.test(r.vote_event || '') });
  t.rounds = noVote ? [] : [...new Set(rows.map(r => r.vote_order))].sort((a, b) => a - b)
    .map(vo => rows.filter(r => r.vote_order === vo && r.vote_id).map(ballot)).filter(b => b.length);
  t.first = t.rounds[0] || [];
  t.cast = tally(t.first);                               // every first-round vote, idol-cancelled ones included
  t.counted = tally(t.first.filter(b => !b.nullified));  // first-round votes that counted
  const last = (t.rounds.at(-1) || []).filter(b => !b.nullified);
  t.deciding = tally(last);

  const c = sorted(t.counted);
  t.zero = t.first.length > 0 && c.length === 0;         // every vote was cancelled
  t.tie = c.length > 1 && c[0][1] === c[1][1];
  t.kind = noVote || (!t.first.length ? (events.has('Fire challenge') ? 'fire' : 'unknown')
    : events.has('Final 3 tribal') ? 'final3' : 'vote');
  // How a tied (or fully cancelled) first vote was settled.
  t.res = null;
  if (t.kind === 'vote' && (t.tie || t.zero)) {
    t.res = events.has('Rock draw') ? 'rocks' : events.has('Fire challenge') ? 'fire' : events.has('Countback') ? 'countback'
      : events.has('Nature quiz') ? 'quiz' : t.rounds.length > 1 ? 'revote' : 'default';
  }
  // Decided by written votes: the boot is the sole top vote-getter of the last round.
  const d = sorted(t.deciding);
  t.byVotes = t.kind === 'vote' && d.length > 0 && d[0][0] === t.out && !(d[1] && d[1][1] === d[0][1]);
  if (t.kind === 'vote' && !t.byVotes && !['rocks', 'fire', 'countback', 'quiz', 'default'].includes(t.res)) throw new Error(`unexplained boot at ${t.vs} #${t.order}`);
  if (t.kind === 'unknown') throw new Error(`tribal with no votes and no known event: ${t.vs} #${t.order}`);
  t.voteStr = sorted(t.counted).map(x => x[1]).join('-') || '0';
  t.lastStr = sorted(t.deciding).map(x => x[1]).join('-');
  // Unanimous: one round, nobody's vote cancelled, and everyone except the person voted out voted for them.
  const others = t.first.filter(b => b.voter !== t.out);
  t.unanimous = t.kind === 'vote' && t.rounds.length === 1 && !t.tie && !t.zero && others.length >= 2
    && t.first.every(b => !b.nullified) && others.every(b => b.target === t.out);
  t.margin = t.kind === 'vote' && !t.zero ? (c[0][1] - (c[1]?.[1] || 0)) : null;
  // survivoR's own tie flag must agree with the tally (first round).
  const flag = rows.some(r => r.vote_order === firstVo && r.tie);
  if (t.kind === 'vote' && flag !== t.tie && !t.zero) throw new Error(`tie flag disagrees with the tally at ${t.vs} #${t.order}`);
  return t;
}).sort((a, b) => a.n - b.n || a.order - b.order);

// Players left in the game when the tribal started (boot_mapping, same stage of game).
const bmCount = {};
for (const b of raw('boot_mapping')) if (b.game_status === 'In the game') bmCount[b.version_season + '|' + b.sog_id] = (bmCount[b.version_season + '|' + b.sog_id] || 0) + 1;
for (const t of tribals) t.left = bmCount[t.vs + '|' + t.sog] ?? null;

const voteTribals = tribals.filter(t => t.kind === 'vote');

// ---------- per player-season numbers ----------
const ps = new Map(); // "vs|id" -> stats
const stat = (vs, id) => {
  const k = vs + '|' + id;
  if (!ps.has(k)) ps.set(k, { vs, n: seasonN[vs], id, att: 0, surv: 0, out: 0, voted: 0, correct: 0, votes: 0, nulled: 0, best: 0 });
  return ps.get(k);
};
for (const t of tribals) {
  for (const id of t.attendees) { const s = stat(t.vs, id); s.att++; if (id === t.out) s.out++; else s.surv++; }
  const voters = groupBy(t.first, b => b.voter);
  for (const [id, bs] of Object.entries(voters)) { const s = stat(t.vs, id); s.voted++; if (bs.some(b => b.target === t.out)) s.correct++; }
  for (const [id, v] of t.cast) { const s = stat(t.vs, id); const cnt = t.counted.get(id) || 0; s.votes += cnt; s.nulled += v - cnt; s.best = Math.max(s.best, v); }
}
const cast = new Map(castaways.map(c => [c.version_season + '|' + c.castaway_id, c]));
for (const c of castaways) stat(c.version_season, c.castaway_id); // everyone has a row, even with no tribal
const seasonRows = [...ps.values()].map(s => {
  const c = cast.get(s.vs + '|' + s.id);
  if (!c) throw new Error('vote_history player missing from castaways: ' + s.vs + ' ' + s.id);
  return { ...s, place: c.place ?? null, finalist: !!c.finalist, winner: !!c.winner };
}).sort((a, b) => a.n - b.n || a.id.localeCompare(b.id));

const careerMap = new Map();
for (const s of seasonRows) {
  const c = careerMap.get(s.id) || { id: s.id, seasons: 0, att: 0, surv: 0, out: 0, voted: 0, correct: 0, votes: 0, nulled: 0 };
  c.seasons++; for (const k of ['att', 'surv', 'out', 'voted', 'correct', 'votes', 'nulled']) c[k] += s[k];
  careerMap.set(s.id, c);
}
const career = [...careerMap.values()];

// ---------- 1. tribal records ----------
// Most votes for one person at one tribal (first vote; cancelled votes shown separately).
const oneTribal = [];
for (const t of tribals) for (const [id, v] of t.cast) if (v >= 7) oneTribal.push({ id, vs: t.vs, day: t.day, votes: v, counted: t.counted.get(id) || 0, of: t.first.length, out: id === t.out });
oneTribal.sort((a, b) => b.votes - a.votes || b.counted - a.counted || seasonN[a.vs] - seasonN[b.vs]);

const RES_LABEL = { revote: 'Revote', rocks: 'Rock draw', fire: 'Fire-making', countback: 'Past votes', quiz: 'Quiz', default: 'Last one not immune' };
const ties = voteTribals.filter(t => t.tie || t.zero).map(t => ({
  vs: t.vs, day: t.day, left: t.left, vote: t.zero ? 'all cancelled' : t.voteStr, res: t.res, revote: t.res === 'revote' ? t.lastStr : null, out: t.out,
}));
const f4fire = tribals.filter(t => t.kind === 'f4fire').map(t => {
  const rows = vh.filter(r => r.version_season === t.vs && r.order === t.order);
  const won = rows.find(r => r.vote_event_outcome === 'Won'), lost = rows.find(r => r.vote_event_outcome === 'Lost');
  if (!won || !lost || lost.castaway_id !== t.out) throw new Error('final-four fire rows not as expected: ' + t.vs);
  const wc = cast.get(t.vs + '|' + won.castaway_id);
  return { vs: t.vs, won: won.castaway_id, lost: lost.castaway_id, place: wc.place };
});
const fireTiebreaks = tribals.filter(t => t.res === 'fire' || t.kind === 'fire').map(t => {
  const rows = vh.filter(r => r.version_season === t.vs && r.order === t.order && r.vote_event === 'Fire challenge');
  const won = rows.find(r => r.vote_event_outcome === 'Won').castaway_id;
  return { vs: t.vs, left: t.left, won, lost: t.out, vote: t.kind === 'fire' ? null : t.voteStr, place: cast.get(t.vs + '|' + won).place };
});

const marginBuckets = { tie: 0, 1: 0, 2: 0, 3: 0, '4+': 0 };
for (const t of voteTribals) { if (t.zero) continue; const m = t.margin; marginBuckets[m === 0 ? 'tie' : m >= 4 ? '4+' : m]++; }

const tribal = {
  totals: {
    tribals: tribals.length, withVote: voteTribals.length, ballots: tribals.reduce((a, t) => a + t.first.length, 0),
    unanimous: voteTribals.filter(t => t.unanimous).length, ties: voteTribals.filter(t => t.tie).length,
    allCancelled: voteTribals.filter(t => t.zero).length, rocks: voteTribals.filter(t => t.res === 'rocks').length,
    oneVote: voteTribals.filter(t => t.margin === 1).length, f4fire: f4fire.length,
  },
  margins: marginBuckets,
  oneTribal: oneTribal.slice(0, 30),
  ties, f4fire, fireTiebreaks,
  resLabel: RES_LABEL,
};

// ---------- 2. idols and advantages ----------
const am = raw('advantage_movement'), ad = raw('advantage_details');
const det = new Map(ad.map(d => [d.version_season + '|' + d.advantage_id, d]));
const chains = Object.values(groupBy(am, r => r.version_season + '|' + r.advantage_id))
  .map(rs => rs.sort((a, b) => a.sequence_id - b.sequence_id))
  .map(rs => ({ vs: rs[0].version_season, n: rs[0].season, id: rs[0].advantage_id, d: det.get(rs[0].version_season + '|' + rs[0].advantage_id), ev: rs }));
for (const c of chains) if (!c.d) throw new Error('advantage without details: ' + c.vs + ' ' + c.id);
const IDOL = new Set(['Hidden Immunity Idol', 'Super Idol', 'Preventative Hidden Immunity Idol']);
const HALF = 'Hidden Immunity Idol Half';
// An idol that was assembled from pieces already counted (split idols, amulets) is not a new find.
const ASSEMBLED = /^(Activated from halves|Created when)/;
const isFound = e => e.event === 'Found' || e.event === 'Found (beware)';
const becameIdol = c => c.ev.some(e => e.event === 'Became hidden immunity idol');
const isIdolChain = c => IDOL.has(c.d.advantage_type);

// Idols found: one per idol, credited to whoever found it first. A split idol's halves count as one idol.
const finds = [];
const halfSeen = new Set();
for (const c of chains) {
  const f = c.ev.find(isFound);
  if (!f) continue;
  if (c.ev.some(e => e.event === 'Absorbed')) continue; // second piece of a two-part idol
  if (isIdolChain(c) && !ASSEMBLED.test(c.d.location_found || '')) finds.push({ vs: c.vs, n: c.n, id: f.castaway_id, day: f.day });
  else if (c.d.advantage_type === HALF) {
    const k = c.vs + '|' + f.castaway_id + '|' + f.day;
    if (!halfSeen.has(k)) { halfSeen.add(k); finds.push({ vs: c.vs, n: c.n, id: f.castaway_id, day: f.day }); }
  }
}
// Idol plays: every "Played" of an idol (including assembled ones and an amulet that had become an idol).
const plays = [];
for (const c of chains) for (const e of c.ev) {
  if (e.event !== 'Played' || !(isIdolChain(c) || becameIdol(c))) continue;
  if (e.votes_nullified == null || !/^US\d{4}$/.test(e.castaway_id) && !e.castaway_id) throw new Error('idol play without a vote count: ' + c.vs + ' ' + c.id);
  plays.push({ vs: c.vs, n: c.n, by: e.castaway_id, for: e.played_for_id, day: e.day, votes: e.votes_nullified, saved: e.success === 'Yes' && e.votes_nullified > 0 });
}
// One idol in 47 was played jointly by three people (three amulets); credit nobody individually.
const single = id => /^US\d{4}$/.test(id || '');

// Cross-check each play against vote_history. advantage_movement's day can be a day or two off, so match the
// tribal by season + the protected player + (the same number of cancelled votes, else the nearest day).
const idolMismatch = [], savedMismatch = [];
for (const p of plays) {
  const near = tribals.filter(t => t.vs === p.vs && Math.abs(t.day - p.day) <= 2 && t.attendees.has(p.for)).sort((a, b) => Math.abs(a.day - p.day) - Math.abs(b.day - p.day));
  const nulled = t => t.first.filter(b => b.nullified && b.target === p.for).length;
  // An idol that was itself cancelled (idol nullifier) saved nobody: the person it was played for went home.
  const sameDay = near.find(t => t.day === p.day);
  if (sameDay && sameDay.out === p.for) { p.votes = 0; p.saved = false; p.blocked = true; continue; }
  const t = near.find(x => nulled(x) === p.votes && (p.votes > 0 || x.day === p.day)) || near[0];
  if (!t || nulled(t) !== p.votes) { idolMismatch.push(`${p.vs} day ${p.day} for ${p.for}: advantage_movement ${p.votes}, vote_history ${t ? nulled(t) : 'no tribal'}`); continue; }
  // "saved" should mean: without the idol they had the most votes (or tied for it).
  const top = Math.max(...t.cast.values());
  const wouldGo = p.votes > 0 && t.cast.get(p.for) === top;
  if (wouldGo !== p.saved) savedMismatch.push(`${p.vs} day ${p.day} for ${p.for}: success=${p.saved ? 'Yes' : 'not Yes'}, votes ${p.votes}, top of the first vote ${top}`);
}

const advGroup = type => IDOL.has(type) || type === HALF ? 'Idol'
  : /Extra Vote|Bank your Vote/.test(type) ? 'Extra vote'
    : /Steal a Vote/.test(type) ? 'Steal a vote'
      : /Block a Vote|Vote Blocker|Control the Vote/.test(type) ? 'Block a vote'
        : /Nullifier/.test(type) ? 'Idol nullifier'
          : /Amulet/.test(type) ? 'Amulet'
            : /Knowledge is Power/.test(type) ? 'Knowledge is Power'
              : /Safety without Power/.test(type) ? 'Safety without Power'
                : 'Other';
const ERAS = [[1, 10], [11, 20], [21, 30], [31, 40], [41, 50]];
const eraOf = n => ERAS.findIndex(([a, b]) => n >= a && n <= b);
const typeEra = {}; // group -> [count per era]
{
  const halfSeen2 = new Set();
  for (const c of chains) {
    const f = c.ev.find(isFound); if (!f) continue;
    if (ASSEMBLED.test(c.d.location_found || '')) continue;
    if (c.d.advantage_type === HALF) { const k = c.vs + '|' + f.castaway_id + '|' + f.day; if (halfSeen2.has(k)) continue; halfSeen2.add(k); }
    const g = advGroup(c.d.advantage_type);
    (typeEra[g] ||= ERAS.map(() => 0))[eraOf(c.n)]++;
  }
}

const outWith = [];
for (const c of chains) for (const e of c.ev) if (e.event === 'Voted out with advantage') outWith.push({ vs: c.vs, id: e.castaway_id, type: c.d.advantage_type === HALF ? 'Half an idol' : becameIdol(c) ? 'Hidden Immunity Idol' : c.d.advantage_type, idol: isIdolChain(c) || becameIdol(c), day: e.day });
outWith.sort((a, b) => seasonN[a.vs] - seasonN[b.vs] || a.day - b.day);

// Shot in the Dark (seasons 41+): one play per tribal per player, from vote_history.
const sitd = [];
for (const [, rs] of Object.entries(groupBy(vh.filter(r => r.vote_event === 'Shot in the dark'), r => r.version_season + '|' + r.order + '|' + r.castaway_id))) {
  const r = rs[0], t = tribals.find(x => x.vs === r.version_season && x.order === r.order);
  const safe = rs.some(x => x.vote_event_outcome === 'Safe');
  if (!rs.every(x => ['Safe', 'Not safe'].includes(x.vote_event_outcome))) throw new Error('new Shot in the dark outcome');
  sitd.push({ vs: r.version_season, id: r.castaway_id, day: r.day, safe, votes: t.cast.get(r.castaway_id) || 0, out: t.out === r.castaway_id });
}
sitd.sort((a, b) => seasonN[a.vs] - seasonN[b.vs] || a.day - b.day);

// Votes not cast: someone sat at tribal without a vote. One per player per tribal.
const LOST_REASON = ev => /journey|Summit|Journey challenge/i.test(ev) ? 'Journey or summit'
  : /Shot in the dark/i.test(ev) ? 'Shot in the Dark'
    : /Beware|extend idol/i.test(ev) ? 'Beware idol'
      : /Steal a vote|Vote blocker|Block a vote|Vote blocked/i.test(ev) ? 'Stolen or blocked'
        : 'Other twist';
const lost = {}; const lostBySeason = {};
for (const [, rs] of Object.entries(groupBy(vh.filter(r => !r.vote_id && (/Lost vote/.test(r.vote_event_outcome || '') || r.vote_event === 'Shot in the dark' || r.vote_event === 'Vote blocked' || r.vote_event === 'Played bank your vote')), r => r.version_season + '|' + r.order + '|' + r.castaway_id))) {
  const r = rs[0], why = LOST_REASON(r.vote_event);
  lost[why] = (lost[why] || 0) + 1; lostBySeason[r.season] = (lostBySeason[r.season] || 0) + 1;
}
const journeys = raw('journeys');

const idolSeasons = summary.map(s => s.season).sort((a, b) => a - b).map(n => {
  const f = finds.filter(x => x.n === n), p = plays.filter(x => x.n === n);
  return { n, found: f.length, played: p.length, saved: p.filter(x => x.saved).length, hit: p.filter(x => x.votes > 0 && !x.saved).length, miss: p.filter(x => x.votes === 0).length,
    votes: p.reduce((a, x) => a + x.votes, 0), outWith: outWith.filter(o => seasonN[o.vs] === n && o.idol).length, lostVotes: lostBySeason[n] || 0 };
});
const idolPlayers = new Map();
const ip = id => { if (!idolPlayers.has(id)) idolPlayers.set(id, { id, found: 0, played: 0, votes: 0, saved: 0, bestFound: 0, bestPlayed: 0, _f: {}, _p: {} }); return idolPlayers.get(id); };
for (const f of finds) if (single(f.id)) { const x = ip(f.id); x.found++; x._f[f.vs] = (x._f[f.vs] || 0) + 1; }
for (const p of plays) if (single(p.by)) { const x = ip(p.by); x.played++; x.votes += p.votes; if (p.saved) x.saved++; x._p[p.vs] = (x._p[p.vs] || 0) + 1; }
const idolBoard = [...idolPlayers.values()].map(({ _f, _p, ...x }) => ({ ...x, bestFound: Math.max(0, ...Object.values(_f)), bestPlayed: Math.max(0, ...Object.values(_p)),
  bestVs: Object.entries(_f).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null }));

const idols = {
  totals: { found: finds.length, played: plays.length, saved: plays.filter(p => p.saved).length, hit: plays.filter(p => p.votes > 0 && !p.saved).length, miss: plays.filter(p => p.votes === 0).length,
    votes: plays.reduce((a, p) => a + p.votes, 0), outWithIdol: outWith.filter(o => o.idol).length, outWithAny: outWith.length, firstSeason: Math.min(...finds.map(f => f.n)) },
  seasons: idolSeasons,
  players: idolBoard,
  topPlays: plays.filter(p => p.votes >= 4).sort((a, b) => b.votes - a.votes || a.n - b.n).map(({ n, ...p }) => p),
  outWith,
  eras: ERAS.map(([a, b]) => `${a}–${b}`), typeEra,
  sitd, sitdTotals: { played: sitd.length, safe: sitd.filter(s => s.safe).length, savedThem: sitd.filter(s => s.safe && s.votes > 0).length },
  lost, lostTotal: Object.values(lost).reduce((a, b) => a + b, 0),
  journeys: { trips: journeys.length, lostVote: journeys.filter(j => j.lost_vote).length, seasons: [...new Set(journeys.map(j => j.season))].sort((a, b) => a - b) },
};

// ---------- 3. vote shape ----------
const decided = voteTribals.filter(t => t.byVotes); // the boot was settled by written votes
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const lastBallots = t => t.rounds.at(-1).filter(b => !b.nullified).length;
const byLeft = Object.entries(groupBy(decided.filter(t => t.left != null), t => t.left)).map(([left, ts]) => ({
  left: +left, tribals: ts.length, toGo: round(mean(ts.map(t => t.deciding.get(t.out))), 2), ballots: round(mean(ts.map(lastBallots)), 2),
})).sort((a, b) => b.left - a.left);
const STAGES = [['Before the merge', t => !t.merged], ['Merge to final 7', t => t.merged && t.left >= 7], ['Final 6 to 4', t => t.merged && t.left <= 6]];
const stages = STAGES.map(([label, f]) => {
  const ts = decided.filter(f), all = voteTribals.filter(f);
  return { label, tribals: ts.length, toGo: round(mean(ts.map(t => t.deciding.get(t.out))), 2), ballots: round(mean(ts.map(lastBallots)), 2),
    share: round(mean(ts.map(t => t.deciding.get(t.out) / lastBallots(t))), 3), unanimous: all.filter(t => t.unanimous).length, votes: all.length };
});
const shapeSeasons = summary.map(s => s.season).sort((a, b) => a - b).map(n => {
  const ts = voteTribals.filter(t => t.n === n);
  const targets = ts.map(t => t.cast.size);
  return { n, votes: ts.length, unanimous: ts.filter(t => t.unanimous).length, two: targets.filter(x => x === 2).length, three: targets.filter(x => x >= 3).length,
    ties: ts.filter(t => t.tie || t.zero).length, cancelled: ts.filter(t => t.first.some(b => b.nullified)).length };
});
// The person voted out: where did their own vote go?
const bootVote = { alone: 0, company: 0, noVote: 0, hitVoter: 0, voted: 0, total: 0, byEra: ERAS.map(() => ({ alone: 0, voted: 0 })) };
for (const t of voteTribals) {
  if (!t.attendees.has(t.out)) continue;
  bootVote.total++;
  const mine = t.first.filter(b => b.voter === t.out);
  if (!mine.length) { bootVote.noVote++; continue; }
  bootVote.voted++;
  const target = mine[0].target;
  const withMe = t.first.some(b => b.voter !== t.out && b.target === target);
  bootVote[withMe ? 'company' : 'alone']++;
  const e = bootVote.byEra[eraOf(t.n)]; e.voted++; if (!withMe) e.alone++;
  if (t.first.some(b => b.voter === target && b.target === t.out)) bootVote.hitVoter++;
}
bootVote.withIdol = outWith.filter(o => o.idol).length;

const age = (vs, id) => cast.get(vs + '|' + id)?.age ?? null;
const gender = id => details.get(id)?.gender ?? null;
const castStats = rows => ({ n: rows.length, women: rows.filter(c => gender(c.castaway_id) === 'Female').length, men: rows.filter(c => gender(c.castaway_id) === 'Male').length, age: round(mean(rows.map(c => c.age).filter(x => x != null)), 1) });
const bootGroup = pick => {
  const rows = [];
  for (const s of summary) {
    const t = pick(tribals.filter(x => x.vs === s.version_season));
    if (!t) continue;
    const c = cast.get(t.vs + '|' + t.out);
    const tribeMates = castaways.filter(x => x.version_season === t.vs && x.original_tribe === c.original_tribe);
    rows.push({ vs: t.vs, id: t.out, age: c.age, g: gender(t.out), vote: t.kind === 'vote' ? (t.rounds.length > 1 ? t.lastStr : t.voteStr) : null, day: t.day,
      oldest: c.age != null && c.age >= Math.max(...tribeMates.map(x => x.age ?? 0)), tribeSize: tribeMates.length });
  }
  rows.sort((a, b) => seasonN[a.vs] - seasonN[b.vs]);
  return { rows, n: rows.length, women: rows.filter(r => r.g === 'Female').length, men: rows.filter(r => r.g === 'Male').length, age: round(mean(rows.map(r => r.age)), 1),
    oldest: rows.filter(r => r.oldest).length, tribeSize: round(mean(rows.map(r => r.tribeSize)), 1) };
};
const shape = {
  byLeft, stages, seasons: shapeSeasons, bootVote,
  cast: castStats(castaways),
  firstBoots: bootGroup(ts => ts[0]),                    // first tribal of the season
  mergeBoots: bootGroup(ts => ts.find(t => t.merged)),   // first tribal after the tribes merged
  targets: { one: voteTribals.filter(t => t.cast.size === 1).length, two: voteTribals.filter(t => t.cast.size === 2).length, three: voteTribals.filter(t => t.cast.size >= 3).length },
};

// ---------- 4. voting together ----------
// A player's vote at a tribal = their own first-round vote (an extra or stolen vote is not counted twice).
const mainVote = new Map(); // tribal -> Map(voter -> target)
for (const t of tribals) { const m = new Map(); for (const b of t.first) if (!b.extra || !m.has(b.voter)) { if (!m.has(b.voter)) m.set(b.voter, b.target); } mainVote.set(t, m); }
const PAIR_MIN = 6, CAREER_MIN = 10;
const pairSeason = {}; const pairCareer = new Map();
for (const t of tribals) {
  const v = [...mainVote.get(t)].sort((a, b) => a[0].localeCompare(b[0]));
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) {
    const k = v[i][0] + '|' + v[j][0], same = v[i][1] === v[j][1] ? 1 : 0;
    const s = ((pairSeason[t.vs] ||= new Map()).get(k)) || { a: v[i][0], b: v[j][0], shared: 0, same: 0 };
    s.shared++; s.same += same; pairSeason[t.vs].set(k, s);
    const c = pairCareer.get(k) || { a: v[i][0], b: v[j][0], shared: 0, same: 0, seasons: new Set() };
    c.shared++; c.same += same; c.seasons.add(t.vs); pairCareer.set(k, c);
  }
}
const pairSort = (x, y) => y.same - x.same || y.same / y.shared - x.same / x.shared || x.a.localeCompare(y.a);
const pairs = {
  min: PAIR_MIN, careerMin: CAREER_MIN,
  seasons: Object.fromEntries(Object.entries(pairSeason).map(([vs, m]) => [vs, [...m.values()].filter(p => p.shared >= PAIR_MIN).sort(pairSort).slice(0, 40).map(p => [p.a, p.b, p.same, p.shared])])),
  // Returnees: pairs who sat at tribal together in two or more seasons.
  career: [...pairCareer.values()].filter(p => p.seasons.size >= 2 && p.shared >= CAREER_MIN).sort(pairSort).slice(0, 60)
    .map(p => ({ a: p.a, b: p.b, same: p.same, shared: p.shared, seasons: [...p.seasons].sort((x, y) => seasonN[x] - seasonN[y]) })),
  // Tightest pairs of any single season (never split, most tribals together).
  perfect: Object.entries(pairSeason).flatMap(([vs, m]) => [...m.values()].filter(p => p.same === p.shared && p.shared >= 9).map(p => ({ vs, a: p.a, b: p.b, shared: p.shared })))
    .sort((x, y) => y.shared - x.shared || seasonN[x.vs] - seasonN[y.vs]),
};

// ---------- 5. jury ----------
const jv = raw('jury_votes').filter(r => completeSeasons.has(r.version_season));
const psGet = (vs, id) => ps.get(vs + '|' + id);
const finals = Object.entries(groupBy(jv, r => r.version_season)).map(([vs, rows]) => {
  const fin = Object.entries(groupBy(rows, r => r.finalist_id)).map(([id, rs]) => ({ id, votes: rs.reduce((a, r) => a + (r.vote || 0), 0), against: psGet(vs, id).votes, cancelled: psGet(vs, id).nulled }))
    .sort((a, b) => b.votes - a.votes);
  const jurors = new Set(rows.map(r => r.castaway_id)).size;
  const w = castaways.find(c => c.version_season === vs && c.winner);
  if (fin[0].id !== w.castaway_id) throw new Error('jury vote leader is not the winner: ' + vs);
  if (fin.reduce((a, f) => a + f.votes, 0) !== jurors) throw new Error('jury votes do not add up: ' + vs);
  const minAgainst = Math.min(...fin.map(f => f.against));
  // Ghost Island: the jury tied 5-5 and the third finalist cast the deciding vote; survivoR lists her as a voter.
  const tiebreak = rows.some(r => r.vote === 1 && fin.some(f => f.id === r.castaway_id));
  return { vs, n: seasonN[vs], jurors, finalists: fin, margin: fin[0].votes - fin[1].votes, share: round(fin[0].votes / jurors, 3), tiebreak,
    fewest: fin[0].against === minAgainst ? (fin.filter(f => f.against === minAgainst).length > 1 ? 'tied' : 'yes') : 'no' };
}).sort((a, b) => a.n - b.n);

// Did a juror vote for a finalist who had voted them out? Uses the juror's last tribal, where they were voted out by written votes.
const jurorCheck = { votedOutBy: { yes: 0, n: 0 }, notBy: { yes: 0, n: 0 }, jurors: 0 };
for (const f of finals) {
  const rows = jv.filter(r => r.version_season === f.vs);
  for (const juror of new Set(rows.map(r => r.castaway_id))) {
    const t = decided.filter(x => x.vs === f.vs && x.out === juror).at(-1);
    if (!t) continue;
    const last = t.rounds.at(-1);
    let used = false;
    for (const fin of f.finalists) {
      const theirs = last.filter(b => b.voter === fin.id);
      if (!theirs.length) continue;              // that finalist didn't vote at this tribal
      const bucket = theirs.some(b => b.target === juror) ? jurorCheck.votedOutBy : jurorCheck.notBy;
      bucket.n++; used = true;
      if (rows.find(r => r.castaway_id === juror && r.finalist_id === fin.id).vote === 1) bucket.yes++;
    }
    if (used) jurorCheck.jurors++;
  }
}
const jury = {
  finals,
  totals: {
    seasons: finals.length, two: finals.filter(f => f.finalists.length === 2).length, three: finals.filter(f => f.finalists.length === 3).length,
    unanimous: finals.filter(f => f.finalists[0].votes === f.jurors).length, oneVote: finals.filter(f => f.margin === 1).length,
    zeroFinalists: finals.reduce((a, f) => a + f.finalists.filter(x => x.votes === 0).length, 0), finalists: finals.reduce((a, f) => a + f.finalists.length, 0),
    fewestYes: finals.filter(f => f.fewest === 'yes').length, fewestTied: finals.filter(f => f.fewest === 'tied').length, fewestNo: finals.filter(f => f.fewest === 'no').length,
  },
  jurorCheck,
};

// ---------- write ----------
const keep = s => s.att > 0 || s.votes > 0;
write('votes.json', {
  mins: { accuracyCareer: 20, accuracySeason: 8 },
  tribal,
  // [id, seasons, attended, survived, voted out, tribals voted at, voted for the boot, votes against (counted), votes cancelled by idol]
  career: career.filter(keep).map(c => [c.id, c.seasons, c.att, c.surv, c.out, c.voted, c.correct, c.votes, c.nulled]),
  // [id, vs, attended, survived, voted out, voted at, correct, votes against, cancelled, place, finalist(1)/winner(2)]
  seasons: seasonRows.map(s => [s.id, s.vs, s.att, s.surv, s.out, s.voted, s.correct, s.votes, s.nulled, s.place, s.winner ? 2 : s.finalist ? 1 : 0]),
  idols, shape, jury,
});
write('votes-pairs.json', pairs);

if (idolMismatch.length) console.log('idol plays whose vote count differs from vote_history:\n  ' + idolMismatch.join('\n  '));
if (DEBUG && savedMismatch.length) console.log('idol plays where success=Yes disagrees with "had the most votes":\n  ' + savedMismatch.join('\n  '));
if (DEBUG) {
  const name = id => (castaways.find(c => c.castaway_id === id) || {}).full_name || id;
  const top = (rows, f, k = 12) => [...rows].sort((a, b) => f(b) - f(a)).slice(0, k);
  console.log('\nkinds', JSON.stringify(Object.fromEntries(Object.entries(groupBy(tribals, t => t.kind)).map(([k, v]) => [k, v.length]))));
  console.log('res', JSON.stringify(Object.fromEntries(Object.entries(groupBy(voteTribals.filter(t => t.res), t => t.res)).map(([k, v]) => [k, v.length]))));
  console.log('totals', JSON.stringify(tribal.totals), JSON.stringify(tribal.margins));
  console.log('left null', tribals.filter(t => t.left == null).map(t => t.vs + '#' + t.order).join(','));
  console.log('\ncareer votes against:', top(career, c => c.votes).map(c => `${name(c.id)} ${c.votes}(+${c.nulled})`).join('; '));
  console.log('\nseason votes against:', top(seasonRows, c => c.votes).map(c => `${name(c.id)} ${c.vs} ${c.votes}(+${c.nulled})`).join('; '));
  console.log('\nseason intended:', top(seasonRows, c => c.votes + c.nulled).map(c => `${name(c.id)} ${c.vs} ${c.votes + c.nulled}`).join('; '));
  console.log('\ncareer correct:', top(career, c => c.correct).map(c => `${name(c.id)} ${c.correct}/${c.voted}`).join('; '));
  console.log('\nseason correct:', top(seasonRows, c => c.correct).map(c => `${name(c.id)} ${c.vs} ${c.correct}/${c.voted}`).join('; '));
  console.log('\ncareer wrong:', top(career, c => c.voted - c.correct).map(c => `${name(c.id)} ${c.voted - c.correct}/${c.voted}`).join('; '));
  console.log('\nseason wrong:', top(seasonRows, c => c.voted - c.correct).map(c => `${name(c.id)} ${c.vs} ${c.voted - c.correct}/${c.voted}`).join('; '));
  console.log('\ncareer attended:', top(career, c => c.att).map(c => `${name(c.id)} ${c.att} surv ${c.surv}`).join('; '));
  console.log('\nseason attended:', top(seasonRows, c => c.att).map(c => `${name(c.id)} ${c.vs} ${c.att} surv ${c.surv}`).join('; '));
  console.log('\none tribal:', oneTribal.slice(0, 12).map(o => `${name(o.id)} ${o.vs} ${o.votes} (${o.counted} counted) of ${o.of}`).join('; '));
  console.log('\nties:', ties.map(t => `${t.vs} d${t.day} ${t.vote} ${t.res}${t.revote ? ' ' + t.revote : ''} out ${name(t.out)}`).join('\n  '));
  console.log('\nf4fire:', f4fire.map(f => `${f.vs} ${name(f.won)} beat ${name(f.lost)} -> place ${f.place}`).join('; '));
  console.log('\nfire tiebreaks:', fireTiebreaks.map(f => `${f.vs} ${name(f.won)} beat ${name(f.lost)} ${f.vote}`).join('; '));
  console.log('\nidol totals', JSON.stringify(idols.totals));
  console.log('idol seasons', idolSeasons.map(s => `${s.n}:${s.found}/${s.played}/${s.saved}+${s.hit}+${s.miss}/out${s.outWith}`).join(' '));
  console.log('idol players found:', top(idolBoard, x => x.found, 10).map(x => `${name(x.id)} f${x.found} p${x.played} v${x.votes} bestF${x.bestFound}`).join('; '));
  console.log('idol players played:', top(idolBoard, x => x.played, 10).map(x => `${name(x.id)} f${x.found} p${x.played} v${x.votes}`).join('; '));
  console.log('idol players votes:', top(idolBoard, x => x.votes, 10).map(x => `${name(x.id)} v${x.votes}`).join('; '));
  console.log('top plays:', idols.topPlays.slice(0, 12).map(p => `${p.vs} ${name(p.by)}→${name(p.for)} ${p.votes}${p.saved ? ' saved' : ''}`).join('; '));
  console.log('typeEra', JSON.stringify(typeEra));
  console.log('sitd', JSON.stringify(idols.sitdTotals), sitd.map(s => `${s.vs} ${name(s.id)} ${s.safe ? 'SAFE' : 'no'} v${s.votes}${s.out ? ' out' : ''}`).join('; '));
  console.log('lost', JSON.stringify(lost), JSON.stringify(lostBySeason), JSON.stringify(idols.journeys));
  console.log('outWith', outWith.length, outWith.filter(o => o.idol).length);
  console.log('\nbyLeft', byLeft.map(b => `${b.left}:${b.tribals}t ${b.toGo}/${b.ballots}`).join(' '));
  console.log('stages', JSON.stringify(stages));
  console.log('shape seasons', shapeSeasons.map(s => `${s.n}:${s.unanimous}/${s.votes}`).join(' '));
  console.log('bootVote', JSON.stringify(bootVote), 'targets', JSON.stringify(shape.targets));
  console.log('cast', JSON.stringify(shape.cast), 'first', JSON.stringify({ ...shape.firstBoots, rows: undefined }), 'merge', JSON.stringify({ ...shape.mergeBoots, rows: undefined }));
  console.log('\njury totals', JSON.stringify(jury.totals), JSON.stringify(jurorCheck));
  console.log('finals', finals.map(f => `${f.n}:${f.finalists.map(x => x.votes).join('-')} VA ${f.finalists.map(x => x.against).join('/')} ${f.fewest}`).join(' | '));
  console.log('\ncareer pairs', pairs.career.slice(0, 10).map(p => `${name(p.a)}+${name(p.b)} ${p.same}/${p.shared}`).join('; '));
  console.log('perfect', pairs.perfect.slice(0, 10).map(p => `${p.vs} ${name(p.a)}+${name(p.b)} ${p.shared}`).join('; '));
}
