// data/seasons.json (season list, charts, eras) + data/seasons/<vs>.json (one season page each).
// Definitions and data quirks: docs/seasons-notes.md.
import fs from 'node:fs';
import path from 'node:path';
import { raw, write, round, groupBy, OUT } from './lib.mjs';

const summary = [...raw('season_summary')].sort((a, b) => a.season - b.season);
const castaways = raw('castaways');
const bootOrder = raw('boot_order');
const episodes = raw('episodes');
const tribeMap = raw('tribe_mapping');
const tribeColours = raw('tribe_colours');
const juryVotes = raw('jury_votes');
const voteHistory = raw('vote_history');
const challenges = raw('challenge_results');
const confessionals = raw('confessionals');
const advDetails = raw('advantage_details');
const advMoves = raw('advantage_movement');
const details = new Map(raw('castaway_details', { allVersions: true }).map(d => [d.castaway_id, d]));

const mean = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sum = xs => xs.reduce((a, b) => a + b, 0);
const M = v => (v == null ? null : round(v / 1e6, 2)); // viewers are stored as people, shown in millions
const bySeason = rows => groupBy(rows, r => r.version_season);

// "Survivor: Borneo" -> "Borneo"; "Survivor: 41" -> "Season 41" (same rule as derive-core).
const niceName = (full, n) => {
  const s = full.replace(/^Survivor:?\s*/, '').trim();
  return /^\d*$/.test(s) ? `Season ${n}` : s;
};
// season_summary.country is wrong for some rows ("Islands", "France"): take the last part of location instead.
const shortLoc = loc => loc.split(',').pop().trim();

// Eras: boundaries after seasons 8, 20 and 40 as in TVLine's era list (Classic 1-8, Golden Age 9-20, New Era 41+).
// TVLine splits 21-40 into three (Dark 21-26, Re-Renaissance 27-32, Theme 33-40); merged here to keep 10+ seasons each.
export const ERAS = [
  { key: 'classic', name: 'Classic', from: 1, to: 8 },
  { key: 'golden', name: 'Golden age', from: 9, to: 20 },
  { key: 'middle', name: 'Middle', from: 21, to: 40 },
  { key: 'new', name: 'New era', from: 41, to: 99 },
];

const FINALIST = /^(Sole Survivor|Runner-up|2nd runner-up)$/;
// Out of the game but able to come back: Redemption Island, Edge of Extinction, and Pearl Islands' Outcasts.
const isLimbo = r => r.tribe_status === 'Redemption Island' || r.tribe_status === 'Edge of Extinction' || r.tribe === 'The Outcasts';
const isIdol = type => /Idol/.test(type) && !/Nullifier/.test(type);

const C = bySeason(castaways), B = bySeason(bootOrder), E = bySeason(episodes), T = bySeason(tribeMap),
  TC = bySeason(tribeColours), J = bySeason(juryVotes), V = bySeason(voteHistory), CH = bySeason(challenges),
  CF = bySeason(confessionals), AD = bySeason(advDetails), AM = bySeason(advMoves);

// Seasons each castaway played (for "returning player").
const seasonsPlayed = groupBy(castaways, c => c.castaway_id);

const dir = path.join(OUT, 'seasons');
fs.mkdirSync(dir, { recursive: true });

const list = [];
let perSeasonBytes = 0;

