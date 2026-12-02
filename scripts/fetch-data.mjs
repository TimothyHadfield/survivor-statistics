// Downloads the survivoR dataset (MIT, Daniel Oehm, github.com/doehm/survivoR) into data/raw/,
// with hidden (airing) seasons stripped out so no spoilers are ever stored (see HIDDEN_SEASONS in lib.mjs).
// Run: node scripts/fetch-data.mjs            (download + strip)
//      node scripts/fetch-data.mjs --local    (re-strip the files already in data/raw, no download)
// then: node scripts/derive-all.mjs
import fs from 'node:fs';
import path from 'node:path';
import { RAW, isHidden } from './lib.mjs';

const BASE = 'https://raw.githubusercontent.com/doehm/survivoR/master/dev/json/';
const FILES = ['advantage_details', 'advantage_movement', 'boot_mapping', 'boot_order', 'castaway_details',
  'castaway_scores', 'castaways', 'challenge_description', 'challenge_results', 'challenge_summary',
  'confessionals', 'episodes', 'journeys', 'jury_votes', 'season_palettes', 'season_summary',
  'tribe_colours', 'tribe_mapping', 'viewers', 'vote_history'];
const local = process.argv.includes('--local');

fs.mkdirSync(RAW, { recursive: true });
for (const f of FILES) {
  const file = path.join(RAW, f + '.json');
  let text;
  if (local) text = fs.readFileSync(file, 'utf8');
  else {
    const res = await fetch(BASE + f + '.json');
    if (!res.ok) throw new Error(`${f}: HTTP ${res.status}`);
    text = await res.text();
  }
  const rows = JSON.parse(text); // refuse to save a broken file
  const kept = rows.filter(r => !isHidden(r));
  fs.writeFileSync(file, JSON.stringify(kept));
  console.log(f, `${kept.length} rows (${rows.length - kept.length} hidden-season rows dropped)`);
}
