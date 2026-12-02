// Builds the reading packets for the trait readers from the cached wiki pages (run fetch-wiki.mjs first).
// One packet per season per reader: packets/US01-A.json, US01-B.json (cast order shuffled differently per
// reader so order can't hint at who went home), plus "H" packets (first third of each account only) on a
// few seasons to measure hindsight. Also copies the rubric + checker into the cache for the readers.
// Run: node scripts/traits/build-packets.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { ROOT, HIDDEN_SEASONS } from '../lib.mjs';
import { RUBRIC_MD } from './rubric.mjs';

export const CACHE = process.env.SURVIVOR_WIKI_CACHE || path.join(os.tmpdir(), 'claude', 'survivor-wiki');
const PAGES = path.join(CACHE, 'pages'), PACKETS = path.join(CACHE, 'packets'), TOOLS = path.join(CACHE, 'tools');
const HEAD = 7000, TAIL = 5000;          // long accounts keep their start AND their endgame
const THIN = 400;                         // below this many characters an account is "thin"
const HINDSIGHT_SEASONS = ['US05', 'US15', 'US25', 'US35', 'US44'];
// The same accounts go in every packet so each reader's scores can be put on a common footing.
const ANCHORS = [['Richard Hatch', 'US01'], ['Sonja Christopher', 'US01'], ['Rupert Boneham', 'US07'],
  ['Cirie Fields', 'US12'], ['Oscar Lusth', 'US13'], ['Russell Hantz', 'US19']];
const HIDDEN_N = HIDDEN_SEASONS.map(v => Number(v.replace(/\D/g, '')));

const core = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'core.json'), 'utf8'));
for (const d of [PACKETS, TOOLS, path.join(CACHE, 'ratings')]) fs.mkdirSync(d, { recursive: true });
const here = path.dirname(fileURLToPath(import.meta.url));
for (const f of ['rubric.mjs', 'check-rating.mjs']) fs.copyFileSync(path.join(here, f), path.join(TOOLS, f));
fs.writeFileSync(path.join(CACHE, 'RUBRIC.md'), RUBRIC_MD);

/** Wikitext -> plain prose: drop tables, templates, files, refs, link markup. */
export function clean(w) {
  let s = w.replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/\{\|[\s\S]*?\|\}/g, '');
  // Recent episode pages are mostly confessional transcripts: {{Confessional|tribe|TEXT|Full Name|Short|image}}.
  // Keep those as `Name (confessional): "TEXT"`; every other template is dropped, innermost first.
  const conf = x => x.replace(/\{\{Confessional\|[^|{}]*\|([^{}]*?)\|([^|{}]*)\|([^|{}]*)(?:\|[^{}]*)?\}\}/gi,
    (m, text, full, short) => `\n${(short || full).trim()} (confessional): "${text.trim()}"\n`);
  for (let i = 0; i < 6; i++) { s = conf(s); s = s.replace(/\{\{(?!Confessional\|)[^{}]*\}\}/gi, ''); }
  s = s.replace(/\{\{[^{}]*\}\}/g, '');
  s = s.replace(/\[\[(?:File|Image|Category):[^\]]*\]\]/gi, '');
  s = s.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').replace(/\[\[([^\]]*)\]\]/g, '$1');
  s = s.replace(/\[https?:\S+\s([^\]]*)\]/g, '$1').replace(/<[^>]+>/g, '').replace(/'{2,}/g, '');
  return s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}
const norm = x => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/^survivor:?\s*/, '').replace(/[^a-z0-9]/g, '');

