// data/patterns.json: cross-cutting patterns (what winners have in common, what goes with finishing high).
// Everything is computed here from data/raw (US seasons 1-50); the page only draws what this file writes.
// Definitions and outside checks: docs/patterns-notes.md.  Run: node scripts/derive-patterns.mjs
import { raw, write, round, groupBy } from './lib.mjs';

// ───────────────────────── statistics helpers (deterministic: every test has its own seeded generator)
function mulberry32(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const seedOf = s => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rngFor = label => mulberry32(seedOf(label));
const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sum = a => a.reduce((s, x) => s + x, 0);
const mean = a => (a.length ? sum(a) / a.length : null);
const quantile = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
const median = a => quantile(a, 0.5);
export const ITERS = 10000;
export const ALPHA = 0.05;

/** Two-group difference in means; labels shuffled inside each stratum (season). rows: [{a:bool, s, v}] */
function permStrat(label, rows, iters = ITERS) {
  rows = rows.filter(r => r.v != null && !Number.isNaN(r.v));
  const rnd = rngFor(label);
  const strata = Object.values(groupBy(rows, r => r.s)).map(rs => ({ vals: rs.map(r => r.v), k: rs.filter(r => r.a).length }));
  const nA = rows.filter(r => r.a).length, nB = rows.length - nA, total = sum(rows.map(r => r.v));
  const sumA0 = sum(rows.filter(r => r.a).map(r => r.v));
  const stat = sA => sA / nA - (total - sA) / nB;
  const d0 = stat(sumA0);
  let hits = 0;
  for (let it = 0; it < iters; it++) {
    let sA = 0;
    for (const st of strata) { if (!st.k) continue; shuffle(st.vals, rnd); for (let i = 0; i < st.k; i++) sA += st.vals[i]; }
    if (Math.abs(stat(sA)) >= Math.abs(d0) - 1e-12) hits++;
  }
  return { meanA: sumA0 / nA, meanB: (total - sumA0) / nB, diff: d0, nA, nB, p: (hits + 1) / (iters + 1) };
}

/** Several groups: is the spread of group means bigger than chance? rows: [{g, s, v}] (s optional). */
function permGroups(label, rows, iters = ITERS) {
  rows = rows.filter(r => r.v != null && r.g != null);
  const rnd = rngFor(label);
  const stat = rs => { const by = groupBy(rs, r => r.g); return sum(Object.values(by).map(g => g.length * mean(g.map(r => r.v)) ** 2)); };
  const d0 = stat(rows);
  const strata = Object.values(groupBy(rows, r => r.s ?? 'all'));
  let hits = 0;
  for (let it = 0; it < iters; it++) {
    const perm = [];
    for (const st of strata) { const gs = shuffle(st.map(r => r.g), rnd); st.forEach((r, i) => perm.push({ g: gs[i], v: r.v })); }
    if (stat(perm) >= d0 - 1e-12) hits++;
  }
  return { p: (hits + 1) / (iters + 1) };
}

/** Paired differences: is the mean different from zero? (random sign flips) */
function signFlip(label, diffs, iters = ITERS) {
  const rnd = rngFor(label), d0 = Math.abs(mean(diffs));
  let hits = 0;
  for (let it = 0; it < iters; it++) { let s = 0; for (const d of diffs) s += rnd() < 0.5 ? d : -d; if (Math.abs(s / diffs.length) >= d0 - 1e-12) hits++; }
  return { mean: mean(diffs), n: diffs.length, p: (hits + 1) / (iters + 1) };
}

/** 95% bootstrap interval for a mean. */
function bootCI(label, vals, iters = 2000) {
  const rnd = rngFor('boot:' + label), n = vals.length, ms = [];
  for (let it = 0; it < iters; it++) { let s = 0; for (let i = 0; i < n; i++) s += vals[Math.floor(rnd() * n)]; ms.push(s / n); }
  return [quantile(ms, 0.025), quantile(ms, 0.975)];
}

/** Exact binomial tail P(X >= k) and P(X <= k). */
function binomTails(k, n, p) {
  const logC = (n, k) => { let s = 0; for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i); return s; };
  const pmf = i => Math.exp(logC(n, i) + i * Math.log(p) + (n - i) * Math.log(1 - p));
  let ge = 0, le = 0;
  for (let i = 0; i <= n; i++) { if (i >= k) ge += pmf(i); if (i <= k) le += pmf(i); }
  return { ge, le, two: Math.min(1, 2 * Math.min(ge, le)) };
}

const pTxt = p => (p < 0.001 ? 'p < 0.001' : 'p = ' + p.toFixed(p < 0.0095 ? 3 : 2));
const sig = p => p < ALPHA;
const f = (x, d = 1) => (x == null ? '–' : x.toFixed(d));
const pc = (x, d = 0) => (x == null ? '–' : (x * 100).toFixed(d) + '%');
const P = (id, name) => `[[p:${id}|${name}]]`;
const S = (vs, label) => `[[s:${vs}|${label ?? 'S' + Number(vs.slice(2))}]]`;

// ───────────────────────── raw tables
const castaways = raw('castaways').filter(c => c.place != null);
const details = new Map(raw('castaway_details', { allVersions: true }).map(d => [d.castaway_id, d]));
const votes = raw('vote_history');
const chal = raw('challenge_results');
const conf = raw('confessionals');
const advMove = raw('advantage_movement');
const advType = new Map(raw('advantage_details').map(a => [a.version_season + '|' + a.advantage_id, a.advantage_type]));
const bootMap = raw('boot_mapping');

const ERAS = [{ id: 'e1', label: 'S1–20', lo: 1, hi: 20 }, { id: 'e2', label: 'S21–40', lo: 21, hi: 40 }, { id: 'e3', label: 'S41–50', lo: 41, hi: 50 }];
const eraOf = n => ERAS.find(e => n >= e.lo && n <= e.hi);
const seasonNums = [...new Set(castaways.map(c => c.season))].sort((a, b) => a - b);
const vsOf = n => 'US' + String(n).padStart(2, '0');

// ───────────────────────── one record per player per season
const castSize = {};
for (const c of castaways) castSize[c.version_season] = (castSize[c.version_season] || 0) + 1;
const byPlayer = groupBy(castaways, c => c.castaway_id);
for (const rows of Object.values(byPlayer)) rows.sort((a, b) => a.season - b.season);

const PS = castaways.map(c => {
  const d = details.get(c.castaway_id) || {};
  const cast = castSize[c.version_season];
  return {
    id: c.castaway_id, name: c.castaway, vs: c.version_season, n: c.season, era: eraOf(c.season).id,
    place: c.place, cast, pctl: (cast - c.place) / (cast - 1),
    g: c.winner ? 'W' : c.finalist ? 'F' : c.jury ? 'J' : 'P',
    age: c.age, gender: d.gender || null, collar: d.collar || null, mbti: d.personality_type || null,
    nth: byPlayer[c.castaway_id].indexOf(c) + 1, bootEp: c.episode,
    ii: 0, va: 0, vaNull: 0, tc: 0, tcVoted: 0, tcRight: 0, acc: null,
    idolsFound: 0, idolsPlayed: 0, idolPreMerge: 0,
    conf: 0, confObs: 0, confExp: 0, confEps: 0, ep1: null, confShare: null, confIdx: null, confRank: null,
    tribeW: 0, tribeN: 0, tribeRate: null, lostFirstImm: null,
    firstVoteDay: null, firstVoteEp: null, firstTcVote: null, firstTcSurvived: null, outEp1: c.episode === 1,
    madeMerge: false, preConf: 0, preVa: 0,
  };
});
const psKey = new Map(PS.map(p => [p.vs + '|' + p.id, p]));
const get = (vs, id) => psKey.get(vs + '|' + id);
const bySeason = groupBy(PS, p => p.vs);

