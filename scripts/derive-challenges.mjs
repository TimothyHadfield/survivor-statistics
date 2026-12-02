// data/challenges.json: everything the Challenges tab shows (records, challenge types, who wins, does it matter, tribes).
// Definitions and the outside checks are written up in docs/challenges-notes.md. Run: node scripts/derive-challenges.mjs
import fs from 'node:fs';
import path from 'node:path';
import { raw, write, round, groupBy, OUT } from './lib.mjs';

const core = JSON.parse(fs.readFileSync(path.join(OUT, 'core.json'), 'utf8'));
const seasonN = Object.fromEntries(core.seasons.map(s => [s.vs, s.n]));
const complete = new Set(core.seasons.filter(s => s.complete).map(s => s.vs));
const gender = id => core.players[id]?.gender || null;

const castRows = raw('castaways');
const cast = new Map(castRows.map(c => [c.castaway_id + '|' + c.version_season, c]));
const desc = new Map(raw('challenge_description').map(d => [d.version_season + '|' + d.challenge_id, d]));

// ---------- 1. Challenge rows, with the dataset's known errors repaired ----------
const rows = raw('challenge_results').map(r => ({ ...r }));
const byCh = groupBy(rows, r => r.version_season + '|' + r.challenge_id);
const fixes = [];

// US28|7 (Cagayan ep 4 immunity, "Gate Crasher"): the dataset has new Solana winning, but Solana went to tribal
// council and voted out Cliff. Wikipedia's season table gives immunity to Aparri. Winner flipped.
// https://en.wikipedia.org/wiki/Survivor:_Cagayan#Season_summary
for (const r of byCh['US28|7'] || []) {
  const won = r.tribe === 'Aparri' ? 1 : 0;
  Object.assign(r, { won, won_tribal_immunity: won, result: won ? 'Won' : 'Lost' });
}
fixes.push('US28|7 winner flipped to Aparri');

// US37|5 (David vs. Goliath ep 4, "Blind Barrow"): played AFTER the swap into three tribes, but the dataset still
// labels the rows David/Goliath and flags only 4 winners. Wikipedia: Tiva won reward + immunity, Jabeni won
// immunity, Vuku lost and voted out Natalia. Bi had already quit and Carl was in exile (he joined Vuku afterwards).
// Tribes taken from the dataset's own rows for the next challenge (US37|7). https://en.wikipedia.org/wiki/Survivor:_David_vs._Goliath#Season_summary
{
  const tribeOf = Object.fromEntries((byCh['US37|7'] || []).map(r => [r.castaway_id, r.tribe]));
  const natalia = (byCh['US37|5'] || []).find(r => r.castaway === 'Natalia');
  if (natalia) tribeOf[natalia.castaway_id] = 'Vuku';
  byCh['US37|5'] = (byCh['US37|5'] || []).filter(r => r.castaway !== 'Bi' && r.castaway !== 'Carl');
  for (const r of byCh['US37|5']) {
    r.tribe = tribeOf[r.castaway_id]; r.tribe_status = 'Swapped';
    if (!r.tribe) throw new Error('US37|5 fix: no tribe for ' + r.castaway);
    const imm = r.tribe !== 'Vuku' ? 1 : 0, rew = r.tribe === 'Tiva' ? 1 : 0;
    Object.assign(r, { won: imm, won_tribal_immunity: imm, won_tribal_reward: rew, result: imm ? 'Won' : 'Lost' });
  }
  fixes.push('US37|5 relabelled to Tiva/Jabeni/Vuku');
}

// US23|4 (South Pacific, first duel): the dataset has Semhar beating Christine. Wikipedia's season table and True Dork
// Times' duel list both have Christine winning (the first of her five straight). Result flipped.
// https://en.wikipedia.org/wiki/Survivor:_South_Pacific#Season_summary
for (const r of byCh['US23|4'] || []) {
  const won = r.castaway === 'Christine' ? 1 : 0;
  Object.assign(r, { won, won_duel: won, result: won ? 'Won' : 'Lost', order_of_finish: won ? 1 : 2 });
}
fixes.push('US23|4 duel winner flipped to Christine');

