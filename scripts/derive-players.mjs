// data/players.json (list page) + data/players-d<k>.json (player pages, ~100 players each).
// Every definition here is explained in docs/players-notes.md. Stat keys are listed in STAT below.
import { raw, write, round } from './lib.mjs';

const castaways = raw('castaways');
const votes = raw('vote_history');
const challenges = raw('challenge_results');
const advMoves = raw('advantage_movement');
const advDetails = raw('advantage_details');
const confs = raw('confessionals');
const juryVotes = raw('jury_votes');
const scores = raw('castaway_scores');
const bootOrder = raw('boot_order');
const bootMap = raw('boot_mapping');

/** Every stat stored per player-season, in file order. Career rows sum these (see CAREER_SPECIAL). */
export const STAT = [
  'place', 'day', 'win', 'fin', 'jur',
  // challenges
  'ii', 'iiN', 'ir', 'irN', 'ti', 'tiN', 'tr', 'trN', 'tm', 'tmN', 'du', 'duN', 'cw', 'cp', 'so',
  // tribal council
  'tc', 'ts', 'vc', 'va', 'vn', 'cv', 'cvN', 'vo',
  // idols and advantages
  'idf', 'idp', 'ids', 'nul', 'adv', 'voi',
  // confessionals
  'cf', 'ct', 'ce', 'cx', 'co',
  // jury votes at the final tribal council
  'jv', 'jn',
  // modeled scores (survivoR author's model, not counts)
  'sc', 'sw', 'sp', 'sl',
];
/** Career stats that get a "rank among all players". */
export const RANKED = ['n', 'day', 'win', 'fin', 'ii', 'ir', 'ti', 'tr', 'du', 'cw', 'tc', 'ts', 'vc', 'va', 'vn', 'cv', 'idf', 'idp', 'nul', 'adv', 'cf', 'jv'];

const key = (vs, id) => vs + '|' + id;
const ps = new Map(); // player-season records
for (const c of castaways) {
  const rec = { id: c.castaway_id, vs: c.version_season, sn: c.season };
  for (const k of STAT) rec[k] = 0;
  Object.assign(rec, {
    place: c.place ?? null, day: c.day ?? null, win: c.winner ? 1 : 0, fin: c.finalist ? 1 : 0, jur: c.jury ? 1 : 0,
    sc: null, sw: null, sp: null, sl: null, result: c.result ?? null,
    tribes: [], exits: [], eps: new Map(),
  });
  ps.set(key(c.version_season, c.castaway_id), rec);
}
const get = r => ps.get(key(r.version_season, r.castaway_id));
const ep = (rec, e) => {
  if (!rec.eps.has(e)) rec.eps.set(e, { e, tc: 0, va: 0, vn: 0, ii: 0, cf: null, out: null });
  return rec.eps.get(e);
};

// ---- Challenges. One row per castaway per challenge; the won_* flags say what was won.
const has = (s, word) => (s || '').includes(word);
for (const r of challenges) {
  const p = get(r); if (!p) continue;
  if (r.sit_out) p.so++; else { p.cp++; if (r.won) p.cw++; }
  const ind = has(r.outcome_type, 'Individual'), tribal = r.outcome_type.startsWith('Tribal'), team = r.outcome_type.startsWith('Team');
  const imm = has(r.challenge_type, 'Immunity'), rew = has(r.challenge_type, 'Reward');
  if (r.won_individual_immunity || (ind && imm && !r.sit_out)) p.iiN++;
  if (r.won_individual_immunity) { p.ii++; ep(p, r.episode).ii++; }
  if (r.won_individual_reward || (ind && rew && !r.sit_out)) p.irN++;
  if (r.won_individual_reward) p.ir++;
  if (tribal && imm) p.tiN++;
  if (r.won_tribal_immunity) p.ti++;
  if (tribal && rew) p.trN++;
  if (r.won_tribal_reward) p.tr++;
  if (team) p.tmN++;
  if (r.won_team_reward || r.won_team_immunity) p.tm++;
  if (r.challenge_type === 'Duel') p.duN++;
  if (r.won_duel) p.du++;
}

