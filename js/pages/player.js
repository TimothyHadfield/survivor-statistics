// Player page (#/player/<castaway_id>): key facts, career numbers with ranks, then every season they played.
// Data: data/players-d<k>.json (about 100 players per file, so one player loads fast on a phone).
import { h, loadJSON, core, fmt, pct, seasonLink } from '../ui.js';

// Same URL the router used for players.js, so both pages share one copy of it.
const V = new URL(import.meta.url).searchParams.get('v');
const shared = () => import('./players.js' + (V ? '?v=' + V : ''));

/** Which data file holds a player. */
export const bucketOf = id => Math.floor(Number(id.slice(2)) / 100);
/** "T-3rd of 751" */
export const rankText = (rank, tied, total, ordinal) => `${tied > 1 ? 'T-' : ''}${ordinal(rank)} of ${total}`;
/** One season's exits as a sentence: voted out, returned, voted out again. */
export const exitText = exits => exits.map(([day, result]) => (/Sole Survivor|unner-up/.test(result) ? result : `${result}, day ${day}`)).join(' → returned → ');

// Career tiles: [heading, stat keys]. `of` names the count shown small beside the value.
const CAREER = [
  ['Game', ['n', 'day', 'place', 'win', 'fin', 'jv', 'jur']],
  ['Challenges', ['ii', 'ir', 'ti', 'tr', 'tm', 'du', 'cwr', 'so']],
  ['Tribal council', ['tc', 'ts', 'vc', 'cvr', 'va', 'vn', 'vo']],
  ['Idols and advantages', ['idf', 'idp', 'nul', 'ids', 'adv', 'voi']],
  ['Screen time', ['cf', 'cfe', 'ctm', 'idx']],
  ['Modeled scores', ['sc', 'sw', 'sp', 'sl']],
];
const OF = { ii: 'iiN', ir: 'irN', ti: 'tiN', tr: 'trN', tm: 'tmN', du: 'duN', ts: 'tc' };
const HIDE_IF_NONE = { tm: 'tmN', du: 'duN', jv: 'jn', jur: 'jur', voi: 'voi' };

function notFound(el) {
  el.append(h('div.pp-head', h('h1', 'Player not found'), h('p', h('a', { href: '#/players' }, 'All players'))));
}