// Pearl Islands (US07) challenges 1, 2, 3, 5, 6: Drake won, but Burton, Michelle and Trish are marked "Lost".
// A tribe wins or loses together, so they get their tribemates' result.
for (const id of [1, 2, 3, 5, 6]) {
  const drake = (byCh['US07|' + id] || []).filter(r => r.tribe === 'Drake');
  const model = drake.find(r => r.won);
  for (const r of drake) if (model && !r.won && ['Burton', 'Michelle', 'Trish'].includes(r.castaway)) {
    Object.assign(r, { won: 1, result: 'Won', order_of_finish: model.order_of_finish, won_tribal_immunity: model.won_tribal_immunity, won_tribal_reward: model.won_tribal_reward });
  }
}
fixes.push('US07 challenges 1,2,3,5,6: three Drake rows set to the tribe result');

const hasImm = t => /Immunity/.test(t), hasRew = t => /Reward/.test(t);
const challenges = Object.entries(byCh).map(([key, rs]) => {
  const r0 = rs[0];
  // "Tribal" rows that are really a team challenge: US09|13 (post-merge, mixes Team and Tribal rows) and US34|10
  // (two schoolyard-pick teams drawn across three tribes: winners and losers inside every tribe).
  const split = Object.values(groupBy(rs, r => r.tribe)).filter(g => g.some(r => r.won) && g.filter(r => !r.won).length > 1).length;
  const outcome = rs.some(r => r.outcome_type !== r0.outcome_type) || (r0.outcome_type === 'Tribal' && (r0.tribe_status === 'Merged' || split >= 2)) ? 'Team' : r0.outcome_type;
  return { key, vs: r0.version_season, id: r0.challenge_id, ep: r0.episode, sog: Math.min(...rs.map(r => r.sog_id)), type: r0.challenge_type, outcome, rows: rs, d: desc.get(key) || null };
}).sort((a, b) => seasonN[a.vs] - seasonN[b.vs] || a.sog - b.sog || a.id - b.id);

// Tribal immunity: a tribe goes to tribal council or it doesn't, so every member gets the tribe's majority result
// (repairs Laura B. in US27|1). Tribal reward stays per person: exiled or left-out members really did miss rewards.
let repaired = 0;
for (const c of challenges) {
  if (c.outcome !== 'Tribal') continue;
  c.tribes = {};
  for (const [tribe, rs] of Object.entries(groupBy(c.rows, r => r.tribe))) {
    const maj = f => rs.filter(r => r[f]).length * 2 > rs.length ? 1 : 0;
    const ti = hasImm(c.type) ? maj('won_tribal_immunity') : 0, tr = hasRew(c.type) ? maj('won_tribal_reward') : 0;
    c.tribes[tribe] = { ti, tr, n: rs.length };
    for (const r of rs) { if (hasImm(c.type) && !!r.won_tribal_immunity !== !!ti) repaired++; r._ti = ti; r._tr = hasRew(c.type) && r.won_tribal_reward ? 1 : 0; }
  }
}
fixes.push(`${repaired} tribal immunity rows set to their tribe's result`);

