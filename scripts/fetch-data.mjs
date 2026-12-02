// Downloads the survivoR dataset (MIT, Daniel Oehm, github.com/doehm/survivoR) into data/raw/.
// Run: node scripts/fetch-data.mjs   then every derive script: node scripts/derive-all.mjs
import fs from 'node:fs';
import path from 'node:path';
import { RAW } from './lib.mjs';

const BASE = 'https://raw.githubusercontent.com/doehm/survivoR/master/dev/json/';
const FILES = ['advantage_details', 'advantage_movement', 'boot_mapping', 'boot_order', 'castaway_details',
  'castaway_scores', 'castaways', 'challenge_description', 'challenge_results', 'challenge_summary',
  'confessionals', 'episodes', 'journeys', 'jury_votes', 'season_palettes', 'season_summary',
  'tribe_colours', 'tribe_mapping', 'viewers', 'vote_history'];

fs.mkdirSync(RAW, { recursive: true });
for (const f of FILES) {
  const res = await fetch(BASE + f + '.json');
  if (!res.ok) throw new Error(`${f}: HTTP ${res.status}`);
  const text = await res.text();
  JSON.parse(text); // refuse to save a broken file
  fs.writeFileSync(path.join(RAW, f + '.json'), text);
  console.log(f, (text.length / 1024).toFixed(0), 'KB');
}