// Merge: the first stage where boot_mapping shows a "Merged" tribe; the merge cast is who is on it.
const merge = {};
for (const [vs, rows] of Object.entries(groupBy(bootMap, r => r.version_season))) {
  const merged = rows.filter(r => r.tribe_status === 'Merged' && (r.game_status === 'In the game' || r.game_status === 'Returned'));
  const order = Math.min(...merged.map(r => r.order));
  const first = merged.filter(r => r.order === order);
  merge[vs] = { ep: Math.min(...first.map(r => r.episode)), ids: new Set(first.map(r => r.castaway_id)) };
  for (const id of merge[vs].ids) { const p = get(vs, id); if (p) p.madeMerge = true; }
}

// Challenges. Individual immunity is one person's win; tribal immunity is shared by a tribe (kept separate).
const PRE = new Set(['Original', 'Swapped', 'Swapped_2']);
const isTribalImm = r => r.outcome_type === 'Tribal' && /Immunity/.test(r.challenge_type);
for (const r of chal) {
  const p = get(r.version_season, r.castaway_id); if (!p) continue;
  p.ii += r.won_individual_immunity;
  if (isTribalImm(r) && PRE.has(r.tribe_status)) { p.tribeN++; p.tribeW += r.won_tribal_immunity; }
}
for (const [vs, rows] of Object.entries(groupBy(chal.filter(isTribalImm), r => r.version_season))) {
  const firstId = rows.reduce((b, r) => (r.episode < b.episode || (r.episode === b.episode && r.challenge_id < b.challenge_id) ? r : b)).challenge_id;
  for (const r of rows.filter(r => r.challenge_id === firstId)) { const p = get(vs, r.castaway_id); if (p) p.lostFirstImm = r.won_tribal_immunity === 0; }
}
for (const p of PS) p.tribeRate = p.tribeN ? p.tribeW / p.tribeN : null;

// Votes. One tribal council = one boot `order` in a season; revotes are extra rounds of the same tribal.
const tribals = groupBy(votes, r => r.version_season + '|' + r.order);
for (const rows of Object.values(tribals)) {
  const vs = rows[0].version_season, outId = rows[0].voted_out_id;
  const attended = groupBy(rows.filter(r => r.vote_event_outcome !== 'Removed from tribal'), r => r.castaway_id);
  for (const [id, mine] of Object.entries(attended)) {
    const p = get(vs, id); if (!p) continue;
    p.tc++;
    (p._tcs ||= []).push({ order: rows[0].order, day: rows[0].day, got: rows.some(r => r.vote_id === id), out: outId === id });
    const cast = mine.filter(r => r.vote_id);
    if (cast.length) {
      const last = Math.max(...cast.map(r => r.vote_order));
      p.tcVoted++;
      if (cast.some(r => r.vote_order === last && r.vote_id === outId)) p.tcRight++;
    }
  }
  for (const r of rows) {
    if (r.episode === 1 && r.voted_out_id) { const o = get(vs, r.voted_out_id); if (o) o.outEp1 = true; }
    if (!r.vote_id) continue;
    const t = get(vs, r.vote_id); if (!t) continue;
    t.va++; if (r.nullified) t.vaNull++;
    if (r.tribe_status !== 'Merged') t.preVa++;
    if (t.firstVoteDay == null || r.day < t.firstVoteDay) { t.firstVoteDay = r.day; t.firstVoteEp = r.episode; }
  }
}
for (const p of PS) {
  p.acc = p.tcVoted ? p.tcRight / p.tcVoted : null;
  const first = (p._tcs || []).sort((a, b) => a.order - b.order)[0];
  if (first) { p.firstTcVote = first.got; p.firstTcSurvived = !first.out; }
  delete p._tcs;
}

// Hidden immunity idols only (not extra votes, halves, amulets...). Idols exist from season 11.
const IDOL_FROM = 11;
for (const r of advMove) {
  if (advType.get(r.version_season + '|' + r.advantage_id) !== 'Hidden Immunity Idol') continue;
  const p = get(r.version_season, r.castaway_id); if (!p) continue;
  if (r.event === 'Found' || r.event === 'Found (beware)') { p.idolsFound++; if (r.episode < merge[p.vs].ep) p.idolPreMerge++; }
  if (r.event === 'Played') p.idolsPlayed++;
}

// Confessionals. Index = seen / expected - 1, where "expected" is survivoR's model of a normal edit.
for (const r of conf) {
  const p = get(r.version_season, r.castaway_id); if (!p) continue;
  p.conf += r.confessional_count; p.confEps++;
  if (r.exp_count != null) { p.confObs += r.confessional_count; p.confExp += r.exp_count; }
  if (r.episode === 1) p.ep1 = r.confessional_count;
  if (r.episode < merge[p.vs].ep) p.preConf += r.confessional_count;
}
const seasonConf = {};
for (const [vs, ps] of Object.entries(bySeason)) {
  seasonConf[vs] = sum(ps.map(p => p.conf));
  for (const p of ps) {
    p.confShare = p.conf / seasonConf[vs];
    p.confIdx = p.confExp > 0 ? p.confObs / p.confExp - 1 : null;
    p.confRank = 1 + ps.filter(q => q.conf > p.conf).length;
  }
}

// ───────────────────────── finding builders
const GROUPS = { W: 'Winners', F: 'Other finalists', J: 'Jury', P: 'Pre-jury' };
const winners = PS.filter(p => p.g === 'W').sort((a, b) => a.n - b.n);
const finalists = PS.filter(p => p.g === 'W' || p.g === 'F');
const fmtBy = { d0: x => f(x, 0), d1: x => f(x, 1), d2: x => f(x, 2), pct: x => pc(x), pct1: x => pc(x, 1) };

const groupBars = (key, rows = PS) => Object.keys(GROUPS).map(g => {
  const v = rows.filter(p => p.g === g && p[key] != null).map(p => p[key]);
  return { label: GROUPS[g], g, value: round(mean(v), 4), n: v.length };
});
const countsOf = items => 'n: ' + items.map(i => `${i.n} ${i.label.toLowerCase()}`).join(' · ');

/** Winners vs the other finalists of the same season (the fair comparison: same time in the game). */
function winnersVsFinalists({ id, kicker, key, fmt = 'd1', more, less, same, def, rows = PS, wide = false }) {
  const pool = rows.filter(p => (p.g === 'W' || p.g === 'F') && p[key] != null);
  const t = permStrat(id, pool.map(p => ({ a: p.g === 'W', s: p.vs, v: p[key] })));
  const verdict = !sig(t.p) ? 'same' : t.diff > 0 ? 'more' : 'less';
  const F = fmtBy[fmt];
  const items = groupBars(key, rows);
  return {
    id, kicker, verdict, wide,
    head: `${{ more, less, same }[verdict]}: ${F(t.meanA)} vs ${F(t.meanB)}.`,
    chart: { type: 'bars', fmt, items },
    counts: countsOf(items),
    help: `${def} Shuffling who won among each season's finalists: ${pTxt(t.p)}.`,
    stat: { winners: round(t.meanA, 4), finalists: round(t.meanB, 4), p: round(t.p, 4), nW: t.nA, nF: t.nB },
  };
}

