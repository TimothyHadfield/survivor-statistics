// #/seasons — every season in one sortable table, plus "Over time" charts and an era comparison.
// Data: data/seasons.json (scripts/derive-seasons.mjs). Definitions: docs/seasons-notes.md.
import { h, core, loadJSON, fmt, pct, table, panel, help, lineChart, playerLink, seasonLink, seasonHref, scaleColor } from '../ui.js';

const Q = new URL(import.meta.url).search; // same ?v= as the router gave this module

/** Add css/seasons.css once and wait for it, so the page never flashes unstyled. */
let cssReady;
export function ensureCss() {
  cssReady ||= new Promise(done => {
    const link = h('link', { rel: 'stylesheet', href: 'css/seasons.css' + Q });
    link.onload = link.onerror = done;
    document.head.append(link);
    setTimeout(done, 3000);
  });
  return cssReady;
}

export const seasonsData = () => loadJSON('data/seasons.json');
export const vote = v => (v ? v.replace(/-/g, '–') : '–');
export const imdbColor = v => scaleColor(v, 6.5, 8.5);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2019-02-20" -> "Feb 20" (or "Feb 20, 2019"). */
export const day = (iso, year = false) => {
  if (!iso) return '–';
  const [y, m, d] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}${year ? ', ' + y : ''}`;
};

const TABS = [['list', 'List'], ['time', 'Over time'], ['eras', 'Eras']];
const state = { sort: 'n', asc: false }; // survives leaving the page and coming Back

const COLOR = { a: 'var(--accent)', b: 'var(--accent2)', c: 'var(--muted)' };
const legend = items => h('div.sz-legend', items.map(([c, t]) => h('span', h('i.sz-dot', { style: `background:${c}` }), t)));

export async function render(el, params) {
  const [c, data] = await Promise.all([core(), seasonsData(), ensureCss()]);
  const names = id => c.players[id]?.full || c.players[id]?.name || id;
  const rows = data.seasons;
  let tab = TABS.some(t => t[0] === params[0]) ? params[0] : 'list';

  const body = h('div');
  const seg = h('div.seg', TABS.map(([key, label]) => h('button', {
    'data-k': key,
    onclick: () => {
      if (tab === key) return;
      tab = key;
      history.replaceState(null, '', key === 'list' ? '#/seasons' : '#/seasons/' + key); // Back returns to this view
      draw();
    },
  }, label)));
  const root = h('div.sz', h('div.bar', h('h1', { style: 'margin:0' }, 'Seasons'), seg), body);
  el.append(root);

  function draw() {
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === tab));
    root.classList.toggle('sz-full', tab === 'list'); // the list fills the screen and scrolls inside its panel
    body.innerHTML = '';
    body.append(tab === 'time' ? overTime(rows, names) : tab === 'eras' ? eras(data.eras) : list(rows, names));
  }
  draw();
}

// ---------------------------------------------------------------- List
function list(rows, names) {
  const t = table([
    { key: 'n', label: '#', num: true },
    { key: 'name', label: 'Season', cell: r => h('a.sz-ell', { href: seasonHref(r.vs), title: r.name }, r.name) },
    { key: 'winner', label: 'Winner', sortVal: r => names(r.winnerId), cell: r => playerLink(r.winnerId, names(r.winnerId)) },
    { key: 'vote', label: 'Vote', help: 'Final jury vote, winner first. A third number is the third finalist.', fmt: vote },
    { key: 'loc', label: 'Where', cell: r => h('span', { title: r.location }, r.loc) },
    { key: 'cast', label: 'Cast', num: true },
    { key: 'days', label: 'Days', num: true },
    { key: 'vAvg', label: 'Viewers', num: true, fmt: v => (v == null ? '–' : fmt(v, 1) + 'M'), help: 'Average live US viewers per episode, in millions. Reunions and recaps are left out.' },
    { key: 'imdb', label: 'IMDb', num: true, fmt: v => fmt(v, 1), color: imdbColor, help: 'Average of IMDb users’ ratings of each episode. A rough guide to how fans liked it.' },
  ], rows, { sort: state.sort, asc: state.asc });
  // Remember the sort (the shared table keeps it private): read it back from the header after each click.
  t.addEventListener('click', () => {
    const th = t.querySelector('th.sorted');
    if (!th) return;
    const cols = ['n', 'name', 'winner', 'vote', 'loc', 'cast', 'days', 'vAvg', 'imdb'];
    state.sort = cols[[...th.parentNode.children].indexOf(th)];
    state.asc = th.classList.contains('asc');
  });
  return h('section.panel.sz-listpanel', h('div.scroll.sz-fill', t));
}

// ---------------------------------------------------------------- Over time
function overTime(rows, names) {
  const pts = (key, label = v => fmt(v, 1)) => rows.filter(r => r[key] != null)
    .map(r => ({ x: r.n, y: r[key], label: `S${r.n} ${r.name}: ${label(r[key])}` }));
  const chart = (series, opts) => lineChart(series, { width: 360, height: 190, xLabel: 'season', ...opts });
  const best = (key, dir = 1) => rows.filter(r => r[key] != null).reduce((a, b) => ((b[key] - a[key]) * dir > 0 ? b : a));
  const big = (value, note) => h('div.sz-big', value, h('small', note));

  const peak = best('vFin'), low = best('vAvg', -1);
  const top = best('imdb'), flop = best('imdb', -1);
  const firstShort = rows.find(r => r.days < 39);
  const firstIdol = rows.find(r => r.idolsPlayed > 0);
  const mostIdols = best('idolsPlayed');
  const allBack = rows.filter(r => r.returnees === r.cast);
  const share = rows.map(r => ({ x: r.n, y: Math.round(100 * r.returnees / r.cast), label: `S${r.n} ${r.name}: ${r.returnees} of ${r.cast}` }));
  const women = rows.filter(r => r.winnerGender === 'Female').length;
  const oldest = best('age'), youngest = best('age', -1);
  const biggest = best('cast');

  return h('div.grid',
    panel('Viewers', [
      big(fmt(peak.vFin, 1) + 'M', `peak · S${peak.n} finale`),
      legend([[COLOR.a, 'Average'], [COLOR.b, 'Finale'], [COLOR.c, 'Premiere']]),
      chart([
        { name: 'Premiere', color: COLOR.c, points: pts('vPrem', v => fmt(v, 1) + 'M premiere') },
        { name: 'Finale', color: COLOR.b, points: pts('vFin', v => fmt(v, 1) + 'M finale') },
        { name: 'Average', color: COLOR.a, points: pts('vAvg', v => fmt(v, 1) + 'M average') },
      ], { yMin: 0 }),
      h('div.sz-small', `Millions of live US viewers. Lowest average: ${fmt(low.vAvg, 1)}M, S${low.n}.`),
    ], { help: 'Live US viewers in millions. The average leaves out reunions and recap episodes.' }),

    panel('IMDb rating', [
      big(fmt(top.imdb, 1), `best · S${top.n} ${top.name}`),
      chart([{ name: 'IMDb', color: COLOR.a, points: pts('imdb', v => fmt(v, 2)) }], { yMin: 5, yMax: 9 }),
      h('div.sz-small', `Lowest: ${fmt(flop.imdb, 1)}, S${flop.n} ${flop.name}.`),
    ], { help: 'Average of IMDb users’ ratings of each episode. Shows which seasons fans liked.' }),

    panel('Days played', [
      big(`39 → ${firstShort.days}`, `from S${firstShort.n}`),
      chart([{ name: 'Days', color: COLOR.a, points: pts('days', v => v + ' days') }], { yMin: 20, yMax: 45 }),
    ], { help: 'Cut to 26 days in season 41 because of the COVID-19 pandemic. Every season since has stayed at 26.' }),

    panel('Cast size', [
      big(String(biggest.cast), `most · S${biggest.n} ${biggest.name}`),
      chart([{ name: 'Cast', color: COLOR.a, points: pts('cast', v => v + ' players') }], { yMin: 14, yMax: 24 }),
    ]),

    panel('Idols & advantages played', [
      big(String(mostIdols.idolsPlayed), `most idols · S${mostIdols.n} ${mostIdols.name}`),
      legend([[COLOR.a, 'Idols'], [COLOR.b, 'Other advantages']]),
      chart([
        { name: 'Idols', color: COLOR.a, points: pts('idolsPlayed', v => v + ' idols played') },
        { name: 'Other', color: COLOR.b, points: pts('advPlayed', v => v + ' other advantages played') },
      ], { yMin: 0 }),
      h('div.sz-small', `First idol played: S${firstIdol.n} ${firstIdol.name}.`),
    ], { help: 'Counts plays, not finds: an idol found and never played changes no vote.' }),

    panel('Returning players', [
      big(String(allBack.length), 'all-returnee seasons'),
      legend([[COLOR.a, '% of the cast who had played before']]),
      chart([{ name: 'Returning', color: COLOR.a, points: share }], { yMin: 0, yMax: 100 }),
      h('div.sz-small', allBack.flatMap((r, i) => [i ? ', ' : '', seasonLink(r.vs, `S${r.n} ${r.name}`)])),
    ], { help: 'Share of the cast who had already played a US season. Returnees change how a season plays.' }),

    panel('Average age', [
      big(fmt(oldest.age, 1), `oldest cast · S${oldest.n} ${oldest.name}`),
      chart([{ name: 'Age', color: COLOR.a, points: pts('age', v => fmt(v, 1) + ' years') }], { yMin: 25, yMax: 40 }),
      h('div.sz-small', `Youngest: ${fmt(youngest.age, 1)}, S${youngest.n} ${youngest.name}.`),
    ]),

    panel('Winners', [
      big(`${women} women · ${rows.length - women} men`, `of ${rows.length}`),
      legend([[COLOR.b, 'Woman'], [COLOR.a, 'Man']]),
      h('div.sz-winners', rows.map(r => h('a', {
        href: seasonHref(r.vs), title: `S${r.n} ${r.name}: ${names(r.winnerId)}`,
        style: `background:${r.winnerGender === 'Female' ? COLOR.b : COLOR.a}`,
      }, r.n))),
    ]),
  );
}

// ---------------------------------------------------------------- Eras
function eras(list) {
  const two = (main, small) => [main, h('span.sz-small', small)];
  const metrics = [
    ['Seasons', e => `${e.from}–${e.to}`],
    ['Avg viewers', e => fmt(e.vAvg, 1) + 'M', 'Mean of each season’s average live viewers, in millions.'],
    ['IMDb', e => fmt(e.imdb, 2), 'Mean of the seasons’ average episode ratings.', e => imdbColor(e.imdb)],
    ['Days', e => fmt(e.days, 1), 'Season 2 ran 42 days, which lifts the Classic average.'],
    ['Cast size', e => fmt(e.cast, 1)],
    ['Avg age', e => fmt(e.age, 1)],
    ['Returning players', e => two(pct(e.returnees / e.players), `${e.returnees} of ${e.players}`), 'Cast spots filled by someone who had played a US season before.'],
    ['Idols played', e => two(fmt(e.idolsPlayed, 1), 'per season'), 'Hidden immunity idols played. The first one was played in season 11.'],
    ['Other advantages', e => two(fmt(e.advPlayed, 1), 'per season'), 'Extra votes, steal-a-votes and the like, counted when played.'],
    ['Women winners', e => `${e.winnersF} of ${e.seasons}`],
    ['Final 3 seasons', e => `${e.final3} of ${e.seasons}`, 'Seasons where three finalists faced the jury instead of two.'],
    ['Quits', e => two(String(e.quits), `in ${e.seasons} seasons`), 'Players who quit or withdrew; quits on Edge of Extinction aren’t counted.'],
    ['Medevacs', e => two(String(e.medevacs), `in ${e.seasons} seasons`)],
  ];
  const t = h('table.t.sz-eras',
    h('thead', h('tr', h('th', 'Era', help('Cut-offs after seasons 8, 20 and 40 follow TVLine’s era list; its three 21–40 eras are merged here.')),
      list.map(e => h('th.num', e.name)))),
    h('tbody', metrics.map(([label, f, why, color]) => h('tr',
      h('td', label, why ? help(why) : null),
      list.map(e => { const td = h('td.num', f(e)); const c = color?.(e); if (c) td.style.color = c; return td; })))));
  return h('section.panel', h('div.scroll.sz-fill', t));
}