// Individual wins. A flagged win is "shared" when a teammate holds the same flag (the whole team was made immune,
// or the flag is a data slip): only the one who finished first keeps it; with no single first place nobody does.
function credit(rs, flag) {
  const cred = new Set(rs.filter(r => r[flag])), shared = new Set();
  for (const g of Object.values(groupBy([...cred].filter(r => r.team), r => r.team))) {
    if (g.length < 2) continue;
    const first = g.filter(r => r.order_of_finish === 1 && !r.sit_out);
    for (const r of g) if (!(first.length === 1 && r === first[0])) { cred.delete(r); shared.add(r); }
  }
  return { cred, shared };
}
for (const c of challenges) {
  c.ii = new Set(); c.ir = new Set(); c.shared = new Set(); c.winners = new Set(); c.comp = [];
  if (c.type === 'Duel' || c.outcome === 'Tribal' || c.outcome === 'Team') continue;
  // US49|17: Steven's solo immunity win is flagged as a team immunity (no team). Wikipedia lists him as the winner.
  for (const r of c.rows) if (c.outcome === 'Individual' && hasImm(c.type) && r.won && r.won_team_immunity && !r.won_individual_immunity && !r.team) { r.won_individual_immunity = 1; fixes.push(`${c.key} ${r.castaway}: team-immunity flag read as individual immunity`); }
  // Car challenges run as a team round then a solo round (Terry in US12|18, Yau-Man in US14|21): the car is an individual reward.
  for (const r of c.rows) if (c.outcome === 'Team / Individual' && r.result_notes === 'Won a new car') { r.won_individual_immunity = 0; r._car = 1; }
  const a = credit(c.rows, 'won_individual_immunity'), b = credit(c.rows, 'won_individual_reward');
  for (const r of c.rows) if (r._car) b.cred.add(r);
  c.ii = a.cred; c.ir = b.cred; c.shared = new Set([...a.shared, ...b.shared]);
  c.winners = new Set([...c.ii, ...c.ir]);
  // Competitors: everyone listed who took part and wasn't carried by a shared team win.
  c.comp = c.rows.filter(r => !r.sit_out && !c.shared.has(r));
  // Even-odds chance per competitor. When every group (team, else tribe) has exactly one winner, the contest was
  // really one per group; otherwise winners / competitors.
  const chance = winners => {
    const m = new Map();
    if (!winners.size) return m;
    const groups = Object.values(groupBy(c.comp, r => r.team || r.tribe || ''));
    const perGroup = groups.length > 1 && groups.every(g => g.filter(r => winners.has(r)).length === 1);
    for (const g of groups) for (const r of g) m.set(r, perGroup ? 1 / g.length : winners.size / c.comp.length);
    return m;
  };
  c.xII = chance(c.ii); c.xIR = chance(c.ir); c.xInd = chance(c.winners);
}
const indiv = challenges.filter(c => c.winners?.size);       // any individual prize
const iiCh = challenges.filter(c => c.ii.size);               // individual immunity up for grabs

// ---------- 2. Per player-season tallies ----------
const COLS = ['ii', 'iiA', 'ir', 'irA', 'ind', 'indA', 'indX', 'trW', 'trA', 'tiW', 'tiA', 'tmW', 'tmA', 'sit', 'duW', 'duS', 'duA', 'streak'];
const ps = new Map();
const S = (id, vs) => { const k = id + '|' + vs; if (!ps.has(k)) ps.set(k, { id, vs, ...Object.fromEntries(COLS.map(c => [c, 0])), cur: 0 }); return ps.get(k); };
for (const c of castRows) S(c.castaway_id, c.version_season);
const streaks = [];
for (const c of challenges) {
  for (const r of c.rows) {
    const s = S(r.castaway_id, c.vs);
    // Duels: duW = finished first, duS = survived (not eliminated). Three- and four-way duels had several survivors.
    if (c.type === 'Duel') { s.duA++; s.duS += r.won_duel ? 1 : 0; s.duW += r.won_duel && r.order_of_finish === 1 ? 1 : 0; continue; }
    if (r.sit_out) s.sit++;
    if (c.outcome === 'Tribal') {
      // trW/trA: challenges they took part in. tiW/tiA: the tribe's immunity results while they were on it (sat out or not).
      if (!r.sit_out) { s.trA++; s.trW += r._ti || r._tr ? 1 : 0; }
      if (hasImm(c.type)) { s.tiA++; s.tiW += r._ti; }
      continue;
    }
    const teamWin = r.won_team_reward || r.won_team_immunity || c.shared.has(r) || (c.outcome === 'Team' && r.won);
    if ((c.outcome === 'Team' || c.outcome === 'Team / Individual') && !r.sit_out) { s.tmA++; s.tmW += teamWin ? 1 : 0; }
    if (!c.winners.size || c.shared.has(r)) continue;
    if (c.ii.size) {
      // Sitting out an individual immunity challenge (usually for food) ends a streak but isn't an attempt.
      if (!r.sit_out) { s.iiA++; s.ii += c.ii.has(r) ? 1 : 0; }
      if (c.ii.has(r)) { if (!s.cur) s.from = c.ep; s.cur++; s.to = c.ep; if (s.cur > s.streak) { s.streak = s.cur; s.sFrom = s.from; s.sTo = s.to; } } else s.cur = 0;
    }
    if (r.sit_out) continue;
    if (c.ir.size) { s.irA++; s.ir += c.ir.has(r) ? 1 : 0; }
    s.indA++; s.ind += c.winners.has(r) ? 1 : 0; s.indX += c.xInd.get(r) || 0;
  }
}
for (const s of ps.values()) if (s.streak >= 3) streaks.push([s.id, s.vs, s.streak, s.sFrom, s.sTo]);
streaks.sort((a, b) => b[2] - a[2] || seasonN[a[1]] - seasonN[b[1]]);