/** Mean finish percentile for each level of a factor, with a bootstrap interval and a season-stratified test. */
function finishBy({ id, kicker, rows, levels, headFor, def, wide = false }) {
  const items = levels.map(l => {
    const v = rows.filter(l.test).map(p => p.pctl * 100);
    const ci = v.length ? bootCI(id + l.label, v) : [null, null];
    return { label: l.label, value: round(mean(v), 1), lo: round(ci[0], 1), hi: round(ci[1], 1), n: v.length, wins: rows.filter(l.test).filter(p => p.g === 'W').length };
  });
  const tagged = rows.map(p => ({ g: levels.findIndex(l => l.test(p)), s: p.vs, v: p.pctl * 100 })).filter(r => r.g >= 0);
  const p = levels.length === 2
    ? permStrat(id, tagged.map(r => ({ a: r.g === 0, s: r.s, v: r.v }))).p
    : permGroups(id, tagged).p;
  return {
    id, kicker, wide, verdict: sig(p) ? 'differs' : 'same',
    head: headFor(items, sig(p)),
    chart: { type: 'dots', fmt: 'd0', min: 20, max: 80, ref: 50, axis: ['first out', 'winner'], items },
    counts: 'n: ' + items.map(i => `${i.n} ${i.label}`).join(' · '),
    help: `${def} Shuffled within seasons: ${pTxt(p)}.`,
    stat: { p: round(p, 4), items: Object.fromEntries(items.map(i => [i.label, i.value])) },
  };
}
const hiLo = items => { const s = [...items].sort((a, b) => b.value - a.value); return [s[0], s[s.length - 1]]; };
const FINISH_DEF = 'Finish = share of the cast outlasted (0 first out, 100 winner).';

const sections = [];
const facts = {};

// ═════════════════════════ 1. THE WINNER'S PROFILE
{
  const out = [];
  const med = k => median(winners.filter(p => p[k] != null).map(p => p[k]));
  const idolEra = winners.filter(p => p.n >= IDOL_FROM);
  out.push({
    id: 'typical', kicker: 'The typical winner', wide: true,
    head: `Median of all ${winners.length} winning games.`,
    chart: { type: 'tiles', items: [
      { label: 'Age', value: f(med('age'), 0) },
      { label: 'Immunity wins', value: f(med('ii'), 0) },
      { label: 'Votes against', value: f(med('va'), 0) },
      { label: 'Tribals attended', value: f(med('tc'), 0) },
      { label: 'Voted with the boot', value: pc(med('acc')) },
      { label: 'Of all confessionals', value: pc(med('confShare')) },
      { label: 'Idols found', value: f(median(idolEra.map(p => p.idolsFound)), 0), note: `S${IDOL_FROM}+` },
    ] },
    help: 'Each number is the middle winner for that one stat, so no single winner has to match all of them.',
  });
  facts.typical = { age: med('age'), ii: med('ii'), va: med('va'), tc: med('tc'), acc: round(med('acc'), 3), confShare: round(med('confShare'), 4) };

  // Age
  {
    const bands = [[18, 24], [25, 29], [30, 34], [35, 39], [40, 44], [45, 49], [50, 99]];
    const lab = ([a, b]) => (b === 99 ? `${a}+` : `${a}–${b}`);
    const share = rows => bands.map(([a, b]) => round(rows.filter(p => p.age >= a && p.age <= b).length / rows.length, 4));
    const t = permStrat('age-w-vs-rest', PS.map(p => ({ a: p.g === 'W', s: p.vs, v: p.age })));
    const young = [...winners].sort((a, b) => a.age - b.age), old = [...winners].sort((a, b) => b.age - a.age);
    const youngest = young.filter(p => p.age === young[0].age), oldest = old[0];
    const verdict = !sig(t.p) ? 'same' : t.diff > 0 ? 'more' : 'less';
    out.push({
      id: 'age', kicker: 'Age', verdict,
      head: `${{ same: 'Winners are about the same age as everyone else', more: 'Winners are older than the rest of the cast', less: 'Winners are younger than the rest of the cast' }[verdict]}: ${f(t.meanA)} vs ${f(t.meanB)}.`,
      chart: { type: 'cols', fmt: 'pct', cats: bands.map(lab), series: [
        { name: 'Winners', g: 'W', values: share(winners), counts: bands.map(([a, b]) => winners.filter(p => p.age >= a && p.age <= b).length) },
        { name: 'All castaways', g: 'J', values: share(PS), counts: bands.map(([a, b]) => PS.filter(p => p.age >= a && p.age <= b).length) },
      ] },
      list: [
        `Youngest: ${youngest.map(p => `${P(p.id, p.name)} ${p.age} (${S(p.vs)})`).join(', ')}`,
        `Oldest: ${P(oldest.id, oldest.name)} ${oldest.age} (${S(oldest.vs)})`,
      ],
      counts: `n: ${winners.length} winners · ${PS.length} castaways`,
      help: `Mean age when the season was played. Shuffling the winner within each cast: ${pTxt(t.p)}.`,
      stat: { winners: round(t.meanA, 2), rest: round(t.meanB, 2), p: round(t.p, 4) },
    });
    facts.youngestWinners = youngest.map(p => ({ id: p.id, vs: p.vs, age: p.age }));
    facts.oldestWinner = { id: oldest.id, vs: oldest.vs, age: oldest.age };
  }

  // Gender
  {
    const mf = PS.filter(p => p.gender === 'Female' || p.gender === 'Male');
    const wF = winners.filter(p => p.gender === 'Female').length, wM = winners.filter(p => p.gender === 'Male').length;
    const castShare = mf.filter(p => p.gender === 'Female').length / mf.length;
    const b = binomTails(wF, wF + wM, castShare);
    const items = ERAS.map(e => {
      const w = winners.filter(p => p.era === e.id), k = w.filter(p => p.gender === 'Female').length;
      return { label: e.label, value: round(k / w.length * 100, 1), n: w.length, note: `${k} of ${w.length}` };
    });
    const verdict = !sig(b.two) ? 'same' : wF / (wF + wM) > castShare ? 'more' : 'less';
    out.push({
      id: 'gender', kicker: 'Gender', verdict,
      head: `Women won ${wF} of ${wF + wM} seasons (${pc(wF / (wF + wM))}) from ${pc(castShare)} of cast spots: ${{ same: 'about what chance gives', more: 'more than chance', less: 'fewer than chance' }[verdict]}.`,
      chart: { type: 'dots', fmt: 'pct0', min: 0, max: 100, ref: round(castShare * 100, 1), axis: ['all men', 'all women'], items, unit: 'women winners' },
      counts: `n: ${wF} women · ${wM} men winners`,
      help: `Line = women's share of cast spots. Exact binomial test against that share: ${pTxt(b.two)}.`,
      stat: { female: wF, male: wM, castShare: round(castShare, 4), p: round(b.two, 4) },
    });
    facts.winnersByGender = { female: wF, male: wM };
  }

  out.push(winnersVsFinalists({
    id: 'immunity', kicker: 'Individual immunity', key: 'ii',
    more: 'Winners won more individual immunities than other finalists', less: 'Winners won fewer individual immunities than other finalists', same: 'Winners and other finalists won about as many individual immunities',
    def: 'Solo immunity wins only; jury and pre-jury had less time.',
  }));
  out.push(winnersVsFinalists({
    id: 'votes', kicker: 'Votes against', key: 'va',
    more: 'Winners drew more votes than other finalists', less: 'Winners drew fewer votes than other finalists', same: 'Winners and other finalists drew about as many votes',
    def: 'Every vote cast against them all season, idol-cancelled and revotes included.',
  }));
  out.push(winnersVsFinalists({
    id: 'tribals', kicker: 'Tribals attended', key: 'tc',
    more: 'Winners sat through more tribal councils than other finalists', less: 'Winners sat through fewer tribal councils than other finalists', same: 'Winners and other finalists sat through about as many tribal councils',
    def: 'Tribal councils with a vote or fire challenge; final tribal not counted.',
  }));
  out.push(winnersVsFinalists({
    id: 'accuracy', kicker: 'Vote accuracy', key: 'acc', fmt: 'pct',
    more: 'Winners voted with the boot more often than other finalists', less: 'Winners voted with the boot less often than other finalists', same: 'Winners and other finalists voted with the boot about as often',
    def: 'Share of tribals where their last vote hit whoever left.',
  }));
  out.push(winnersVsFinalists({
    id: 'idols', kicker: 'Idols found', key: 'idolsFound', rows: PS.filter(p => p.n >= IDOL_FROM),
    more: 'Winners found more idols than other finalists', less: 'Winners found fewer idols than other finalists', same: 'Winners and other finalists found about as many idols',
    def: `Hidden immunity idols found, seasons ${IDOL_FROM}–50.`,
  }));
  out.push(winnersVsFinalists({
    id: 'idolsPlayed', kicker: 'Idols played', key: 'idolsPlayed', rows: PS.filter(p => p.n >= IDOL_FROM),
    more: 'Winners played more idols than other finalists', less: 'Winners played fewer idols than other finalists', same: 'Winners and other finalists played about as many idols',
    def: `Idols they played themselves, for anyone, seasons ${IDOL_FROM}–50.`,
  }));
  out.push(winnersVsFinalists({
    id: 'confShare', kicker: 'Confessional share', key: 'confShare', fmt: 'pct1',
    more: 'Winners got a bigger share of confessionals than other finalists', less: 'Winners got a smaller share of confessionals than other finalists', same: 'Winners and other finalists got about the same share of confessionals',
    def: "Their share of the season's confessionals.",
  }));
  out.push(winnersVsFinalists({
    id: 'confIdx', kicker: 'Edit vs expected', key: 'confIdx', fmt: 'spct',
    more: 'Winners were shown more than expected, beyond other finalists', less: 'Winners were shown less against expectation than other finalists', same: 'Winners and other finalists were shown about equally against expectation',
    def: 'Confessionals seen ÷ expected for their game events, minus 1.',
  }));
  out.push(winnersVsFinalists({
    id: 'tribe', kicker: 'Tribe record', key: 'tribeRate', fmt: 'pct',
    more: "Winners' tribes won immunity more often than other finalists' tribes", less: "Winners' tribes won immunity less often than other finalists' tribes", same: "Winners' and other finalists' tribes won immunity about as often",
    def: 'Share of pre-merge tribal immunity challenges their tribe at the time won.',
  }));

  // First vote received
  {
    const got = finalists.filter(p => p.firstVoteDay != null);
    const t = permStrat('firstvote', got.map(p => ({ a: p.g === 'W', s: p.vs, v: p.firstVoteDay / (p.n >= 41 ? 26 : 39) })));
    const never = g => finalists.filter(p => p.g === g && p.firstVoteDay == null).length;
    const tot = g => finalists.filter(p => p.g === g).length;
    const verdict = !sig(t.p) ? 'same' : t.diff > 0 ? 'more' : 'less';
    const items = ['W', 'F'].map(g => ({ label: GROUPS[g], g, value: round(mean(got.filter(p => p.g === g).map(p => p.firstVoteDay / (p.n >= 41 ? 26 : 39))), 4), n: got.filter(p => p.g === g).length }));
    out.push({
      id: 'firstVote', kicker: 'First vote against', verdict,
      head: `${{ same: 'Winners and other finalists got their first vote at about the same point', more: 'Winners got their first vote later than other finalists', less: 'Winners got their first vote earlier than other finalists' }[verdict]}: ${pc(t.meanA)} vs ${pc(t.meanB)} of the way in.`,
      chart: { type: 'bars', fmt: 'pct', items },
      list: [`Never got a vote: ${never('W')} of ${tot('W')} winners · ${never('F')} of ${tot('F')} other finalists`],
      counts: countsOf(items) + ' with a vote',
      help: `Day of first vote ÷ season length (39 days, 26 from season 41). Shuffled within seasons: ${pTxt(t.p)}.`,
      stat: { winners: round(t.meanA, 4), finalists: round(t.meanB, 4), p: round(t.p, 4), neverW: never('W'), neverF: never('F') },
    });
  }
  sections.push({ id: 'winners', label: 'Winners', findings: out });

  facts.winners = winners.map(p => ({ id: p.id, vs: p.vs, age: p.age, gender: p.gender, ii: p.ii, va: p.va, vaNull: p.vaNull, tc: p.tc, nth: p.nth }));
}