export async function render(el, [id = ''] = []) {
  const P = await shared();
  P.ensureCss();
  if (el.id !== 'view') el.classList.add('pp-host'); // full height on a laptop so the two columns scroll on their own
  const coreData = await core();
  const person = coreData.players[id];
  if (!person) return notFound(el);
  const traitsP = import('../traits-widget.js' + (V ? '?v=' + V : '')).then(m => m.playerTraits(id)).catch(() => null); // rated traits, if any
  const file = await loadJSON(`data/players-d${bucketOf(id)}.json`);
  const d = file.players[id];
  if (!d) return notFound(el);

  const { DEFS, MODEL_WHY, ordinal, signedPct, derive, cellParts, cellColor, displayName, tip, qualifies } = P;
  const unpack = (arr, offset, extra) => { const o = { ...extra }; file.cols.forEach((k, i) => { o[k] = arr[i + offset]; }); return derive(o); };
  const career = unpack(d.c, 1, { n: d.c[0] });
  const seasonInfo = new Map(coreData.seasons.map(s => [s.vs, s]));
  const seasons = d.s.map(s => ({ ...unpack(s.v, 0), ...s, info: seasonInfo.get(s.vs) }));
  const name = displayName(person);
  const wins = seasons.filter(s => s.win);

  // ---- big name + key facts
  const back = h('a.pp-back', { href: '#/players', onclick: e => { if (history.length > 1) { e.preventDefault(); history.back(); } } }, '‹ Back');
  const head = h('div.pp-head', back,
    h('h1', name, name !== person.full ? h('small', person.full) : null),
    h('div.pp-facts',
      wins.map(s => h('span.chip.win', h('a', { href: `#/season/${s.vs}` }, `Winner · S${s.info.n} ${s.info.name}`))),
      h('span.chip', `${career.n} season${career.n > 1 ? 's' : ''}`),
      wins.length ? null : h('span.chip', `Best finish ${ordinal(career.place)}`),
      h('span.chip', `${career.day} days`)));

  // ---- career tiles
  const tile = k => {
    if (HIDE_IF_NONE[k] && !career[HIDE_IF_NONE[k]]) return null;
    let [main, small] = cellParts(career, k);
    if (OF[k] && !career[OF[k]]) [main, small] = ['–', null]; // never had the chance
    else if (OF[k]) small = `of ${career[OF[k]]}`;
    else if (k === 'jv') small = `of ${career.jn}`;
    else if (small) small = small.replace('/', ' of ');
    if (k === 'idx' && career.cx) small = `${career.co} vs ${fmt(career.cx, 0)}`;
    const value = h('b', h('span', main), small ? h('small', small) : null);
    const c = cellColor(career, k); if (c) value.firstChild.style.color = c;
    const rank = d.r[k];
    return h('div.pp-tile', value,
      h('span.lab', k === 'place' ? 'Best finish' : DEFS[k].label, DEFS[k].why ? tip(DEFS[k].why) : null),
      rank && rank[0] <= 100 ? h('span.rk', rankText(rank[0], rank[1], file.total, ordinal)) : null);
  };
  const careerPanel = h('section.panel', h('h2', 'Career'), CAREER.map(([title, keys]) =>
    h('div.pp-group', h('h3', title, title === 'Modeled scores' ? tip(MODEL_WHY) : null), h('div.pp-tiles', keys.map(tile)))));

  // ---- one block per season
  const mini = (label, value, why) => h('div', h('span', label, why ? tip(why) : null), h('b', value));
  const strip = s => {
    const row = (label, cell) => h('tr', h('th', label), s.eps.map(e => { const td = cell(e); if (e[6]) td.classList.add('off'); return td; }));
    return h('div.pp-strip', h('table',
      row('Episode', e => h('td', e[0])),
      row('Tribal', e => (e[1] === 2 ? h('td.gone', { title: 'Eliminated' }, '✕') : e[1] === 1 ? h('td.ok', { title: 'Survived' }, '●') : h('td.zero', '·'))),
      row('Votes', e => (e[2] || e[3] ? h('td', e[2] || (e[3] ? '' : 0), e[3] ? h('s', { title: 'Cancelled' }, e[3]) : null) : h('td.zero', '·'))),
      row('Immunity', e => (e[4] ? h('td.star', { title: 'Won individual immunity' }, '★') : h('td.zero', '·'))),
      row('Confs', e => (e[5] == null ? h('td') : e[5] ? h('td', e[5]) : h('td.zero', '0')))));
  };
  const seasonBlock = s => {
    const placeChip = s.win ? h('span.chip.win', 'Winner') : h('span.chip', `${ordinal(s.place)} of ${s.info.cast}`);
    const idols = [s.idf ? `${s.idf} found` : null, s.idp ? `${s.idp} played` : null, s.voi ? 'left with one' : null].filter(Boolean).join(', ');
    return h('article.pp-season',
      h('header', seasonLink(s.vs, `S${s.info.n} ${s.info.name}`), placeChip, h('span.muted', `${s.day} days`)),
      h('p.pp-line', s.tribes.join(' → '), s.tribes.length ? ' · ' : '', exitText(s.exits)),
      h('div.pp-mini',
        s.iiN ? mini('Ind. immunity', `${s.ii} of ${s.iiN}`) : null,
        s.irN ? mini('Ind. reward', `${s.ir} of ${s.irN}`) : null,
        s.tiN ? mini('Tribe immunity', `${s.ti} of ${s.tiN}`) : null,
        s.trN ? mini('Tribe reward', `${s.tr} of ${s.trN}`) : null,
        s.duN ? mini('Duels', `${s.du} of ${s.duN}`) : null,
        mini('Tribals survived', `${s.ts} of ${s.tc}`),
        s.cvN ? mini('Voted right', `${s.cv} of ${s.cvN}`) : null,
        mini('Votes against', s.va + (s.vn ? ` + ${s.vn} cancelled` : '')),
        idols ? mini('Idols', idols) : null,
        // The "vs expected" percent needs 10+ expected confessionals behind it to mean anything.
        mini('Confessionals', s.cf + (s.idx != null && qualifies(s, 'idx') ? ` (${signedPct(s.idx)})` : '')),
        s.jn ? mini('Jury votes', `${s.jv} of ${s.jn}`) : null,
        s.sc == null ? null : mini('Model score', fmt(s.sc * 100, 0), MODEL_WHY)),
      s.eps.length ? strip(s) : null);
  };
  const stripWhy = 'Dot: survived that tribal. X: eliminated. Struck number: votes cancelled. Star: individual immunity. Faded: out of the game.';
  const seasonsPanel = h('section.panel', h('h2', seasons.length > 1 ? 'Seasons' : 'Season', tip(stripWhy)), seasons.map(seasonBlock));

  const traits = await traitsP; if (traits) careerPanel.append(traits); // after the measured numbers
  el.append(h('div.pp', head, h('div.pp-cols', careerPanel, seasonsPanel)));
}