const psRows = [...ps.values()].sort((a, b) => seasonN[a.vs] - seasonN[b.vs] || a.id.localeCompare(b.id));
const career = new Map();
for (const s of psRows) {
  const p = career.get(s.id) || career.set(s.id, { id: s.id, n: 0, ...Object.fromEntries(COLS.map(c => [c, 0])) }).get(s.id);
  p.n++;
  for (const c of COLS) p[c] = c === 'streak' ? Math.max(p[c], s[c]) : p[c] + s[c];
}
const pack = (o, lead) => [...lead, ...COLS.map(c => c === 'indX' ? round(o[c], 2) : o[c])];

// ---------- 3. Challenge types ----------
const FLAGS = [
  ['race', 'Race'], ['puzzle', 'Puzzle'], ['balance', 'Balance'], ['water', 'Water'], ['precision', 'Precision'], ['endurance', 'Endurance'],
  ['strength', 'Strength'], ['rounds', 'Rounds'], ['knowledge', 'Knowledge'], ['fire', 'Fire'], ['memory', 'Memory'], ['mud', 'Mud'], ['food', 'Eating'],
];
const SUBFLAGS = [
  ['water_swim', 'Swimming'], ['balance_beam', 'Balance beam'], ['obstacle_cargo_net', 'Cargo net'], ['obstacle_digging', 'Digging'], ['water_paddling', 'Paddling'],
  ['obstacle_knots', 'Untying knots'], ['obstacle_padlocks', 'Padlocks'], ['precision_throw_balls', 'Throwing balls'], ['obstacle_blindfolded', 'Blindfolded'],
  ['balance_ball', 'Balancing a ball'], ['puzzle_word', 'Word puzzle'], ['precision_slingshot', 'Slingshot'], ['precision_catch', 'Catching'],
  ['obstacle_chopping', 'Chopping'], ['precision_throw_sandbags', 'Throwing sandbags'], ['maze', 'Maze'], ['obstacle_combination_lock', 'Combination lock'],
  ['puzzle_slide', 'Slide puzzle'], ['precision_throw_coconuts', 'Throwing coconuts'], ['precision_throw_rings', 'Throwing rings'], ['precision_roll_ball', 'Rolling a ball'],
];
const described = challenges.filter(c => c.d);
const ERAS = [[1, 10], [11, 20], [21, 30], [31, 40], [41, 50]];
const share = (list, f) => list.length ? round(list.filter(c => c.d[f] === true).length / list.length, 3) : null;
const types = {
  total: described.length,
  flags: FLAGS.map(([k, label]) => ({ k, label, n: described.filter(c => c.d[k] === true).length })),
  sub: SUBFLAGS.map(([k, label]) => ({ k, label, n: described.filter(c => c.d[k] === true).length })).sort((a, b) => b.n - a.n),
  eras: ERAS.map(([a, b]) => { const l = described.filter(c => seasonN[c.vs] >= a && seasonN[c.vs] <= b); return { label: `S${a}–${b}`, n: l.length, share: Object.fromEntries(FLAGS.map(([k]) => [k, share(l, k)])) }; }),
  bySeason: Object.fromEntries(FLAGS.map(([k]) => [k, core.seasons.map(s => share(described.filter(c => c.vs === s.vs), k))])),
  best: {},
};
// Best at each kind: individual challenges only (immunity or reward), career totals.
const MIN_TYPE = 5;
for (const [k] of FLAGS) {
  const t = new Map();
  for (const c of indiv) if (c.d?.[k] === true) for (const r of c.comp) {
    const e = t.get(r.castaway_id) || t.set(r.castaway_id, [r.castaway_id, 0, 0]).get(r.castaway_id);
    e[2]++; e[1] += c.winners.has(r) ? 1 : 0;
  }
  types.best[k] = { n: indiv.filter(c => c.d?.[k] === true).length, rows: [...t.values()].filter(e => e[2] >= MIN_TYPE && e[1] >= 1).sort((a, b) => b[1] - a[1] || a[2] - b[2]).slice(0, 40) };
}