// ═════════════════════════ 2. HOW FAR YOU GET
{
  const out = [];
  const ageBands = [[18, 24], [25, 29], [30, 34], [35, 39], [40, 49], [50, 99]];
  out.push(finishBy({
    id: 'far-age', kicker: 'Age', rows: PS,
    levels: ageBands.map(([a, b]) => ({ label: b === 99 ? `${a}+` : `${a}–${b}`, test: p => p.age >= a && p.age <= b })),
    headFor: (it, s) => { const [hi, lo] = hiLo(it); return s ? `Finish differs by age: ${hi.label} highest (${f(hi.value, 0)}), ${lo.label} lowest (${f(lo.value, 0)}).` : `Finish is about the same at every age (${f(lo.value, 0)}–${f(hi.value, 0)}).`; },
    def: FINISH_DEF,
  }));
  out.push(finishBy({
    id: 'far-gender', kicker: 'Gender', rows: PS.filter(p => p.gender === 'Male' || p.gender === 'Female'),
    levels: [{ label: 'Men', test: p => p.gender === 'Male' }, { label: 'Women', test: p => p.gender === 'Female' }],
    headFor: (it, s) => (s ? `${it[0].value > it[1].value ? 'Men' : 'Women'} finished higher: ${f(it[0].value, 0)} (men) vs ${f(it[1].value, 0)} (women).` : `Men and women finished about the same: ${f(it[0].value, 0)} vs ${f(it[1].value, 0)}.`),
    def: FINISH_DEF + ' Two non-binary players left out (too few).',
  }));
  out.push(finishBy({
    id: 'far-collar', kicker: 'Job type', rows: PS.filter(p => ['White collar', 'Blue collar', 'No collar'].includes(p.collar)),
    levels: ['White collar', 'Blue collar', 'No collar'].map(c => ({ label: c, test: p => p.collar === c })),
    headFor: (it, s) => { const [hi, lo] = hiLo(it); return s ? `Finish differs by job type: ${hi.label.toLowerCase()} highest (${f(hi.value, 0)}), ${lo.label.toLowerCase()} lowest (${f(lo.value, 0)}).` : `White, blue and no collar finished about the same (${f(lo.value, 0)}–${f(hi.value, 0)}).`; },
    def: "survivoR's model sorts each occupation into a collar (experimental).",
  }));
  // Personality: fan-voted Myers-Briggs letters, one pair per row.
  {
    const rows = PS.filter(p => p.mbti);
    const pairs = [['E', 'I', 0, 'Extravert', 'Introvert'], ['S', 'N', 1, 'Sensing', 'Intuitive'], ['T', 'F', 2, 'Thinking', 'Feeling'], ['J', 'P', 3, 'Judging', 'Perceiving']];
    const items = [], ps = [];
    for (const [a, b, i, la, lb] of pairs) {
      const t = permStrat('mbti' + a, rows.map(p => ({ a: p.mbti[i] === a, s: p.vs, v: p.pctl * 100 })));
      ps.push({ pair: a + '/' + b, p: t.p, diff: t.diff, la, lb });
      for (const [L, lab] of [[a, la], [b, lb]]) {
        const v = rows.filter(p => p.mbti[i] === L).map(p => p.pctl * 100), ci = bootCI('mbti' + L, v);
        items.push({ label: lab, value: round(mean(v), 1), lo: round(ci[0], 1), hi: round(ci[1], 1), n: v.length, gap: L === b });
      }
    }
    const hit = ps.filter(x => sig(x.p));
    out.push({
      id: 'far-mbti', kicker: 'Personality type', verdict: hit.length ? 'differs' : 'same',
      head: hit.length
        ? `${hit.map(x => `${x.diff > 0 ? x.la : x.lb}s finished higher than ${x.diff > 0 ? x.lb : x.la}s`).join('; ')}; other letters about the same.`
        : 'No Myers-Briggs letter goes with finishing higher: all about the same.',
      chart: { type: 'dots', fmt: 'd0', min: 20, max: 80, ref: 50, axis: ['first out', 'winner'], items },
      counts: `n: ${rows.length} of ${PS.length} games have a type`,
      help: `Types are fan votes on personality-database.com, not tests. ${ps.map(x => `${x.pair} ${pTxt(x.p)}`).join(', ')}.`,
      stat: { pairs: ps.map(x => ({ pair: x.pair, p: round(x.p, 4), diff: round(x.diff, 2) })), coverage: rows.length },
    });
  }
  // Tribe that lost the first immunity challenge (first boots removed so the comparison is fair).
  {
    const rows = PS.filter(p => p.lostFirstImm != null && p.place !== p.cast);
    out.push(finishBy({
      id: 'far-firstimm', kicker: 'Lost first immunity', rows,
      levels: [{ label: 'Tribe lost it', test: p => p.lostFirstImm }, { label: 'Tribe won it', test: p => !p.lostFirstImm }],
      headFor: (it, s) => (s ? `Players whose tribe lost the first immunity finished ${it[0].value < it[1].value ? 'lower' : 'higher'}: ${f(it[0].value, 0)} vs ${f(it[1].value, 0)}.` : `Losing the first immunity made about no difference: ${f(it[0].value, 0)} vs ${f(it[1].value, 0)}.`),
      def: "Each season's first out is left out, since the losing tribe must lose someone.",
    }));
  }
  // A vote at your first tribal council, among those who survived it.
  {
    const rows = PS.filter(p => p.firstTcSurvived === true);
    out.push(finishBy({
      id: 'far-firsttc', kicker: 'Vote at first tribal', rows,
      levels: [{ label: 'Got a vote', test: p => p.firstTcVote }, { label: 'No votes', test: p => !p.firstTcVote }],
      headFor: (it, s) => (s ? `Survivors of a vote at their first tribal finished ${it[0].value < it[1].value ? 'lower' : 'higher'}: ${f(it[0].value, 0)} vs ${f(it[1].value, 0)}.` : `A vote at your first tribal made about no difference: ${f(it[0].value, 0)} vs ${f(it[1].value, 0)}.`),
      def: 'Only players who survived their first tribal council.',
    }));
  }
  // Idol found before the merge, among players who reached the merge.
  {
    const rows = PS.filter(p => p.n >= IDOL_FROM && p.madeMerge);
    out.push(finishBy({
      id: 'far-idol', kicker: 'Idol before merge', rows,
      levels: [{ label: 'Found one', test: p => p.idolPreMerge > 0 }, { label: 'Found none', test: p => p.idolPreMerge === 0 }],
      headFor: (it, s) => (s ? `Merge players who had found an idol finished ${it[0].value > it[1].value ? 'higher' : 'lower'}: ${f(it[0].value, 0)} vs ${f(it[1].value, 0)}.` : `Finding a pre-merge idol made about no difference: ${f(it[0].value, 0)} vs ${f(it[1].value, 0)}.`),
      def: `Only players who reached the merge, seasons ${IDOL_FROM}–50, so everyone had the same time to look.`,
    }));
  }
  // Premiere confessionals, among players who survived episode 1.
  {
    const rows = PS.filter(p => p.ep1 != null && !p.outEp1);
    const bands = [[0, 1, '0–1'], [2, 3, '2–3'], [4, 5, '4–5'], [6, 99, '6+']];
    out.push(finishBy({
      id: 'far-ep1', kicker: 'Episode 1 confessionals', rows,
      levels: bands.map(([a, b, label]) => ({ label, test: p => p.ep1 >= a && p.ep1 <= b })),
      headFor: (it, s) => (s ? `More premiere confessionals went with a ${it[it.length - 1].value > it[0].value ? 'higher' : 'lower'} finish: ${f(it[0].value, 0)} (0–1) to ${f(it[it.length - 1].value, 0)} (6+).` : `Premiere confessionals said little about finish (${f(Math.min(...it.map(i => i.value)), 0)}–${f(Math.max(...it.map(i => i.value)), 0)}).`),
      def: 'Players out in episode 1 are left out: a boot episode always shows the boot.',
    }));
    // Winners' premiere screen time vs the rest of their cast.
    const rel = rows.map(p => { const m = mean(rows.filter(q => q.vs === p.vs).map(q => q.ep1)); return { p, r: m ? p.ep1 / m : null }; }).filter(x => x.r != null);
    const t = permStrat('ep1-winner', rel.map(x => ({ a: x.p.g === 'W', s: x.p.vs, v: x.r })));
    const verdict = !sig(t.p) ? 'same' : t.diff > 0 ? 'more' : 'less';
    const items = Object.keys(GROUPS).map(g => { const v = rel.filter(x => x.p.g === g).map(x => x.r); return { label: GROUPS[g], g, value: round(mean(v), 3), n: v.length }; });
    out.push({
      id: 'far-ep1-winner', kicker: 'Winners in episode 1', verdict,
      head: `${{ more: 'Winners got more premiere confessionals than their castmates', less: 'Winners got fewer premiere confessionals than their castmates', same: 'Winners got about as many premiere confessionals as their castmates' }[verdict]}: ${f(t.meanA, 2)}× the cast average.`,
      chart: { type: 'bars', fmt: 'x2', items },
      counts: countsOf(items),
      help: `Episode-1 confessionals ÷ their cast's average (1 = average). Shuffling the winner within each cast: ${pTxt(t.p)}.`,
      stat: { winners: round(t.meanA, 3), rest: round(t.meanB, 3), p: round(t.p, 4) },
    });
  }
  sections.push({ id: 'far', label: 'How far', findings: out });
}