// ---- Tribal councils. A tribal = one (season, sog_id). Rows marked "Removed from tribal" were not there.
const tribals = new Map(); // key(vs,id) -> Map(sog_id -> {episode, out})
const firstBallots = new Map(); // key(vs,id) -> Map(order -> [vote_id...]) (first vote only, no revotes)
for (const r of votes) {
  const p = get(r); if (!p) continue;
  const k = key(r.version_season, r.castaway_id);
  if (r.vote_event_outcome !== 'Removed from tribal') {
    const t = tribals.get(k) || tribals.set(k, new Map()).get(k);
    const cur = t.get(r.sog_id) || t.set(r.sog_id, { episode: r.episode, out: false }).get(r.sog_id);
    if (r.voted_out_id === r.castaway_id) cur.out = true;
  }
  if (r.vote_id && r.vote_order === 1) {
    p.vc++;
    const b = firstBallots.get(k) || firstBallots.set(k, new Map()).get(k);
    const cur = b.get(r.order) || b.set(r.order, { ok: false }).get(r.order);
    if (r.vote_id === r.voted_out_id) cur.ok = true;
    // The same ballot, seen from the receiving side.
    const target = ps.get(key(r.version_season, r.vote_id));
    if (target) {
      if (r.nullified) { target.vn++; ep(target, r.episode).vn++; } else { target.va++; ep(target, r.episode).va++; }
    }
  }
}
for (const [k, t] of tribals) {
  const p = ps.get(k);
  for (const { episode, out } of t.values()) {
    p.tc++; if (!out) p.ts++;
    const e = ep(p, episode); e.tc = Math.max(e.tc, out ? 2 : 1);
  }
}
for (const [k, b] of firstBallots) {
  const p = ps.get(k);
  for (const { ok } of b.values()) { p.cvN++; if (ok) p.cv++; }
}

// ---- How they left (boot_order has one row per exit, so Redemption/Edge returnees have two or three).
for (const r of [...bootOrder].sort((a, b) => a.order - b.order)) {
  const p = get(r); if (!p) continue;
  p.exits.push([r.day, r.result]);
  if (/voted out/i.test(r.result)) p.vo++;
}

// ---- Idols and advantages.
const advType = new Map(advDetails.map(d => [d.version_season + '|' + d.advantage_id, d.advantage_type]));
const IDOL = new Set(['Hidden Immunity Idol', 'Super Idol', 'Preventative Hidden Immunity Idol']);
const HALF = 'Hidden Immunity Idol Half';
const found = new Map(); // key(vs,id) -> {idols:Set, halves:Set, other:Set} (a beware idol has two "Found" rows)
for (const r of advMoves) {
  const p = get(r); if (!p) continue;
  const type = advType.get(r.version_season + '|' + r.advantage_id);
  if (r.event.startsWith('Found')) {
    const k = key(r.version_season, r.castaway_id);
    const f = found.get(k) || found.set(k, { idols: new Set(), halves: new Set(), other: new Set() }).get(k);
    (IDOL.has(type) ? f.idols : type === HALF ? f.halves : f.other).add(r.advantage_id);
  }
  // votes_nullified is only filled for idol plays (it also catches an Amulet that had become an idol).
  if (r.event === 'Played' && (IDOL.has(type) || r.votes_nullified != null)) {
    p.idp++; p.nul += r.votes_nullified || 0; if (r.success === 'Yes') p.ids++;
  }
  if (r.event === 'Voted out with advantage' && (IDOL.has(type) || type === HALF)) p.voi++;
}
for (const [k, f] of found) {
  const p = ps.get(k);
  p.idf = f.idols.size + Math.floor(f.halves.size / 2); // two halves make one idol
  p.adv = f.other.size;
}

// ---- Confessionals (count, seconds, and the dataset's expected count).
for (const r of confs) {
  const p = get(r); if (!p) continue;
  p.cf += r.confessional_count; p.ct += r.confessional_time || 0; p.ce++;
  if (r.exp_count != null) { p.cx += r.exp_count; p.co += r.confessional_count; }
  ep(p, r.episode).cf = r.confessional_count;
}