// Recurring challenges (the wiki's recurring name; "(Challenge)" suffix dropped).
const recName = c => (c.d?.recurring_name || '').replace(/\s*\(Challenge\)\s*$/i, '').trim();
const recurring = Object.entries(groupBy(described.filter(c => recName(c)), recName))
  .map(([name, list]) => ({
    name, n: list.length,
    runs: list.map(c => {
      const kind = c.type === 'Duel' ? 'Duel' : c.outcome === 'Tribal' ? 'Tribal' : c.outcome === 'Team' ? 'Team' : 'Individual';
      const run = { vs: c.vs, ep: c.ep, kind, type: c.type === 'Immunity and Reward' ? 'Both' : c.type };
      if (kind === 'Tribal') run.tribes = Object.entries(c.tribes).filter(([, t]) => t.ti || t.tr).map(([n]) => n);
      else if (kind === 'Duel') run.ids = c.rows.filter(r => r.won_duel && r.order_of_finish === 1).map(r => r.castaway_id);
      else if (kind === 'Individual') run.ids = [...c.winners].map(r => r.castaway_id);
      return run;
    }),
  }))
  .filter(r => r.n >= 5).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));

// ---------- 4. Who wins individual challenges ----------
const AGE_BANDS = [[0, 24, 'Under 25'], [25, 29, '25–29'], [30, 34, '30–34'], [35, 39, '35–39'], [40, 49, '40–49'], [50, 99, '50+']];
const AGE3 = [[0, 29, 'Under 30'], [30, 39, '30–39'], [40, 99, '40+']];
const band = (age, bands) => (bands.find(([a, b]) => age >= a && age <= b) || [])[2];
const STAGES = [[13, 99, '13+ left'], [10, 12, '10–12 left'], [7, 9, '7–9 left'], [4, 6, '4–6 left']];
const WHO_TYPES = ['puzzle', 'endurance', 'strength', 'balance', 'precision', 'water', 'race'];
const cell = () => ({ e: 0, w: 0, x: 0 });
const add = (o, k, win, x) => { const t = (o[k] ||= cell()); t.e++; t.w += win ? 1 : 0; t.x += x; };
const who = { gender: {}, age: {}, stage: {}, typeGender: {}, typeAge: {}, n: indiv.length };
for (const c of indiv) {
  const left = c.rows.length;
  const st = band(left, STAGES);
  for (const r of c.comp) {
    const g = gender(r.castaway_id), age = cast.get(r.castaway_id + '|' + c.vs)?.age;
    const win = c.winners.has(r), x = c.xInd.get(r) || 0;
    if (g === 'Female' || g === 'Male') {
      add(who.gender, g, win, x);
      if (st) add(who.stage, st + '|' + g, win, x);
      for (const k of WHO_TYPES) if (c.d?.[k] === true) add(who.typeGender, k + '|' + g, win, x);
    }
    if (age != null) {
      add(who.age, band(age, AGE_BANDS), win, x);
      for (const k of WHO_TYPES) if (c.d?.[k] === true) add(who.typeAge, k + '|' + band(age, AGE3), win, x);
    }
  }
}
const fin = o => Object.fromEntries(Object.entries(o).map(([k, t]) => [k, [t.w, t.e, round(t.x, 1)]]));
const whoOut = {
  n: who.n, ageBands: AGE_BANDS.map(b => b[2]), age3: AGE3.map(b => b[2]), stages: STAGES.map(b => b[2]), types: WHO_TYPES,
  gender: fin(who.gender), age: fin(who.age), stage: fin(who.stage), typeGender: fin(who.typeGender), typeAge: fin(who.typeAge),
};

