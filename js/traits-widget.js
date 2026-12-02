// Rated traits panels for the player page and the season page (data/traits.json).
// playerTraits(id) / seasonTraits(vs) resolve to a Node, or null when there is no rating (the page then shows nothing).
// Pure helpers (castRank, percentile, appearances, castAverage) are exported for tests/traits-widget.test.mjs.
import { h, loadJSON, core, fmt, help, table, playerLink, seasonLink } from './ui.js';

const Q = new URL(import.meta.url).search;
let cssReady = null;
function ensureCss() {
  cssReady ||= new Promise(done => {
    const link = h('link', { rel: 'stylesheet', href: 'css/traits-widget.css' + Q });
    link.onload = link.onerror = done;
    document.head.append(link);
    setTimeout(done, 3000);
  });
  return cssReady;
}

// ---------- pure helpers ----------
export const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

/** Rank of scores[i] among the non-null scores (1 = highest; ties share a rank). null if scores[i] is null. */
export function castRank(scores, i) {
  const me = scores[i];
  if (me == null) return null;
  const rated = scores.filter(v => v != null);
  return { rank: 1 + rated.filter(v => v > me).length, tied: rated.filter(v => v === me).length, n: rated.length };
}

/** Share of rated castmates scored below scores[i] (ties count half), 0-1. null if unscored or alone. */
export function percentile(scores, i) {
  const me = scores[i];
  if (me == null) return null;
  const others = scores.filter((v, k) => k !== i && v != null);
  if (!others.length) return null;
  return (others.filter(v => v < me).length + 0.5 * others.filter(v => v === me).length) / others.length;
}

/** A player's rated appearances, in season order (seasonN: vs -> season number). */
export const appearances = (rows, id, seasonN) => rows.filter(r => r.id === id).sort((a, b) => seasonN[a.vs] - seasonN[b.vs]);

/** Mean of trait k over rows that have a score, and how many had one. */
export function castAverage(rows, k) {
  const v = rows.map(r => r.s[k]).filter(x => x != null);
  return v.length ? { avg: v.reduce((a, b) => a + b, 0) / v.length, n: v.length } : null;
}

// ---------- data ----------
let indexP = null;
function index() {
  indexP ||= Promise.all([loadJSON('data/traits.json'), core()]).then(([t, c]) => {
    const bySeason = {};
    for (const r of t.rows) (bySeason[r.vs] ||= []).push(r);
    const seasonN = Object.fromEntries(c.seasons.map(s => [s.vs, s.n]));
    return { t, c, bySeason, seasonN };
  });
  return indexP;
}

const WHY = 'Two independent AI readers scored behaviour on the show, 1–5, from written accounts of the season. Opinion, not measurement.';
const title = (why) => h('h2.tw-h', 'Rated traits', help(why), h('a.tw-how', { href: '#/traits/method' }, 'How it was rated'));

