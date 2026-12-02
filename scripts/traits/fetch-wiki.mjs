// Builds the reading packets the trait raters use: for every castaway-season (US 1–50), the prose of that
// season's section on the castaway's Survivor Wiki page (survivor.fandom.com, CC BY-SA), tables and markup removed.
// The wiki text is a working cache OUTSIDE the repo (never published); only our own ratings are committed.
// Run: node scripts/traits/fetch-wiki.mjs [--refetch]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ROOT } from '../lib.mjs';

export const CACHE = process.env.SURVIVOR_WIKI_CACHE || path.join(os.tmpdir(), 'claude', 'survivor-wiki');
const PAGES = path.join(CACHE, 'pages'), PACKETS = path.join(CACHE, 'packets');
const API = 'https://survivor.fandom.com/api.php';
const UA = 'Mozilla/5.0 (survivor-stats research script)';
const MAX_CHARS = 9000; // per castaway-season, keeps a 20-person season near 45k tokens
const refetch = process.argv.includes('--refetch');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const core = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'core.json'), 'utf8'));
fs.mkdirSync(PAGES, { recursive: true }); fs.mkdirSync(PACKETS, { recursive: true });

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

/** Wikitext -> plain prose: drop tables, templates, files, refs, link markup. */
export function clean(w) {
  let s = w.replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/\{\|[\s\S]*?\|\}/g, '');                       // tables (voting history)
  for (let i = 0; i < 6; i++) s = s.replace(/\{\{[^{}]*\}\}/g, ''); // templates, innermost first
  s = s.replace(/\[\[(?:File|Image|Category):[^\]]*\]\]/gi, '');
  s = s.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').replace(/\[\[([^\]]*)\]\]/g, '$1');
  s = s.replace(/\[https?:\S+\s([^\]]*)\]/g, '$1').replace(/<[^>]+>/g, '').replace(/'{2,}/g, '');
  return s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

/** The "===<season>===" block inside "==Survivor==" (falls back to the whole Survivor section). */
export function seasonSection(w, season) {
  const surv = w.split(/^==\s*Survivor\s*==\s*$/m)[1]?.split(/^==[^=].*==\s*$/m)[0] ?? '';
  const parts = surv.split(/^===\s*(.+?)\s*===\s*$/m); // [pre, h1, body1, h2, body2…]
  const norm = x => x.toLowerCase().replace(/^survivor:?\s*/, '').replace(/[^a-z0-9]/g, '');
  const want = [norm(season.name), 'survivor' + season.n, String(season.n), norm(`${season.n}${season.name}`)];
  for (let i = 1; i < parts.length; i += 2) {
    const hd = norm(parts[i]), hdRaw = parts[i].toLowerCase().replace(/[^a-z0-9]/g, '');
    if (want.includes(hd) || hdRaw === 'survivor' + season.n || hd.startsWith(String(season.n)) && season.n >= 41 || (hd.length > 3 && (hd.includes(want[0]) || want[0].includes(hd))))
      return { text: parts[i + 1], matched: true };
  }
  return { text: surv, matched: parts.length <= 1 }; // single-season players often have no sub-header
}

const players = Object.values(core.players);
let missingPage = [], unmatched = [];
const pages = {};
for (const [i, p] of players.entries()) {
  pages[p.id] = await fetchPage(p);
  if (!pages[p.id].text) missingPage.push(`${p.id} ${p.full}`);
  if (i % 50 === 0) console.log(`pages ${i}/${players.length}`);
}

for (const season of core.seasons) {
  const cast = players.filter(p => p.seasons.some(s => s.vs === season.vs));
  const packet = { vs: season.vs, n: season.n, name: season.name, castaways: [] };
  for (const p of cast) {
    const ps = p.seasons.find(s => s.vs === season.vs), pg = pages[p.id];
    let text = '', profile = '';
    if (pg.text) {
      const sec = seasonSection(pg.text, season);
      if (!sec.matched && p.seasons.length > 1) unmatched.push(`${season.vs} ${p.full} (${pg.title})`);
      text = clean(sec.text).slice(0, MAX_CHARS);
      // Pre-season self-description (less hindsight than the narrative) for first-time appearances.
      if (p.seasons[0].vs === season.vs) profile = clean(pg.text.split(/^==\s*Profile\s*==\s*$/m)[1]?.split(/^==[^=].*==\s*$/m)[0] ?? '').slice(0, 1500);
    }
    packet.castaways.push({ id: p.id, name: ps.name, full: p.full, age: ps.age, tribe: ps.tribe, returning: p.seasons[0].vs !== season.vs, profile, text });
  }
  fs.writeFileSync(path.join(PACKETS, season.vs + '.json'), JSON.stringify(packet, null, 1));
  const thin = packet.castaways.filter(c => c.text.length < 400).length;
  console.log(`${season.vs} ${season.name}: ${cast.length} castaways, ${Math.round(JSON.stringify(packet).length / 1000)}k chars, thin ${thin}`);
}
console.log('\nNo wiki page:', missingPage.length, missingPage.join('; '));
console.log('Season section not matched (whole Survivor section used):', unmatched.length, unmatched.slice(0, 40).join('; '));