// ---- Jury votes received at the final tribal council.
for (const r of juryVotes) {
  const p = ps.get(key(r.version_season, r.finalist_id)); if (!p) continue;
  p.jn++; p.jv += r.vote;
}

// ---- Modeled scores.
for (const r of scores) {
  const p = get(r); if (!p) continue;
  Object.assign(p, { sc: r.score_overall, sw: r.score_outwit, sp: r.score_outplay, sl: r.score_outlast });
}

// ---- Tribes in order, and which episodes were spent out of the game (Redemption Island / Edge of Extinction).
const IN_GAME = new Set(['In the game', 'Returned']);
for (const r of [...bootMap].sort((a, b) => a.sog_id - b.sog_id)) {
  const p = get(r); if (!p) continue;
  const inGame = IN_GAME.has(r.game_status);
  if (inGame && r.tribe && r.tribe !== 'None' && p.tribes.at(-1) !== r.tribe) p.tribes.push(r.tribe);
  const e = ep(p, r.episode);
  if (r.game_status === 'Never started') continue;
  e.out = e.out === false ? false : !inGame; // in the game at any point of the episode = not "out"
}

// ---- Round, then build career rows.
const tidy = p => {
  p.ct = Math.round(p.ct); p.cx = round(p.cx, 1);
  for (const k of ['sc', 'sw', 'sp', 'sl']) p[k] = round(p[k], 3);
};
const players = new Map();
for (const p of ps.values()) {
  tidy(p);
  (players.get(p.id) || players.set(p.id, []).get(p.id)).push(p);
}
const AVERAGED = new Set(['sc', 'sw', 'sp', 'sl']);
const career = new Map();
for (const [id, list] of players) {
  list.sort((a, b) => a.sn - b.sn);
  const c = { id, n: list.length };
  for (const k of STAT) {
    const vals = list.map(p => p[k]).filter(v => v != null);
    if (k === 'place') c[k] = vals.length ? Math.min(...vals) : null; // best finish
    else if (AVERAGED.has(k)) c[k] = vals.length ? round(vals.reduce((a, b) => a + b, 0) / vals.length, 3) : null;
    else c[k] = round(vals.reduce((a, b) => a + b, 0), 1);
  }
  career.set(id, c);
}

// ---- Rank among all players (ties share a rank; no rank for a zero).
const total = career.size;
const ranks = new Map([...career.keys()].map(id => [id, {}]));
for (const k of RANKED) {
  const sorted = [...career.values()].filter(c => c[k] > 0).sort((a, b) => b[k] - a[k]);
  let rank = 0;
  sorted.forEach((c, i) => {
    if (i === 0 || c[k] !== sorted[i - 1][k]) rank = i + 1;
    const tied = sorted.filter(x => x[k] === c[k]).length;
    ranks.get(c.id)[k] = [rank, tied];
  });
}

// ---- Write. List file: arrays instead of objects to stay small.
const ids = [...career.keys()].sort();
write('players.json', {
  total,
  cols: STAT,
  career: ids.map(id => [id, career.get(id).n, ...STAT.map(k => career.get(id)[k])]),
  seasons: ids.flatMap(id => players.get(id).map(p => [id, p.sn, ...STAT.map(k => p[k])])),
});

const bucketOf = id => Math.floor(Number(id.slice(2)) / 100);
const buckets = new Map();
for (const id of ids) {
  const b = buckets.get(bucketOf(id)) || buckets.set(bucketOf(id), {}).get(bucketOf(id));
  b[id] = {
    c: [career.get(id).n, ...STAT.map(k => career.get(id)[k])],
    r: ranks.get(id),
    s: players.get(id).map(p => ({
      vs: p.vs, v: STAT.map(k => p[k]), result: p.result, tribes: p.tribes, exits: p.exits,
      // [episode, tribal (0 none, 1 survived, 2 went home), votes against, votes cancelled, immunity wins, confessionals, out of game]
      eps: [...p.eps.values()].sort((a, b) => a.e - b.e).map(e => [e.e, e.tc, e.va, e.vn, e.ii, e.cf, e.out ? 1 : 0]),
    })),
  };
}
for (const [b, obj] of buckets) write(`players-d${b}.json`, { total, cols: STAT, ranked: RANKED, players: obj });
