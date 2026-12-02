// data/core.json: the season list and the player index every page uses for names and links.
import { raw, write } from './lib.mjs';

const summary = raw('season_summary');
// "Survivor: Borneo" -> "Borneo"; bare numbers ("Survivor 49") -> "Season 49".
const niceName = (full, n) => {
  const s = full.replace(/^Survivor:?\s*/, '').trim();
  return /^\d*$/.test(s) ? `Season ${n}` : s;
};
const castaways = raw('castaways');
const airDates = {};
for (const e of raw('episodes')) if (e.episode_date) (airDates[e.version_season] ||= []).push(e.episode_date);
for (const d of Object.values(airDates)) d.sort();
const details = new Map(raw('castaway_details', { allVersions: true }).map(d => [d.castaway_id, d]));
const palettes = {};
for (const p of raw('season_palettes')) (palettes[p.version_season] ||= []).push(p.palette);

// A season is "complete" when someone has the Sole Survivor result.
const winners = new Set(castaways.filter(c => c.winner).map(c => c.version_season));

const seasons = summary
  .map(s => ({
    vs: s.version_season, n: s.season, name: niceName(s.season_name, s.season),
    location: s.location, cast: s.n_cast, tribes: s.n_tribes, finalists: s.n_finalists, jury: s.n_jury,
    // season_summary.ended is off by one season for seasons 1–41 (measured 2026-12-01), so use the air dates.
    winnerId: s.winner_id, finalVote: s.final_vote, premiered: airDates[s.version_season]?.[0] ?? s.premiered, ended: airDates[s.version_season]?.at(-1) ?? s.ended,
    complete: winners.has(s.version_season), color: (palettes[s.version_season] || [])[0] || null,
  }))
  .sort((a, b) => a.n - b.n);

const players = {};
for (const c of castaways) {
  const d = details.get(c.castaway_id) || {};
  const p = (players[c.castaway_id] ||= {
    id: c.castaway_id, name: c.castaway, full: d.full_name || c.full_name, gender: d.gender || null,
    occupation: d.occupation || null, bipoc: d.bipoc ?? null, lgbt: d.lgbt ?? null, seasons: [],
  });
  p.seasons.push({
    vs: c.version_season, n: c.season, name: c.castaway, age: c.age, city: c.city, place: c.place,
    result: c.result, tribe: c.original_tribe, jury: c.jury, finalist: c.finalist, winner: c.winner, day: c.day,
  });
}
for (const p of Object.values(players)) p.seasons.sort((a, b) => a.n - b.n);

write('core.json', { version: 'US', updated: new Date().toISOString().slice(0, 10), seasons, players });