// ═════════════════════════ 3. SCREEN TIME (THE EDIT)
{
  const out = [];
  // Winner's rank in season confessionals
  {
    const top1 = winners.filter(p => p.confRank === 1).length, top3 = winners.filter(p => p.confRank <= 3).length;
    const cats = ['1st', '2nd', '3rd', '4th–5th', '6th+'];
    const bin = r => (r <= 3 ? r - 1 : r <= 5 ? 3 : 4);
    const counts = cats.map((_, i) => winners.filter(p => bin(p.confRank) === i).length);
    // Among the finalists only: did the winner have the most?
    let finTop = 0, chance = 0;
    for (const vs of Object.keys(bySeason)) {
      const fs = bySeason[vs].filter(p => p.g === 'W' || p.g === 'F'), w = fs.find(p => p.g === 'W');
      const best = Math.max(...fs.map(p => p.conf)), tied = fs.filter(p => p.conf === best).length;
      if (w.conf === best) finTop += 1 / tied;
      chance += 1 / fs.length;
    }
    const b = binomTails(Math.round(finTop), winners.length, chance / winners.length);
    out.push({
      id: 'edit-rank', kicker: "Winner's confessional rank",
      head: `The winner had the most confessionals in ${top1} of ${winners.length} seasons, and was top 3 in ${top3}.`,
      chart: { type: 'cols', fmt: 'd0', cats, series: [{ name: 'Winners', g: 'W', values: counts, counts }] },
      list: [`Most among that season's finalists: ${f(finTop, 0)} of ${winners.length} (chance ${f(chance, 0)}): ${sig(b.two) ? (finTop > chance ? 'more than chance' : 'fewer than chance') : 'about chance'}`],
      counts: `n: ${winners.length} seasons`,
      help: `Rank by total confessionals in the season. Finalists line: exact binomial against one-in-two or one-in-three, ${pTxt(b.two)}.`,
      stat: { top1, top3, finTop: round(finTop, 2), chance: round(chance, 2), p: round(b.two, 4) },
    });
    facts.winnerConfRank = { top1, top3 };
  }
  // Winner confessional index over time
  {
    const pts = winners.filter(p => p.confIdx != null).map(p => ({ x: p.n, y: round(p.confIdx * 100, 0), label: `S${p.n} ${p.name}: ${p.confIdx >= 0 ? '+' : ''}${Math.round(p.confIdx * 100)}%` }));
    const eraMeans = ERAS.map(e => ({ e, v: winners.filter(p => p.era === e.id && p.confIdx != null).map(p => p.confIdx * 100) }));
    const t = permGroups('edit-idx-era', winners.filter(p => p.confIdx != null).map(p => ({ g: p.era, v: p.confIdx * 100 })));
    const above = pts.filter(q => q.y > 0).length;
    out.push({
      id: 'edit-index', kicker: 'Winner edit over time', verdict: sig(t.p) ? 'differs' : 'same',
      head: `${above} of ${pts.length} winners were shown more than expected; ${sig(t.p) ? 'the size changed by era' : 'about the same in every era'}.`,
      chart: { type: 'line', yLabel: '% vs expected', xLabel: 'season', ref: 0, lines: false, series: [{ name: 'Winner', g: 'W', points: pts }] },
      list: [eraMeans.map(m => `${m.e.label}: ${mean(m.v) >= 0 ? '+' : ''}${f(mean(m.v), 0)}%`).join(' · ')],
      counts: `n: ${pts.length} winners`,
      help: `Confessionals seen ÷ survivoR's expected count, minus 1. Eras shuffled across seasons: ${pTxt(t.p)}.`,
      stat: { above, p: round(t.p, 4), eras: eraMeans.map(m => round(mean(m.v), 1)) },
    });
  }
  // Under-edited winners / over-edited early boots
  {
    const row = p => ({ id: p.id, name: p.name, vs: p.vs, place: p.place, conf: p.conf, idx: round(p.confIdx * 100, 0) });
    const under = winners.filter(p => p.confIdx != null).sort((a, b) => a.confIdx - b.confIdx).slice(0, 6).map(row);
    const early = PS.filter(p => p.g === 'P' && !p.madeMerge && p.confIdx != null && p.confExp >= 4);
    const over = [...early].sort((a, b) => b.confIdx - a.confIdx).slice(0, 6).map(row);
    out.push({
      id: 'edit-under', kicker: 'Most under-edited winners',
      head: `${P(under[0].id, under[0].name)} (${S(under[0].vs)}) won with ${Math.abs(under[0].idx)}% fewer confessionals than expected.`,
      chart: { type: 'table', kind: 'edit', rows: under },
      counts: `n: ${winners.length} winners`,
      help: 'Lowest confessionals seen ÷ expected among winners. Expected already allows for tribals attended, idols and rewards.',
    });
    out.push({
      id: 'edit-over', kicker: 'Most over-edited early boots',
      head: `${P(over[0].id, over[0].name)} (${S(over[0].vs)}) left pre-merge with ${over[0].idx}% more confessionals than expected.`,
      chart: { type: 'table', kind: 'edit', rows: over },
      counts: `n: ${early.length} pre-merge boots`,
      help: 'Players out before the merge with at least 4 expected confessionals, so one loud episode cannot top the list.',
    });
  }
  // Gender gap in confessionals per episode
  {
    const perSeason = seasonNums.map(n => {
      const rows = conf.filter(r => r.season === n).map(r => ({ r, p: get(r.version_season, r.castaway_id) })).filter(x => x.p);
      const rate = g => { const rs = rows.filter(x => x.p.gender === g); return sum(rs.map(x => x.r.confessional_count)) / rs.length; };
      return { n, era: eraOf(n).id, ratio: rate('Female') / rate('Male') };
    });
    const logs = perSeason.map(s => Math.log(s.ratio));
    const t = signFlip('edit-gender', logs);
    const overall = Math.exp(t.mean);
    const lower = perSeason.filter(s => s.ratio < 1).length;
    const items = ERAS.map(e => {
      const v = perSeason.filter(s => s.era === e.id).map(s => s.ratio), ci = bootCI('edit-gender' + e.id, v);
      return { label: e.label, value: round(mean(v), 3), lo: round(ci[0], 3), hi: round(ci[1], 3), n: v.length };
    });
    const tEra = permGroups('edit-gender-era', perSeason.map(s => ({ g: s.era, v: s.ratio })));
    const verdict = !sig(t.p) ? 'same' : overall < 1 ? 'less' : 'more';
    out.push({
      id: 'edit-gender', kicker: 'Gender gap', verdict,
      head: `${{ less: `Women got ${pc(1 - overall)} fewer confessionals per episode than men`, more: `Women got ${pc(overall - 1)} more confessionals per episode than men`, same: 'Women and men got about the same confessionals per episode' }[verdict]}; lower in ${lower} of ${perSeason.length} seasons.`,
      chart: { type: 'dots', fmt: 'x2', min: 0.6, max: 1.2, ref: 1, axis: ['women fewer', 'women more'], items },
      list: [`Change across eras: ${sig(tEra.p) ? 'yes' : 'about the same'}`],
      counts: `n: ${perSeason.length} seasons`,
      help: `Women's confessionals per episode appeared ÷ men's (1 = equal). Sign-flip test over seasons: ${pTxt(t.p)}; eras ${pTxt(tEra.p)}.`,
      stat: { ratio: round(overall, 3), lower, p: round(t.p, 4), pEra: round(tEra.p, 4) },
    });
  }
  sections.push({ id: 'edit', label: 'Screen time', findings: out });
}

