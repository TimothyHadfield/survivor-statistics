// Shared helpers for the derive-*.mjs scripts. Read-only: each page builder writes its own derive script.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const RAW = path.join(ROOT, 'data', 'raw');
export const OUT = path.join(ROOT, 'data');

// First pass covers the US show only (AU/NZ/SA/UK rows exist in raw and can be added later).
export const VERSION = 'US';

// NO SPOILERS (Tim, 2026-12-01: "don't include any data on season 51, because it's currently going
// and we don't want spoilers"). Seasons listed here are stripped from data/raw at fetch time AND
// filtered again here, so nothing about them can reach the site. Move a season out of this list
// only after its finale has aired and Tim says so.
export const HIDDEN_SEASONS = ['US51'];
// Highest castaway id that belongs to a visible season (season 51's new players are US0752+).
export const LAST_VISIBLE_US_ID = 751;

/** True for a row that belongs to a hidden (airing) season or to a player seen only there. */
export function isHidden(row) {
  if (row.version_season && HIDDEN_SEASONS.includes(row.version_season)) return true;
  if (!row.version_season && typeof row.castaway_id === 'string' && /^US\d+$/.test(row.castaway_id)
    && Number(row.castaway_id.slice(2)) > LAST_VISIBLE_US_ID) return true;
  return false;
}

const cache = new Map();
/** Raw survivoR table, filtered to the US version when the table has a version column. Hidden seasons never appear. */
export function raw(name, { allVersions = false } = {}) {
  const key = name + allVersions;
  if (!cache.has(key)) {
    const rows = JSON.parse(fs.readFileSync(path.join(RAW, name + '.json'), 'utf8')).filter(r => !isHidden(r));
    cache.set(key, allVersions ? rows : rows.filter(r => r.version === undefined || r.version === VERSION));
  }
  return cache.get(key);
}

/** Write a compact JSON file into data/ and print its size. */
export function write(name, obj) {
  const file = path.join(OUT, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(obj));
  console.log(`${name}: ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
}

export const round = (x, d = 3) => (x == null || Number.isNaN(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
export const groupBy = (rows, f) => rows.reduce((m, r) => { const k = f(r); (m[k] ||= []).push(r); return m; }, {});
