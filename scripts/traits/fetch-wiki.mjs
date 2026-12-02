// Downloads every castaway's Survivor Wiki page (survivor.fandom.com, CC BY-SA) as wikitext into a working cache
// OUTSIDE the repo (never published; only our own ratings are committed). build-packets.mjs turns the cache into
// the reading packets. Run: node scripts/traits/fetch-wiki.mjs [--refetch]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ROOT } from '../lib.mjs';

export const CACHE = process.env.SURVIVOR_WIKI_CACHE || path.join(os.tmpdir(), 'claude', 'survivor-wiki');
const PAGES = path.join(CACHE, 'pages');
const API = 'https://survivor.fandom.com/api.php';
const UA = 'Mozilla/5.0 (survivor-stats research script)';
const refetch = process.argv.includes('--refetch');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const core = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'core.json'), 'utf8'));
fs.mkdirSync(PAGES, { recursive: true });

async function api(params) {
  const url = API + '?' + new URLSearchParams({ format: 'json', ...params });
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } });
      if (r.ok) return await r.json();
    } catch { /* retry */ }
    await sleep(1500 * (i + 1));
  }
  return null;
}
const wikitext = async title => (await api({ action: 'parse', page: title, prop: 'wikitext', redirects: '1' }))?.parse;

async function fetchPage(p) {
  const file = path.join(PAGES, p.id + '.json');
  if (!refetch && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const tries = [p.full, `${p.name} ${p.full.split(' ').slice(-1)[0]}`];
  let got = null;
  for (const t of [...new Set(tries)]) { got = await wikitext(t); if (got?.wikitext?.['*']?.includes('==Survivor==')) break; got = null; }
  if (!got) { // search fallback
    const s = await api({ action: 'query', list: 'search', srsearch: p.full, srlimit: '5' });
    for (const hit of s?.query?.search || []) {
      const g = await wikitext(hit.title);
      if (g?.wikitext?.['*']?.includes('==Survivor==')) { got = g; break; }
    }
  }
  const out = { id: p.id, full: p.full, title: got?.title || null, text: got?.wikitext?.['*'] || null };
  fs.writeFileSync(file, JSON.stringify(out));
  await sleep(120);
  return out;
}

const players = Object.values(core.players);
const missingPage = [];
const pages = {};
for (const [i, p] of players.entries()) {
  pages[p.id] = await fetchPage(p);
  if (!pages[p.id].text) missingPage.push(`${p.id} ${p.full}`);
  if (i % 50 === 0) console.log(`pages ${i}/${players.length}`);
}

console.log('No wiki page:', missingPage.length, missingPage.join('; '));