// ═════════════════════════ 4. RETURNING PLAYERS
{
  const out = [];
  const mixed = Object.entries(bySeason).filter(([, ps]) => ps.some(p => p.nth === 1) && ps.some(p => p.nth > 1)).map(([vs]) => vs).sort();
  const allRet = Object.entries(bySeason).filter(([, ps]) => ps.every(p => p.nth > 1)).map(([vs]) => vs).sort();
  facts.mixedSeasons = mixed; facts.allReturneeSeasons = allRet;
  {
    const rows = PS.filter(p => mixed.includes(p.vs));
    const t = permStrat('ret-mixed', rows.map(p => ({ a: p.nth > 1, s: p.vs, v: p.pctl * 100 })));
    const verdict = !sig(t.p) ? 'same' : t.diff > 0 ? 'more' : 'less';
    const tab = mixed.map(vs => {
      const ret = bySeason[vs].filter(p => p.nth > 1), w = bySeason[vs].find(p => p.g === 'W');
      return { vs, n: ret.length, cast: bySeason[vs].length, avg: round(mean(ret.map(p => p.pctl * 100)), 0), best: Math.min(...ret.map(p => p.place)), won: w.nth > 1 ? { id: w.id, name: w.name } : null };
    });
    const retWins = tab.filter(r => r.won).length;
    out.push({
      id: 'ret-mixed', kicker: 'Returnees vs first-timers', verdict, wide: true,
      head: `${{ more: 'In mixed seasons returnees finished higher than first-timers', less: 'In mixed seasons returnees finished lower than first-timers', same: 'In mixed seasons returnees and first-timers finished about the same' }[verdict]}: ${f(t.meanA, 0)} vs ${f(t.meanB, 0)}; a returnee won ${retWins} of ${mixed.length}.`,
      chart: { type: 'table', kind: 'mixed', rows: tab },
      counts: `n: ${t.nA} returnees · ${t.nB} first-timers in ${mixed.length} seasons`,
      help: `${FINISH_DEF} Mixed = new and returning players together. Shuffled within seasons: ${pTxt(t.p)}.`,
      stat: { returnees: round(t.meanA, 1), firstTimers: round(t.meanB, 1), p: round(t.p, 4), nRet: t.nA, retWins },
    });
    facts.returneeWinnersMixed = tab.filter(r => r.won).map(r => ({ vs: r.vs, id: r.won.id }));
  }
  {
    const multi = Object.values(groupBy(PS, p => p.id)).filter(g => g.length > 1).map(g => g.sort((a, b) => a.n - b.n));
    facts.multiSeasonPlayers = multi.length;
    const diffs = multi.map(g => (g[1].pctl - g[0].pctl) * 100);
    const t = signFlip('ret-second', diffs);
    const better = diffs.filter(d => d > 0).length;
    const verdict = !sig(t.p) ? 'same' : t.mean > 0 ? 'more' : 'less';
    out.push({
      id: 'ret-second', kicker: 'Second try vs first', verdict,
      head: `${{ more: 'Players finished higher on their second try', less: 'Players finished lower on their second try', same: 'Players finished about the same on their second try' }[verdict]}: ${t.mean >= 0 ? '+' : ''}${f(t.mean, 0)} points; ${better} of ${diffs.length} improved.`,
      chart: { type: 'line', lines: false, xLabel: 'first try', yLabel: 'second try', diag: true, yMin: 0, yMax: 100, xMin: 0, xMax: 100,
        series: [{ name: 'Player', g: 'F', points: multi.map(g => ({ x: round(g[0].pctl * 100, 0), y: round(g[1].pctl * 100, 0), label: `${g[0].name}: S${g[0].n} #${g[0].place} → S${g[1].n} #${g[1].place}` })) }] },
      counts: `n: ${diffs.length} players with 2+ seasons`,
      help: `Finish (0 first out, 100 winner), first two seasons. People are asked back after good runs, so some drop is built in. ${pTxt(t.p)}.`,
      stat: { mean: round(t.mean, 1), better, n: diffs.length, p: round(t.p, 4) },
    });
  }
  {
    const rows = [];
    for (const g of Object.values(groupBy(PS, p => p.id))) {
      g.sort((a, b) => a.n - b.n);
      const firstWin = g.find(p => p.g === 'W'); if (!firstWin) continue;
      for (const p of g.filter(q => q.n > firstWin.n)) rows.push({ id: p.id, name: p.name, won: firstWin.vs, vs: p.vs, place: p.place, cast: p.cast, pctl: round(p.pctl * 100, 0), again: p.g === 'W' });
    }
    rows.sort((a, b) => a.place - b.place || Number(a.vs.slice(2)) - Number(b.vs.slice(2)));
    const again = rows.filter(r => r.again);
    const people = new Set(rows.map(r => r.id)).size;
    facts.twoTimeWinners = [...new Set(again.map(r => r.id))];
    out.push({
      id: 'ret-winners', kicker: 'Winners who came back',
      head: `${people} winners played again ${rows.length} times: ${again.length} more wins (${again.map(r => P(r.id, r.name)).join(', ')}), median place ${f(median(rows.map(r => r.place)), 0)}.`,
      chart: { type: 'table', kind: 'champs', rows },
      counts: `n: ${rows.length} return games by ${people} winners`,
      help: 'Every later season by someone who had already won. Most were in all-winner or all-returnee casts.',
      stat: { games: rows.length, people, again: again.length },
    });
  }
  sections.push({ id: 'returnees', label: 'Returnees', findings: out });
}

