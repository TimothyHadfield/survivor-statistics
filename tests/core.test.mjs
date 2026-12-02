import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const core = JSON.parse(fs.readFileSync(new URL('../data/core.json', import.meta.url)));

test('core: 50 US seasons, Borneo first, Richard Hatch won it', () => {
  assert.equal(core.seasons.length, 50);
  assert.equal(core.seasons[0].name, 'Borneo');
  assert.match(core.players[core.seasons[0].winnerId].full, /Richard Hatch/);
});

test('core: Aubry Bracco won season 50 (news, May 2026)', () => {
  const s50 = core.seasons.find(s => s.n === 50);
  assert.match(core.players[s50.winnerId].full, /Aubry Bracco/);
});

test('core: Borneo aired 2000-05-31 to 2000-08-23 (the dataset\'s own "ended" column is a season off)', () => {
  assert.equal(core.seasons[0].premiered, '2000-05-31');
  assert.equal(core.seasons[0].ended, '2000-08-23');
});

// NO SPOILERS: Tim, 2026-12-01: "don't include any data on season 51, because it's currently going".
// Scans every JSON file under data/ (raw included) for anything from the airing season.
test('no spoilers: nothing from season 51 anywhere under data/', () => {
  const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
  const bad = [];
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.json')) {
        const text = fs.readFileSync(p, 'utf8');
        if (/US51\b/.test(text)) bad.push(`${p}: mentions US51`);
        // Season 51's new players are US0752 and up.
        const ids = text.match(/US0(7[5-9]\d|[89]\d\d)\b/g) || [];
        const late = ids.filter(id => Number(id.slice(2)) > 751);
        if (late.length) bad.push(`${p}: season-51 player id ${late[0]}`);
      }
    }
  };
  walk(dataDir);
  assert.deepEqual(bad, []);
  assert.ok(!core.seasons.some(s => s.n >= 51));
});