for (const s of summary) {
  const vs = s.version_season, n = s.season;
  const cast = C[vs] || [];
  if (!cast.some(c => c.winner)) continue; // only finished seasons are published
  const tally = (rows, key, val = () => 1) => { const m = {}; for (const r of rows) { const k = key(r); if (k != null) m[k] = (m[k] || 0) + val(r); } return m; };

  // ---- per-castaway counts -------------------------------------------------
  const votes = (V[vs] || []).filter(v => v.vote_id);
  const va = tally(votes.filter(v => !v.nullified), v => v.vote_id);        // votes against that counted
  const vn = tally(votes.filter(v => v.nullified), v => v.vote_id);         // votes cancelled by an idol etc.
  const ii = tally((CH[vs] || []).filter(c => c.won_individual_immunity === 1), c => c.castaway_id);
  const conf = tally(CF[vs] || [], c => c.castaway_id, c => c.confessional_count || 0);
  const advType = new Map((AD[vs] || []).map(a => [a.advantage_id, a.advantage_type]));
  const plays = (AM[vs] || []).filter(m => m.event === 'Played');
  const idolPlays = plays.filter(m => isIdol(advType.get(m.advantage_id)));
  const idols = tally(idolPlays, m => m.castaway_id);
  const jv = tally((J[vs] || []).filter(j => j.vote === 1), j => j.finalist_id);

  // ---- episodes ------------------------------------------------------------
  const eps = (E[vs] || []).filter(e => e.episode_label !== 'Reunion').sort((a, b) => a.episode - b.episode);
  const regular = eps.filter(e => e.episode_label !== 'Recap');
  const exits = [...(B[vs] || [])].sort((a, b) => a.order - b.order);
  const epOut = eps.map(e => ({
    ep: e.episode,
    kind: e.episode_label === 'Finale' ? 'finale' : e.episode_label === 'Recap' ? 'recap' : null,
    title: e.episode_title, date: e.episode_date, len: e.episode_length ?? null,
    viewers: M(e.viewers), imdb: e.imdb_rating ?? null, ratings: e.n_ratings ?? null,
    left: exits.filter(b => b.episode === e.episode && !FINALIST.test(b.result)).map(b => b.castaway_id),
  }));

  // ---- tribes and the castaway x episode map -------------------------------
  const colour = new Map((TC[vs] || []).map(t => [t.tribe, t.tribe_colour]));
  const tribes = []; // {name, color, status} in order of first appearance
  const tribeIdx = name => {
    let i = tribes.findIndex(t => t.name === name);
    if (i < 0) { tribes.push({ name, color: colour.get(name) || null, status: null }); i = tribes.length - 1; }
    return i;
  };
  const aired = new Set(eps.map(e => e.episode));
  const mapRows = (T[vs] || []).filter(r => aired.has(r.episode)).sort((a, b) => a.episode - b.episode || a.day - b.day);
  for (const r of mapRows) if (!isLimbo(r)) { const t = tribes[tribeIdx(r.tribe)]; t.status ||= r.tribe_status; }
  const gridEps = [...new Set(mapRows.map(r => r.episode))];
  const mergeEp = mapRows.find(r => r.tribe_status === 'Merged')?.episode ?? null;
  const limboName = mapRows.find(r => r.tribe === 'The Outcasts') ? 'The Outcasts'
    : mapRows.find(isLimbo)?.tribe_status ?? null;

  const rowsByCast = groupBy(mapRows, r => r.castaway_id);
  const grid = {}, returns = {};
  for (const c of cast) {
    const id = c.castaway_id;
    const myExits = exits.filter(b => b.castaway_id === id && !FINALIST.test(b.result));
    const rows = rowsByCast[id] || [];
    // State machine over the tribal-council days. After an exit that isn't the last one, in-game rows
    // on the same tribe are a dataset artefact (Pearl Islands lists the Outcasts on their old tribes) and are skipped.
    let exitKey = null, last = null;
    const cells = new Map(); // ep -> {t, limbo, x, r}
    const cell = ep => cells.get(ep) || cells.set(ep, { t: null, limbo: false, x: false, r: false }).get(ep);
    for (const r of rows) {
      const passed = myExits.filter(b => b.episode < r.episode || (b.episode === r.episode && b.day < r.day));
      const lastExit = passed[passed.length - 1];
      const key = r.tribe + '|' + r.tribe_status;
      if (lastExit && !exitKey) exitKey = last?.key ?? key;          // just left the game
      if (isLimbo(r)) { cell(r.episode).limbo = true; if (exitKey) exitKey = 'limbo'; }
      else if (exitKey && exitKey !== 'limbo' && key === exitKey) continue; // artefact row
      else {
        const k = cell(r.episode);
        if (exitKey) { k.r = true; (returns[id] ||= []).push(r.episode); exitKey = null; myExits.splice(0, passed.length); }
        k.t = tribeIdx(r.tribe);
        last = { key, t: k.t };
      }
    }
    for (const b of exits.filter(b => b.castaway_id === id && !FINALIST.test(b.result))) {
      if (!gridEps.includes(b.episode)) continue;
      const k = cell(b.episode); k.x = true;
      if (k.t == null) { // quit / evacuated before that episode's tribal: carry the last tribe
        const prev = [...cells.entries()].filter(([ep, v]) => ep < b.episode && v.t != null).pop();
        if (prev) k.t = prev[1].t;
      }
    }
    // cell code: null = not in the game; [tribeIndex | -1 for limbo, flags] with 1 = left this episode, 2 = came back.
    grid[id] = gridEps.map(ep => {
      const k = cells.get(ep);
      if (!k || (k.t == null && !k.limbo)) return null;
      return [k.t ?? -1, (k.x ? 1 : 0) | (k.r ? 2 : 0)];
    });
  }

  // ---- cast table ----------------------------------------------------------
  // "Eliminated" alone says little: add how, when vote_history records it for that castaway.
  const how = c => {
    if (c.result !== 'Eliminated') return null;
    const ev = (V[vs] || []).find(v => v.castaway_id === c.castaway_id && v.voted_out_id === c.castaway_id
      && /^(Eliminated|Lost)$/.test(v.vote_event_outcome || ''))?.vote_event || '';
    return /Rock draw/.test(ev) ? 'rock draw' : /Fire challenge/.test(ev) ? 'fire-making' : null;
  };
  const castOut = cast.map(c => {
    const id = c.castaway_id;
    const earlier = (seasonsPlayed[id] || []).filter(x => x.season < n).length;
    const all = exits.filter(b => b.castaway_id === id);
    return {
      id, name: c.castaway, age: c.age ?? null, tribe: c.original_tribe ?? null,
      place: c.place ?? null, order: c.order ?? null, day: c.day ?? null, ep: c.episode ?? null, result: c.result ?? null, how: how(c),
      // earlier exits this season (they came back afterwards)
      before: all.slice(0, -1).filter(b => !FINALIST.test(b.result)).map(b => ({ ep: b.episode, day: b.day ?? null, result: b.result })),
      back: returns[id] || [],
      prev: earlier, juror: !!c.jury, finalist: !!c.finalist, winner: !!c.winner,
      va: va[id] || 0, vn: vn[id] || 0, ii: ii[id] || 0, conf: conf[id] ?? null, idols: idols[id] || 0,
      jv: c.finalist ? (jv[id] || 0) : null,
    };
  }).sort((a, b) => (a.place ?? 0) - (b.place ?? 0) || a.name.localeCompare(b.name));

  // ---- final jury vote -----------------------------------------------------
  const finalists = castOut.filter(c => c.finalist).sort((a, b) => b.jv - a.jv || a.place - b.place).map(c => c.id);
  const jury = {
    finalists,
    votes: (J[vs] || []).filter(j => j.vote === 1).map(j => [j.castaway_id, j.finalist_id]),
  };
  const voteStr = finalists.map(f => jv[f] || 0).join('-');

  // ---- leaders (all tied names) --------------------------------------------
  const top = key => {
    const best = Math.max(0, ...castOut.map(c => c[key] || 0));
    return best ? { n: best, ids: castOut.filter(c => c[key] === best).map(c => c.id) } : null;
  };
  const leaders = { ii: top('ii'), va: top('va'), conf: top('conf'), idols: top('idols') };

  const seasonFile = { vs, limbo: limboName, cast: castOut, tribes, episodes: epOut, grid: { eps: gridEps, merge: mergeEp, rows: grid }, jury, leaders };
  const file = path.join(dir, vs + '.json');
  fs.writeFileSync(file, JSON.stringify(seasonFile));
  perSeasonBytes += fs.statSync(file).size;

  // ---- season list row -----------------------------------------------------
  const rated = regular.filter(e => e.imdb_rating != null);
  const watched = regular.filter(e => e.viewers != null);
  const finale = eps.find(e => e.episode_label === 'Finale');
  const winner = cast.find(c => c.winner);
  const ages = cast.map(c => c.age).filter(a => a != null);
  list.push({
    vs, n, name: niceName(s.season_name, n), loc: shortLoc(s.location), location: s.location,
    cast: cast.length, tribes: s.n_tribes,
    days: Math.max(...cast.map(c => c.day ?? 0)),
    finalists: finalists.length, jury: cast.filter(c => c.jury).length,
    winnerId: winner?.castaway_id ?? null, winnerGender: winner ? details.get(winner.castaway_id)?.gender ?? null : null,
    vote: voteStr,
    premiered: eps[0]?.episode_date ?? null, ended: finale?.episode_date ?? null,
    eps: regular.length,
    vPrem: M(eps[0]?.viewers), vFin: M(finale?.viewers), vAvg: watched.length ? M(mean(watched.map(e => e.viewers))) : null,
    imdb: rated.length ? round(mean(rated.map(e => e.imdb_rating)), 2) : null,
    imdbLo: rated.length ? Math.min(...rated.map(e => e.imdb_rating)) : null,
    imdbHi: rated.length ? Math.max(...rated.map(e => e.imdb_rating)) : null,
    idolsPlayed: idolPlays.length, advPlayed: plays.length - idolPlays.length,
    returnees: castOut.filter(c => c.prev > 0).length,
    age: ages.length ? round(mean(ages), 1) : null,
    // "Quit EoE" = left the Edge of Extinction after being voted out: already out of the game, so not a quit.
    quits: cast.filter(c => /Quit|Withdrew/.test(c.result || '') && !/Quit EoE/.test(c.result)).length,
    medevacs: cast.filter(c => /Medically evacuated/.test(c.result || '')).length,
  });
}