// ═════════════════════════ 5. OLD VS NEW ERA
{
  const out = [];
  const ERA_HELP = 'Eras: seasons 1–20, 21–40, and 41–50 (the 26-day game).';
  /** One value per season, averaged by era; test = eras shuffled across seasons. */
  function eraFinding({ id, kicker, values, fmt = 'd1', noun, def, eras = ERAS }) {
    const vals = values.filter(v => v.v != null);
    const items = eras.map(e => { const v = vals.filter(x => eraOf(x.n).id === e.id && (!e.from || x.n >= e.from)).map(x => x.v); return { label: e.from ? `S${e.from}–${e.hi}` : e.label, value: round(mean(v), 4), n: v.length }; });
    const t = permGroups(id, vals.map(x => ({ g: eraOf(x.n).id, v: x.v })));
    const F = fmtBy[fmt] || (x => f(x, 2));
    return {
      id, kicker, verdict: sig(t.p) ? 'differs' : 'same',
      head: `${noun}: ${items.map(i => F(i.value)).join(' → ')}${sig(t.p) ? '' : ' (about the same)'}.`,
      chart: { type: 'bars', fmt, items: items.map(i => ({ ...i, g: 'F' })) },
      counts: 'n: ' + items.map(i => `${i.n} seasons`).join(' · '),
      help: `${def} Eras shuffled across seasons: ${pTxt(t.p)}.`,
      stat: { items: items.map(i => i.value), p: round(t.p, 4) },
    };
  }
  out.push(eraFinding({ id: 'era-age', kicker: 'Winner age', noun: 'Average winner age', values: winners.map(p => ({ n: p.n, v: p.age })), def: ERA_HELP }));
  out.push(eraFinding({ id: 'era-ii', kicker: 'Winner immunity wins', noun: "Winner's individual immunities", values: winners.map(p => ({ n: p.n, v: p.ii })), def: ERA_HELP }));
  out.push(eraFinding({ id: 'era-va', kicker: 'Votes against winner', noun: 'Votes cast against the winner', values: winners.map(p => ({ n: p.n, v: p.va })), def: ERA_HELP }));
  {
    const perSeason = seasonNums.filter(n => n >= IDOL_FROM).map(n => ({ n, v: sum(bySeason[vsOf(n)].map(p => p.idolsFound)) }));
    out.push(eraFinding({ id: 'era-idols', kicker: 'Idols per season', noun: 'Idols found per season', values: perSeason,
      eras: [{ ...ERAS[0], from: IDOL_FROM }, ERAS[1], ERAS[2]], def: `Hidden immunity idols found; idols began in season ${IDOL_FROM}.` }));
    facts.idolsFound = sum(perSeason.map(s => s.v));
  }
  {
    // Share of first-round votes that landed on the person who left (tribals with 4+ votes).
    const perTribal = Object.values(tribals).map(rows => {
      const r1 = rows.filter(r => r.vote_order === 1 && r.vote_id);
      return r1.length >= 4 ? { n: rows[0].season, share: r1.filter(r => r.vote_id === r.voted_out_id).length / r1.length } : null;
    }).filter(Boolean);
    const perSeason = seasonNums.map(n => ({ n, v: mean(perTribal.filter(t => t.n === n).map(t => t.share)) }));
    const fnd = eraFinding({ id: 'era-unanimity', kicker: 'Vote unanimity', noun: 'Share of votes on the person leaving', fmt: 'pct', values: perSeason,
      def: 'First-round votes at tribals with 4+ votes, averaged per season.' });
    fnd.counts += ` · ${perTribal.length} tribals`;
    out.push(fnd);
  }
  {
    // Top 3 most-shown players' share of confessionals, as a multiple of an equal share (3 / cast).
    const perSeason = seasonNums.map(n => {
      const ps = [...bySeason[vsOf(n)]].sort((a, b) => b.conf - a.conf);
      return { n, v: sum(ps.slice(0, 3).map(p => p.confShare)) / (3 / ps.length) };
    });
    out.push(eraFinding({ id: 'era-conc', kicker: 'Confessional concentration', noun: 'Top 3 players’ confessionals, × an equal share', fmt: 'x2', values: perSeason,
      def: 'Top 3 share of the season’s confessionals ÷ (3 ÷ cast size).' }));
  }
  {
    const perSeason = winners.filter(p => p.confIdx != null).map(p => ({ n: p.n, v: p.confShare / (1 / p.cast) }));
    out.push(eraFinding({ id: 'era-wconf', kicker: "Winner's screen share", noun: "Winner's confessionals, × an equal share", fmt: 'x2', values: perSeason,
      def: "Winner's share of the season's confessionals ÷ (1 ÷ cast size)." }));
  }
  sections.push({ id: 'eras', label: 'Eras', findings: out });
}

