// Second text source for the trait readers, because the Survivor Wiki's castaway pages are empty for many
// recent players: per season, (1) Wikipedia's episode summaries (short, present for every season) and
// (2) the Survivor Wiki episode page "Story" sections (long where written, patchy).
// Cached OUTSIDE the repo (episodes/US01.json). Run: node scripts/traits/fetch-episodes.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ROOT, raw } from '../lib.mjs';

const CACHE = process.env.SURVIVOR_WIKI_CACHE || path.join(os.tmpdir(), 'claude', 'survivor-wiki');
const OUT = path.join(CACHE, 'episodes');
fs.mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (survivor-stats research script)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const core = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'core.json'), 'utf8'));
const episodes = raw('episodes');       // hidden seasons already removed
const seasonNames = Object.fromEntries(raw('season_summary').map(s => [s.version_season, s.season_name]));

async function wikitext(api, title) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(api + '?' + new URLSearchParams({ format: 'json', action: 'parse', page: title, prop: 'wikitext', redirects: '1' }), { headers: { 'User-Agent': UA } });
      if (r.ok) { const j = await r.json(); return j.parse?.wikitext?.['*'] ?? null; }
    } catch { /* retry */ }
    await sleep(1200 * (i + 1));
  }
  return null;
}

async function wikipediaSummaries(season) {
  const full = seasonNames[season.vs];
  const tries = [...new Set([full, `Survivor: ${season.name}`, `Survivor ${season.n}`, `Survivor ${season.n}: ${season.name}`, `${full} (American season)`])];
  for (const t of tries) {
    const w = await wikitext('https://en.wikipedia.org/w/api.php', t);
    if (!w || !/ShortSummary/.test(w)) continue;
    const out = [];
    for (const block of w.split(/\{\{(?:#invoke:)?Episode list/i).slice(1)) {
      const num = block.match(/\|\s*EpisodeNumber2?\s*=\s*(\d+)/)?.[1];
      const title = block.match(/\|\s*Title\s*=\s*([^\n|]*)/)?.[1]?.trim();
      const sum = block.match(/\|\s*ShortSummary\s*=\s*([\s\S]*?)(?=\n\s*\|\s*[A-Za-z_0-9]+\s*=|\n\s*\}\})/)?.[1];
      if (sum && sum.trim().length > 80) out.push({ n: Number(num) || out.length + 1, title, text: sum.trim() });
    }
    if (out.length >= 5) return { page: t, eps: out };
  }
  return { page: null, eps: [] };
}

async function pool(items, n, fn) { const res = Array(items.length); let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; res[k] = await fn(items[k]); await sleep(100); } })); return res; }

let wpMissing = [], storyCount = 0, storyThin = 0;
for (const season of core.seasons) {
  const file = path.join(OUT, season.vs + '.json');
  if (fs.existsSync(file)) { // already cached: only fill in Wikipedia summaries if they are missing
    const old = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!old.wikipedia.length) {
      const wp = await wikipediaSummaries(season);
      if (!wp.eps.length) wpMissing.push(season.vs);
      fs.writeFileSync(file, JSON.stringify({ ...old, wikipediaPage: wp.page, wikipedia: wp.eps }));
      console.log(`${season.vs}: wikipedia ${wp.eps.length} summaries (${wp.page}), ${Math.round(wp.eps.reduce((a, e) => a + e.text.length, 0) / 1000)}k chars`);
      await sleep(150);
    }
    continue;
  }
  const eps = episodes.filter(e => e.version_season === season.vs).sort((a, b) => a.episode - b.episode);
  const castNames = Object.values(core.players).flatMap(p => p.seasons.filter(s => s.vs === season.vs).map(s => s.name));
  const wp = await wikipediaSummaries(season);
  if (!wp.eps.length) wpMissing.push(season.vs);
  const stories = await pool(eps, 4, async e => {
    const w = e.episode_title ? await wikitext('https://survivor.fandom.com/api.php', e.episode_title) : null;
    let story = w ? (w.split(/^==\s*Story\s*==\s*$/m)[1] || '').split(/^==[^=].*==\s*$/m)[0] : '';
    // Guard against a same-named page from another season or show: it must mention this cast.
    const hits = castNames.filter(n => story.includes(n)).length;
    if (hits < Math.min(4, castNames.length)) story = '';
    return { ep: e.episode, title: e.episode_title, label: e.episode_label, story };
  });
  storyCount += stories.filter(s => s.story.length > 2000).length; storyThin += stories.filter(s => s.story.length <= 2000).length;
  fs.writeFileSync(file, JSON.stringify({ vs: season.vs, wikipediaPage: wp.page, wikipedia: wp.eps, fandom: stories }));
  console.log(`${season.vs} ${season.name}: wikipedia ${wp.eps.length} summaries (${wp.page}); wiki stories ${stories.filter(s => s.story.length > 2000).length}/${stories.length} (${Math.round(stories.reduce((a, s) => a + s.story.length, 0) / 1000)}k chars)`);
}
console.log(`\nwiki episode stories: ${storyCount} written, ${storyThin} empty/short. Seasons without Wikipedia summaries: ${wpMissing.join(', ') || 'none'}`);