// Well-known players keep each season's story on a sub-page ("{{Main|Cirie Fields/Panama}}"): fetch and cache it.
const SUB = path.join(CACHE, 'subpages');
fs.mkdirSync(SUB, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let subFetched = 0;
async function subpage(title) {
  const file = path.join(SUB, title.replace(/[^A-Za-z0-9]+/g, '_') + '.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')).text;
  let text = null;
  for (let i = 0; i < 4 && text == null; i++) {
    try {
      const r = await fetch('https://survivor.fandom.com/api.php?' + new URLSearchParams({ format: 'json', action: 'parse', page: title, prop: 'wikitext', redirects: '1' }), { headers: { 'User-Agent': 'Mozilla/5.0 (survivor-stats research script)' } });
      if (r.ok) { const j = await r.json(); text = j.parse?.wikitext?.['*'] ?? ''; }
    } catch { /* retry */ }
    if (text == null) await sleep(1500 * (i + 1));
  }
  fs.writeFileSync(file, JSON.stringify({ title, text: text ?? '' }));
  subFetched++; await sleep(120);
  return text ?? '';
}
const isHiddenHeader = h => HIDDEN_N.some(n => new RegExp(`(^|\\D)${n}(\\D|$)`).test(h));
/** Sentences that mention a hidden season (or any later return) are removed. */
const scrub = s => s.split(/(?<=[.!?])\s+/).filter(x => !HIDDEN_N.some(n => new RegExp(`\\b(Survivor|[Ss]eason)\\s*${n}\\b|\\b${n}(st|nd|rd|th) season`).test(x))).join(' ');

/** The "===<season>===" block inside "==Survivor==". Returns null when it can't be told apart safely. */
export function seasonSection(w, season, nSeasons) {
  const surv = w.split(/^==\s*Survivor\s*==\s*$/m)[1]?.split(/^==[^=].*==\s*$/m)[0];
  if (surv == null) return null;
  const parts = surv.split(/^===\s*(.+?)\s*===\s*$/m); // [pre, h1, body1, h2, body2…]
  const want = norm(season.name);
  for (let i = 1; i < parts.length; i += 2) {
    if (isHiddenHeader(parts[i])) continue;
    const hd = norm(parts[i]);
    const numbered = new RegExp(`(^|\\D)${season.n}(\\D|$)`).test(parts[i]) && season.n >= 41;
    if (hd === want || numbered || (hd.length > 3 && want.length > 3 && (hd.includes(want) || want.includes(hd)))) return parts[i + 1];
  }
  // No sub-headers at all and only one season played: the whole section is that season.
  if (parts.length === 1 && nSeasons === 1) return surv;
  return null;
}
const trim = t => t.length <= HEAD + TAIL ? t : t.slice(0, HEAD) + '\n\n[… middle of the account left out for length …]\n\n' + t.slice(-TAIL);