// ---------- 5. Does it matter (finished seasons only) ----------
const bm = raw('boot_mapping');
const inGame = new Map();      // vs -> Map(sog -> Set(ids in the game))
const merged = new Set();      // "id|vs" that reached the merge
for (const b of bm) {
  if (b.game_status !== 'In the game' && b.game_status !== 'Returned') continue;
  const m = inGame.get(b.version_season) || inGame.set(b.version_season, new Map()).get(b.version_season);
  (m.get(b.sog_id) || m.set(b.sog_id, new Set()).get(b.sog_id)).add(b.castaway_id);
  if (b.tribe_status === 'Merged') merged.add(b.castaway_id + '|' + b.version_season);
}
const groupOf = c => c.winner ? 'Winners' : c.finalist ? 'Other finalists' : c.jury ? 'Jury' : merged.has(c.castaway_id + '|' + c.version_season) ? 'Merged, no jury' : 'Out before merge';
const GROUPS = ['Winners', 'Other finalists', 'Jury', 'Out before merge'];
const grp = Object.fromEntries(GROUPS.map(g => [g, { n: 0, ii: 0, iiA: 0, ind: 0, indA: 0, indX: 0, tiW: 0, tiA: 0 }]));
const winners = [];
for (const c of castRows) {
  if (!complete.has(c.version_season)) continue;
  const s = S(c.castaway_id, c.version_season), g = grp[groupOf(c)];
  if (g) { g.n++; for (const k of ['ii', 'iiA', 'ind', 'indA', 'indX', 'tiW', 'tiA']) g[k] += s[k]; }
  if (c.winner) winners.push([c.castaway_id, c.version_season, s.ii, s.iiA]);
}
winners.sort((a, b) => seasonN[a[1]] - seasonN[b[1]]);
for (const g of Object.values(grp)) g.indX = round(g.indX, 1);

// Final immunity: the last individual immunity challenge of each season.
const finalImm = core.seasons.filter(s => s.complete).map(s => {
  const last = iiCh.filter(c => c.vs === s.vs).at(-1);
  const ids = [...last.ii].map(r => r.castaway_id);
  return [s.vs, ids, ids.includes(s.winnerId) ? 1 : 0, last.rows.length];
});

