import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const core = JSON.parse(fs.readFileSync(new URL('../data/core.json', import.meta.url)));

test('core: 51 US seasons, Borneo first, Richard Hatch won it', () => {
  assert.equal(core.seasons.length, 51);
  assert.equal(core.seasons[0].name, 'Borneo');
  assert.match(core.players[core.seasons[0].winnerId].full, /Richard Hatch/);
});

test('core: Aubry Bracco won season 50 (news, May 2026)', () => {
  const s50 = core.seasons.find(s => s.n === 50);
  assert.match(core.players[s50.winnerId].full, /Aubry Bracco/);
});

test('core: Season 51 is marked in progress', () => {
  assert.equal(core.seasons.find(s => s.n === 51).complete, false);
});