// ---------- player page ----------
export async function playerTraits(id) {
  const [{ t, c, bySeason, seasonN }] = await Promise.all([index(), ensureCss()]);
  const apps = appearances(t.rows, id, seasonN);
  if (!apps.length) return null;
  const many = apps.length > 1, tight = apps.length > 2;
  const nOf = vs => c.seasons.find(s => s.vs === vs)?.n;

  const cell = (r, k) => {
    const v = r.s[k];
    if (v == null) return h('td.tw-gap', { title: 'Not enough shown to rate' }, h('span.tw-bar.none'), many ? h('span.tw-dash', '–') : h('span.tw-rk', 'not enough shown'));
    const cast = bySeason[r.vs], i = cast.indexOf(r);
    const rk = castRank(cast.map(x => x.s[k]), i), p = percentile(cast.map(x => x.s[k]), i);
    const rankTxt = `${rk.tied > 1 ? 'T-' : ''}${ordinal(rk.rank)}${tight ? '/' : ' of '}${rk.n}`;
    const shift = r.shift?.[t.traits[k].key];
    const tip = `${fmt(v, 1)} of 5, ${r.e[k] === 1 ? 'one incident' : 'repeated'}; ${ordinal(rk.rank)} of ${rk.n} rated castmates` + (p == null ? '' : ` (above ${Math.round(p * 100)}%)`);
    return h('td' + (r.e[k] === 1 ? '.tw-one' : ''), { title: tip },
      h('span.tw-bar', h('i', { style: `width:${v / 5 * 100}%` })),
      h('b', fmt(v, 1)),
      shift ? h('span.tw-shift', { title: shift > 0 ? 'Rose after the merge' : 'Fell after the merge' }, shift > 0 ? '▲' : '▼') : null,
      h('span.tw-rk', rankTxt));
  };
  const tbl = h('table.tw-p' + (tight ? '.tight' : ''),
    many ? h('thead', h('tr', h('th'), apps.map(r => h('th', seasonLink(r.vs, `S${nOf(r.vs)}`))))) : null,
    h('tbody', t.traits.map((tr, k) => h('tr', h('th', tr.label), apps.map(r => cell(r, k))))));
  const anyShift = apps.some(r => r.shift);
  return h('section.tw.tw-player' + (tight ? '.tight' : '') + (apps.length > 3 ? '.many' : ''),
    title(WHY + ' Ranks compare castmates.'),
    h('div.tw-scroll', tbl),
    h('div.tw-key', h('span', h('span.tw-bar.none'), h('span.tw-dash', '–'), ' not enough shown'),
      h('span.tw-one', h('span.tw-bar', h('i', { style: 'width:60%' })), h('b.tw-dash', '3.0'), ' one incident'),
      anyShift ? h('span', '▲▼ after the merge') : null));
}

// ---------- season page ----------
const shade = v => `rgba(47, 163, 154, ${(0.14 + 0.76 * (v - 1) / 4).toFixed(2)})`; // one hue (--accent2), darker = higher

export async function seasonTraits(vs) {
  const [{ t, c, bySeason }] = await Promise.all([index(), ensureCss()]);
  const rated = bySeason[vs];
  if (!rated?.length) return null;
  const byId = Object.fromEntries(rated.map(r => [r.id, r]));
  // Whole cast in finish order, from core.json; anyone without a rating row shows as blanks.
  const cast = Object.entries(c.players).flatMap(([id, p]) => p.seasons.filter(s => s.vs === vs).map(s => ({ id, name: s.name || p.name, place: s.place })))
    .sort((a, b) => a.place - b.place);
  const rows = cast.map(p => {
    const r = byId[p.id], o = { ...p };
    t.traits.forEach((tr, k) => { o['t' + k] = r ? r.s[k] : null; });
    return o;
  });
  const sq = v => (v == null ? h('span.tw-sq.none', { title: 'Not enough shown' }, '·') : h('span.tw-sq', { style: `background:${shade(v)}` }, fmt(v, 1)));
  const cols = [
    { key: 'place', label: '#', num: true },
    { key: 'name', label: 'Castaway', sortVal: p => p.place, cell: p => playerLink(p.id, p.name) },
    ...t.traits.map((tr, k) => ({ key: 't' + k, label: h('span.tw-rot', { title: tr.label }, tr.label), num: true, cell: p => sq(p['t' + k]) })),
  ];
  const grid = table(cols, rows, { sort: 'place', asc: true });
  grid.classList.add('tw-grid');
  grid.append(h('tfoot', h('tr', h('td'), h('td', 'Cast average'), t.traits.map((tr, k) => {
    const a = castAverage(rated, k);
    return h('td.num', { title: a ? `${a.n} of ${cast.length} rated` : 'No one rated' }, a ? sq(Math.round(a.avg * 10) / 10) : sq(null));
  }))));
  return h('section.panel.tw.tw-season',
    title(WHY + ' Tap a trait to sort.'),
    h('div.tw-scroll', grid),
    h('div.tw-key', h('span', h('span.tw-sq', { style: `background:${shade(1)}` }, '1'), '→', h('span.tw-sq', { style: `background:${shade(5)}` }, '5'), ' more of it'),
      h('span', h('span.tw-sq.none', '·'), ' not enough shown')));
}
