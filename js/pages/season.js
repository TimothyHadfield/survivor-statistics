// #/season/<vs> — one season: winner, boot order, final jury vote, tribe map, episodes, leaders.
// Data: data/seasons/<vs>.json (scripts/derive-seasons.mjs). Definitions: docs/seasons-notes.md.
import { h, core, loadJSON, fmt, table, panel, help, playerLink, playerHref, seasonHref } from '../ui.js';

const Q = new URL(import.meta.url).search;

/** Perceived brightness 0-255 of a tribe colour (null if it isn't a hex colour). */
function bright(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return null;
  const n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000;
}
/** Black or white text, whichever reads on this tribe colour. */
const ink = hex => (bright(hex) > 140 ? '#14110e' : '#fff');
/** Near-black tribes (Koru, S40) need a brighter outline to stand out from the page. */
const dark = hex => { const v = bright(hex); return v != null && v < 45; };
const tribeChip = (name, color) => h('span.sz-chip', { style: color ? `background:${color};color:${ink(color)};border-color:transparent` : null }, name);

export async function render(el, params) {
  // Shared bits (stylesheet, formatters) live in the seasons list module; same ?v= so it is the same instance.
  const S = await import('./seasons.js' + Q);
  const [c, all] = await Promise.all([core(), S.seasonsData(), S.ensureCss()]);
  const vs = (params[0] || '').toUpperCase();
  const i = all.seasons.findIndex(s => s.vs === vs);
  if (i < 0) {
    el.append(h('div.sz', h('h1', 'Season not found'), h('p', h('a', { href: '#/seasons' }, 'All seasons'))));
    return;
  }
  const s = all.seasons[i], prev = all.seasons[i - 1], next = all.seasons[i + 1];
  const traitsP = import('../traits-widget.js' + Q).then(m => m.seasonTraits(vs)).catch(() => null); // rated traits, if any
  const d = await loadJSON(`data/seasons/${vs}.json`);
  const by = Object.fromEntries(d.cast.map(p => [p.id, p]));
  const link = id => playerLink(id, by[id]?.name || c.players[id]?.name || id);
  const links = ids => ids.flatMap((id, k) => (k ? [', ', link(id)] : [link(id)]));
  const winner = d.cast.find(p => p.winner);
  const tribeColor = Object.fromEntries(d.tribes.map(t => [t.name, t.color]));

  // ---- hero: season and winner, first and big
  const hero = h('div.sz-hero',
    h('div.sz-nav',
      prev ? h('a', { href: seasonHref(prev.vs) }, `‹ S${prev.n}`, h('span.sz-navname', ' ' + prev.name)) : h('span'),
      h('a', { href: '#/seasons' }, 'All seasons'),
      next ? h('a', { href: seasonHref(next.vs) }, `S${next.n}`, h('span.sz-navname', ' ' + next.name), ' ›') : h('span')),
    h('h1', `S${s.n} · ${s.name}`),
    h('div.sz-won', '👑 ', h('a', { href: playerHref(winner.id) }, c.players[winner.id]?.full || winner.name),
      h('small', `won ${S.vote(s.vote)}`)),
    h('div.muted', `${s.location} · ${s.days} days · ${s.cast} players · ${S.day(s.premiered)} – ${S.day(s.ended, true)}`),
  );

  // ---- boot order (Imm, Conf and Jury are explained under Season leaders and Final vote)
  const left = p => (p.result === 'Lost final 4 fire challenge' ? 'Lost fire-making' : p.result) + (p.how ? ` (${p.how})` : '');
  const earlier = p => p.before.map((b, k) => `out ep ${b.ep} → back ep ${p.back[k] ?? '?'}`).join(', ');
  const boot = table([
    { key: 'place', label: '#', num: true },
    { key: 'name', label: 'Name', help: '↻ marks a returning player and how many US seasons they had played before.',
      cell: p => h('span', link(p.id), p.prev ? h('span.sz-ret', { title: `Played ${p.prev} earlier season${p.prev > 1 ? 's' : ''}` }, '↻' + p.prev) : null) },
    { key: 'age', label: 'Age', num: true },
    { key: 'tribe', label: 'Tribe', cell: p => tribeChip(p.tribe, tribeColor[p.tribe]) },
    { key: 'day', label: 'Day', num: true },
    { key: 'result', label: 'Left', sortVal: p => p.place,
      help: d.limbo ? `Voted-out players could return through ${d.limbo}, so some left twice. Day is the day they were voted out.` : 'Eliminated means out without a vote: rock draw, fire-making or a twist.',
      cell: p => h('span', left(p), p.before.length ? h('span.sz-note', earlier(p)) : null) },
    { key: 'va', label: 'Votes', num: true, help: 'Votes against them that counted, revotes included. +n were cancelled by an idol or similar.',
      cell: p => h('span', String(p.va), p.vn ? h('span.sz-ret', '+' + p.vn) : null) },
    { key: 'ii', label: 'Imm', num: true },
    { key: 'conf', label: 'Conf', num: true, fmt: v => (v == null ? '–' : v) },
    { key: 'jv', label: 'Jury', num: true, fmt: v => (v == null ? '' : v) },
  ], d.cast, { sort: 'place', asc: true });
  boot.classList.add('sz-boot');

  // ---- final jury vote
  const jurors = d.jury.votes.length;
  const final = h('div.sz-final', d.jury.finalists.map(f => {
    const mine = d.jury.votes.filter(v => v[1] === f).map(v => v[0]);
    return h('div',
      h('div.sz-fin-top', h('b', link(f)), h('div.sz-fin-bar', h('i', { style: `width:${100 * mine.length / jurors}%` })), h('span.sz-fin-n', mine.length)),
      h('div.sz-fin-who', mine.length ? links(mine) : 'no votes'));
  }));

  // ---- castaway x episode tribe map
  const eps = d.grid.eps, pre = d.grid.merge ? eps.filter(e => e < d.grid.merge).length : eps.length;
  const map = h('table.sz-map',
    h('colgroup', h('col.sz-whoc'), eps.map(() => h('col'))),
    h('thead',
      h('tr', h('th'), pre ? h('th.sz-phase', { colspan: pre }, 'Tribes') : null,
        eps.length - pre ? h('th.sz-phase.merged', { colspan: eps.length - pre }, 'Merged') : null),
      h('tr', h('th'), eps.map(e => h('th', e)))),
    h('tbody', d.cast.map(p => h('tr',
      h('td.sz-who', link(p.id)),
      d.grid.rows[p.id].map((k, x) => {
        if (!k) return h('td.c.gone');
        const [t, flags] = k, tribe = d.tribes[t];
        const mark = (flags & 2 ? '↩' : '') + (flags & 1 ? '×' : '');
        const what = `${p.name}, ep ${eps[x]}: ${tribe ? tribe.name : d.limbo}${flags & 2 ? ', came back' : ''}${flags & 1 ? ', left' : ''}`;
        return tribe
          ? h(dark(tribe.color) ? 'td.c.dark' : 'td.c', { style: `background:${tribe.color || '#777'};color:${ink(tribe.color)}`, title: what }, mark)
          : h('td.c.limbo', { title: what }, mark);
      })))));
  const mapLegend = h('div.sz-legend',
    d.tribes.map(t => tribeChip(t.name, t.color)),
    d.limbo ? h('span', h('i.sz-hatch'), d.limbo) : null,
    h('span', '× left'), d.cast.some(p => p.back.length) ? h('span', '↩ came back') : null);

  // ---- episodes
  const episodes = table([
    { key: 'ep', label: '#', num: true },
    { key: 'title', label: 'Episode', cell: e => h('span', h('span.sz-ell', { title: e.title }, e.title), e.kind ? h('span.sz-ret', e.kind) : null,
      e.left.length ? h('span.sz-note.sz-phone', 'Left: ', links(e.left)) : null) }, // phone: who left sits under the title
    { key: 'date', label: 'Aired', fmt: v => S.day(v) },
    { key: 'viewers', label: 'Viewers', num: true, fmt: v => (v == null ? '–' : fmt(v, 2) + 'M'), help: 'Live US viewers in millions. A dash means the number isn’t in the dataset.' },
    { key: 'imdb', label: 'IMDb', num: true, fmt: v => fmt(v, 1), color: S.imdbColor, help: 'IMDb users’ rating of the episode: which episodes fans liked.' },
    { key: 'left', label: 'Left', sortVal: e => e.left.length, cell: e => h('span', e.left.length ? links(e.left) : '–') },
  ], d.episodes, { sort: 'ep', asc: true });
  episodes.classList.add('sz-eps');

  // ---- leaders
  const lead = (label, x, why) => [h('span.k', label, why ? help(why) : null), h('span', x ? links(x.ids) : '–'), h('span.n', x ? x.n : '')];
  const leaders = h('div.sz-leaders',
    lead('Immunity wins', d.leaders.ii, 'Individual immunity wins (Imm). Tribe wins are shared, so they aren’t counted.'),
    lead('Votes against', d.leaders.va, 'Most votes against that counted, revotes included.'),
    lead('Confessionals', d.leaders.conf, 'Times speaking alone to camera (Conf): a rough measure of screen time.'),
    lead('Idols played', d.leaders.idols, 'Most hidden immunity idols played, for themselves or someone else.'));

  // Laptop: two columns. Phone: one column in the order 1-5 (css/seasons.css).
  const ordered = (n, p) => { p.classList.add('sz-o' + n); return p; };
  el.append(h('div.sz', hero, h('div.sz-cols',
    h('div.sz-col',
      ordered(1, panel('Boot order', h('div.scroll.sz-tall', boot))),
      ordered(4, panel('Episodes', h('div.scroll.sz-tall', episodes))), await traitsP),
    h('div.sz-col',
      ordered(2, panel('Final vote', final, { help: 'Who each juror voted for at the final tribal council.' })),
      ordered(3, panel('Tribe map', [mapLegend, map], { help: 'Each square is one episode, coloured by tribe: swaps and the merge show as colour changes.' })),
      ordered(5, panel('Season leaders', leaders))))));
}