// ---- eras ------------------------------------------------------------------
const eras = ERAS.map(e => {
  const ss = list.filter(s => s.n >= e.from && s.n <= e.to);
  const pool = castaways.filter(c => ss.some(s => s.vs === c.version_season));
  const avg = (key, d = 1) => round(mean(ss.map(s => s[key]).filter(v => v != null)), d);
  return {
    key: e.key, name: e.name, from: e.from, to: Math.max(...ss.map(s => s.n)), seasons: ss.length,
    vAvg: avg('vAvg', 1), imdb: avg('imdb', 2), cast: avg('cast', 1), days: avg('days', 1),
    idolsPlayed: avg('idolsPlayed', 1), advPlayed: avg('advPlayed', 1),
    returnees: sum(ss.map(s => s.returnees)), players: sum(ss.map(s => s.cast)),
    age: round(mean(pool.map(c => c.age).filter(a => a != null)), 1),
    winnersF: ss.filter(s => s.winnerGender === 'Female').length, winnersM: ss.filter(s => s.winnerGender === 'Male').length,
    final3: ss.filter(s => s.finalists === 3).length,
    quits: sum(ss.map(s => s.quits)), medevacs: sum(ss.map(s => s.medevacs)),
  };
});

write('seasons.json', { updated: new Date().toISOString().slice(0, 10), seasons: list, eras });
console.log(`seasons/*.json: ${list.length} files, ${(perSeasonBytes / 1024).toFixed(0)} KB total`);