function rng(seedStr) { // mulberry32 seeded from a string
  let h = 1779033703; for (const c of seedStr) h = Math.imul(h ^ c.charCodeAt(0), 3432918353), h = h << 13 | h >>> 19;
  return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const shuffle = (arr, seed) => { const r = rng(seed), a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const players = Object.values(core.players);
const page = id => { const f = path.join(PAGES, id + '.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { text: null }; };
const bySeason = vs => core.seasons.find(s => s.vs === vs);

async function account(p, season) {
  const pg = page(p.id), nVisible = p.seasons.length;
  if (!pg.text) return { text: '', profile: '', chars: 0, why: 'no wiki page' };
  const sec = seasonSection(pg.text, season, nVisible);
  if (sec == null) return { text: '', profile: '', chars: 0, why: 'season section not found' };
  let full = scrub(clean(sec));
  const main = sec.match(/\{\{Main\|([^}|]+\/[^}|]+)\}\}/i);
  if (main) {
    const sub = await subpage(main[1].trim());
    // Sub-pages are one season only; keep their prose, turn headers into plain lines, drop the voting tables.
    const subText = scrub(clean(sub.replace(/^=+\s*(.*?)\s*=+\s*$/gm, '$1:')));
    if (subText.length > full.length) full = subText;
  }
  full = full.replace(/^[A-Za-z ]+=\s*$/gm, '').replace(/\n{3,}/g, '\n\n').trim(); // leftover tab labels
  const first = p.seasons[0].vs === season.vs;
  const profile = first ? scrub(clean(pg.text.split(/^==\s*Profile\s*==\s*$/m)[1]?.split(/^==[^=].*==\s*$/m)[0] ?? '')).slice(0, 1200) : '';
  return { text: full, profile, chars: full.length };
}

const anchors = [];
for (const [full, vs] of ANCHORS) {
  const p = players.find(x => x.full === full) || players.find(x => x.full.includes(full.split(' ').slice(-1)[0]) && x.seasons.some(s => s.vs === vs));
  if (!p) throw new Error('anchor not found: ' + full);
  const a = await account(p, bySeason(vs));
  if (a.chars < 1500 && full !== 'Sonja Christopher') throw new Error(`anchor ${full} has only ${a.chars} chars`);
  const t = a.text.length <= 4000 ? a.text : a.text.slice(0, 2500) + '\n\n[… middle left out …]\n\n' + a.text.slice(-1500);
  anchors.push({ key: `${p.id}@${vs}`, name: p.seasons.find(s => s.vs === vs).name, season: bySeason(vs).name, text: t });
}
console.log('anchors:', anchors.map(a => `${a.key} ${a.name} ${a.text.length}`).join(' | '));

// Season-level text (fetch-episodes.mjs): Wikipedia's short summary of every episode, plus the Survivor Wiki
// episode "Story" where one was written. Long stories keep their start and their end (the Tribal Council).
const EP_HEAD = 6000, EP_TAIL = 3000;
function seasonEpisodes(vs) {
  const f = path.join(CACHE, 'episodes', vs + '.json');
  if (!fs.existsSync(f)) return [];
  const e = JSON.parse(fs.readFileSync(f, 'utf8'));
  const byN = new Map();
  e.wikipedia.forEach(w => byN.set(w.n, { ep: w.n, summary: scrub(clean(w.text)) }));
  for (const s of e.fandom) {
    let story = scrub(clean(s.story || '')).replace(/^[A-Za-z ]+=\s*$/gm, '').trim();
    if (story.length > EP_HEAD + EP_TAIL) story = story.slice(0, EP_HEAD) + '\n[… middle left out …]\n' + story.slice(-EP_TAIL);
    const cur = byN.get(s.ep) || { ep: s.ep };
    byN.set(s.ep, { ...cur, title: s.title, ...(story.length > 300 ? { story } : {}) });
  }
  return [...byN.values()].filter(x => x.summary || x.story).sort((a, b) => a.ep - b.ep);
}
// "Russell H." never appears in prose, so fall back to the first word of the name.
const count = (hay, needle) => { if (!needle) return 0; const n = hay.split(needle).length - 1; return n || hay.split(needle.split(' ')[0]).length - 1; };

// The readers read a Markdown copy with short lines (file-reading tools cut very long lines);
// the .json twin is what check-rating.mjs validates against.
const wrap = t => t.split('\n').map(line => { const out = []; let cur = ''; for (const w of line.split(' ')) { if (cur.length + w.length > 300) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; } out.push(cur); return out.join('\n'); }).join('\n');
function toMarkdown(p) {
  const L = [`# Reading packet ${p.vs}-${p.reader}: season "${p.name}"`, ''];
  if (p.note) L.push(`**${p.note}**`, '');
  L.push(`Castaways to rate (${p.castaways.length}), in this order: ${p.castaways.map(c => `${c.id} ${c.name}`).join(', ')}`, '');
  if (p.anchors.length) {
    L.push(`# PART 1: ANCHOR ACCOUNTS (${p.anchors.length}; other seasons; rate these first, under "anchors")`, '');
    for (const a of p.anchors) L.push(`## Anchor key ${a.key}: ${a.name}, season "${a.season}"`, '', wrap(a.text), '');
  }
  L.push(`# PART 2: THE SEASON, EPISODE BY EPISODE (${p.episodes.length} episodes with text)`, '');
  for (const e of p.episodes) {
    L.push(`## Episode ${e.ep}${e.title ? `: ${e.title}` : ''}`, '');
    if (e.summary) L.push('Summary: ' + wrap(e.summary), '');
    if (e.story) L.push('Story:', wrap(e.story), '');
  }
  L.push(`# PART 3: EACH CASTAWAY'S OWN ACCOUNT (${p.castaways.length})`, '');
  for (const c of p.castaways) {
    L.push(`## Castaway id ${c.id}: ${c.name} (${c.full}), age ${c.age ?? '?'}, ${c.returning ? 'returning player' : 'first time playing'}${c.thin ? ', THIN (very little text anywhere)' : ''}`, '');
    if (c.profile) L.push('Pre-season profile: ' + wrap(c.profile), '');
    L.push(c.text ? 'Account of this season:\n' + wrap(c.text) : '(No account of their own. Use the episode text only.)', '');
  }
  return L.join('\n');
}

let missing = [], truncated = 0, thinTotal = 0, total = 0;
const stats = {};
for (const season of core.seasons) {
  const episodes = seasonEpisodes(season.vs);
  const epText = episodes.map(e => (e.summary || '') + ' ' + (e.story || '')).join(' ');
  const cast = [];
  for (const p of players.filter(p => p.seasons.some(s => s.vs === season.vs))) {
    const ps = p.seasons.find(s => s.vs === season.vs), a = await account(p, season);
    if (a.why) missing.push(`${season.vs} ${p.full} (${a.why})`);
    if (a.text.length > HEAD + TAIL) truncated++;
    // Evidence volume: the castaway's own account plus how often the episode texts name them.
    const mentions = count(epText, ps.name);
    cast.push({ id: p.id, name: ps.name, full: p.full, age: ps.age, returning: p.seasons[0].vs !== season.vs,
      chars: a.chars, mentions, thin: a.chars < THIN && mentions < 8, profile: a.profile, _full: a.text });
  }
  total += cast.length; thinTotal += cast.filter(c => c.thin).length;
  stats[season.vs] = Object.fromEntries(cast.map(c => [c.id, [c.chars, c.mentions]]));
  const readers = ['A', 'B', ...(HINDSIGHT_SEASONS.includes(season.vs) ? ['H'] : [])];
  for (const reader of readers) {
    const early = reader === 'H' ? episodes.slice(0, Math.ceil(episodes.length / 3)) : episodes;
    const earlyText = early.map(e => (e.summary || '') + ' ' + (e.story || '')).join(' ');
    const castaways = shuffle(cast, season.vs + reader).map(({ _full, ...c }) => {
      if (reader !== 'H') return { ...c, text: trim(_full) };
      const third = _full.slice(0, Math.ceil(_full.length / 3)), m = count(earlyText, c.name);
      return { ...c, chars: third.length, mentions: m, thin: third.length < THIN && m < 8, profile: '', text: third };
    });
    const packet = { vs: season.vs, n: season.n, name: season.name, reader,
      note: reader === 'H' ? 'This packet stops about a third of the way through the season on purpose. Score only what is shown.' : undefined,
      anchors: reader === 'H' ? [] : shuffle(anchors, 'anchor' + season.vs + reader), castaways, episodes: early };
    fs.writeFileSync(path.join(PACKETS, `${season.vs}-${reader}.json`), JSON.stringify(packet, null, 1));
    fs.writeFileSync(path.join(PACKETS, `${season.vs}-${reader}.md`), toMarkdown(packet));
  }
  const accK = Math.round(cast.reduce((s, c) => s + Math.min(c._full.length, HEAD + TAIL), 0) / 1000);
  console.log(`${season.vs} ${season.name}: ${cast.length} castaways, accounts ${accK}k + episodes ${Math.round(epText.length / 1000)}k chars (${episodes.filter(e => e.story).length} stories, ${episodes.filter(e => e.summary).length} summaries), thin ${cast.filter(c => c.thin).length}`);
}
fs.writeFileSync(path.join(CACHE, 'chars.json'), JSON.stringify(stats));
console.log(`\n${total} castaway-seasons; thin ${thinTotal}; cut to head+tail ${truncated}`);
console.log(`sub-pages fetched this run: ${subFetched}`);
console.log(`No usable account (${missing.length}): ${missing.join('; ')}`);