// ═════════════════════════ 6. PREDICTOR CHECK (descriptive, leave-one-season-out)
{
  const out = [];
  const FEATS = [
    { key: 'conf', label: 'Confessional share', get: p => p.preConf },
    { key: 'votes', label: 'Votes against', get: p => p.preVa },
    { key: 'tribe', label: 'Tribe immunity record', get: p => p.tribeRate ?? 0.5 },
  ];
  const data = seasonNums.map(n => {
    const vs = vsOf(n), ps = bySeason[vs].filter(p => p.madeMerge);
    const X = FEATS.map(ft => { const v = ps.map(ft.get), m = mean(v), sd = Math.sqrt(mean(v.map(x => (x - m) ** 2))); return v.map(x => (sd ? (x - m) / sd : 0)); });
    return { n, vs, ps, x: ps.map((_, i) => X.map(col => col[i])), w: ps.findIndex(p => p.g === 'W') };
  });
  const fit = train => {
    let w = FEATS.map(() => 0);
    const tr = train.filter(s => s.w >= 0);
    for (let it = 0; it < 400; it++) {
      const grad = w.map(() => 0);
      for (const s of tr) {
        const sc = s.x.map(x => Math.exp(sum(x.map((v, k) => v * w[k])))), Z = sum(sc);
        for (let k = 0; k < w.length; k++) grad[k] += s.x[s.w][k] - sum(s.x.map((x, j) => x[k] * sc[j] / Z));
      }
      w = w.map((v, k) => v + 0.3 * (grad[k] / tr.length - 0.01 * v));
    }
    return w;
  };
  // Expected top-3 hit with ties shared fairly.
  const top3 = (scores, wi) => {
    if (wi < 0) return 0;
    const above = scores.filter(s => s > scores[wi] + 1e-12).length, tied = scores.filter(s => Math.abs(s - scores[wi]) <= 1e-12).length;
    return Math.max(0, Math.min(tied, 3 - above)) / tied;
  };
  const rankOf = (scores, wi) => (wi < 0 ? null : 1 + scores.filter(s => s > scores[wi] + 1e-12).length);
  let loso = 0, losoTop1 = 0; const perSeason = [];
  for (const s of data) {
    const w = fit(data.filter(o => o !== s)), scores = s.x.map(x => sum(x.map((v, k) => v * w[k])));
    const hit = top3(scores, s.w); loso += hit;
    const r = rankOf(scores, s.w); if (r === 1 && hit === 1) losoTop1++;
    const order = s.ps.map((p, i) => ({ p, sc: scores[i] })).sort((a, b) => b.sc - a.sc);
    const win = s.ps[s.w] || bySeason[s.vs].find(p => p.g === 'W');
    perSeason.push({ vs: s.vs, n: s.ps.length, rank: r, hit: round(hit, 2), id: win.id, name: win.name, top: order.slice(0, 3).map(o => ({ id: o.p.id, name: o.p.name })) });
  }
  const single = k => sum(data.map(s => top3(s.x.map(x => (k === 1 ? -x[k] : x[k])), s.w)));
  const chance = sum(data.map(s => (s.w < 0 ? 0 : 3 / s.ps.length)));
  const wAll = fit(data);
  const b = binomTails(Math.round(loso), data.length, chance / data.length);
  const solid = sig(b.two) && loso > chance;
  const items = [
    { label: 'Chance', g: 'P', value: round(chance, 1), n: data.length },
    { label: 'Confessionals only', g: 'J', value: round(single(0), 1), n: data.length },
    { label: 'Fewest votes only', g: 'J', value: round(single(1), 1), n: data.length },
    { label: 'Tribe record only', g: 'J', value: round(single(2), 1), n: data.length },
    { label: '3-stat score', g: 'W', value: round(loso, 1), n: data.length },
  ];
  out.push({
    id: 'pred-top3', kicker: 'Merge-day score', wide: true, verdict: solid ? 'more' : 'same',
    head: `A 3-stat score at the merge put the eventual winner in its top 3 in ${f(loso, 0)} of ${data.length} seasons; chance gives ${f(chance, 0)}: ${solid ? 'better than chance' : 'about chance'}.`,
    chart: { type: 'bars', fmt: 'd0', max: data.length, items },
    list: [
      `Score = ${wAll.map((w, k) => `${w >= 0 ? '+' : '−'}${f(Math.abs(w), 2)} × ${FEATS[k].label.toLowerCase()}`).join(' ')}`,
      `Winner ranked 1st at the merge: ${losoTop1} of ${data.length}`,
    ],
    counts: `n: ${data.length} seasons, ${sum(data.map(s => s.ps.length))} merge players`,
    help: `Pre-merge stats only. Each season is scored by weights fitted on the other 49. Describes the past; exact binomial vs chance ${pTxt(b.two)}.`,
    stat: { loso: round(loso, 2), top1: losoTop1, chance: round(chance, 2), p: round(b.two, 4), weights: wAll.map(w => round(w, 3)), singles: [0, 1, 2].map(k => round(single(k), 2)) },
  });
  out.push({
    id: 'pred-seasons', kicker: 'Season by season', wide: true,
    head: `Where the eventual winner ranked on merge day, each season.`,
    chart: { type: 'table', kind: 'pred', rows: perSeason },
    counts: `n: ${data.length} seasons`,
    help: 'Rank among merge players by the 3-stat score. A dash means the winner was out of the game on merge day.',
  });
  sections.push({ id: 'predict', label: 'Predictor', findings: out });
}

write('patterns.json', { updated: new Date().toISOString().slice(0, 10), seasons: seasonNums.length, players: PS.length, groups: GROUPS, sections, facts });