// Pre-merge tribal immunity losses (= tribal councils their tribe had to attend) for players who reached the merge.
const LOSS_B = [[0, 1, '0–1'], [2, 2, '2'], [3, 3, '3'], [4, 4, '4'], [5, 99, '5+']];
const lossB = Object.fromEntries(LOSS_B.map(b => [b[2], { n: 0, fin: 0, win: 0, place: 0 }]));
for (const c of castRows) {
  if (!complete.has(c.version_season) || !merged.has(c.castaway_id + '|' + c.version_season)) continue;
  const s = S(c.castaway_id, c.version_season);
  const t = lossB[band(s.tiA - s.tiW, LOSS_B)];
  t.n++; t.fin += c.finalist ? 1 : 0; t.win += c.winner ? 1 : 0; t.place += c.place || 0;
}
for (const t of Object.values(lossB)) t.place = round(t.place / t.n, 1);

// Challenge leaders: the sole leader in individual immunity wins so far this season (2 or more). Each time the
// leader competes and loses, were they gone before the next stage of the game?
const beast = { first: [0, 0], all: [0, 0], x: 0, list: [] };
for (const s of core.seasons.filter(s => s.complete)) {
  const wins = new Map(), seenFirst = new Set(), seen = new Set();
  const sogs = [...(inGame.get(s.vs)?.keys() || [])].sort((a, b) => a - b);
  for (const c of iiCh.filter(c => c.vs === s.vs)) {
    const top = Math.max(0, ...wins.values());
    const leaders = [...wins].filter(([, w]) => w === top).map(([id]) => id);
    const next = sogs.find(x => x > c.sog);
    if (top >= 2 && leaders.length === 1 && next != null) {
      const id = leaders[0], row = c.comp.find(r => r.castaway_id === id);
      if (row && !c.ii.has(row) && !seen.has(id + '|' + c.sog)) {
        seen.add(id + '|' + c.sog);
        const here = inGame.get(s.vs).get(c.sog) || new Set(), after = inGame.get(s.vs).get(next);
        const out = here.has(id) && !after.has(id) ? 1 : 0;
        const gone = [...here].filter(x => !after.has(x)).length;
        const immune = new Set([...c.ii].map(r => r.castaway_id));
        const exposed = [...here].filter(x => !immune.has(x)).length;
        beast.all[1]++; beast.all[0] += out; beast.x += exposed ? gone / exposed : 0;
        if (!seenFirst.has(id)) { seenFirst.add(id); beast.first[1]++; beast.first[0] += out; beast.list.push([id, s.vs, top, c.ep, out]); }
      }
    }
    for (const r of c.ii) wins.set(r.castaway_id, (wins.get(r.castaway_id) || 0) + 1);
  }
}
beast.x = round(beast.x, 1);

// ---------- 6. Tribes: pre-merge records ----------
const tribes = new Map();
for (const c of challenges) {
  if (c.outcome !== 'Tribal') continue;
  for (const [name, t] of Object.entries(c.tribes)) {
    const k = c.vs + '|' + name;
    const o = tribes.get(k) || tribes.set(k, { vs: c.vs, name, iw: 0, il: 0, rw: 0, rl: 0, three: 0 }).get(k);
    if (hasImm(c.type)) { t.ti ? o.iw++ : o.il++; if (Object.keys(c.tribes).length > 2) o.three++; }
    if (hasRew(c.type)) t.tr ? o.rw++ : o.rl++;
  }
}
const tribeRows = [...tribes.values()].filter(t => t.iw + t.il > 0).map(t => [t.vs, t.name, t.iw, t.il, t.rw, t.rl, t.three]);

console.log('fixes:', fixes.join('; '));
write('challenges.json', {
  meta: { seasons: core.seasons.length, challenges: challenges.length, individual: indiv.length, immunity: iiCh.length, minType: MIN_TYPE, fixes },
  cols: COLS,
  players: [...career.values()].map(p => pack(p, [p.id, p.n])),
  ps: psRows.map(s => pack(s, [s.id, s.vs])),
  streaks: streaks.slice(0, 40),
  types, recurring,
  who: whoOut,
  matter: { groups: grp, winners, finalImm, lossBuckets: lossB, beast },
  tribes: tribeRows,
});
