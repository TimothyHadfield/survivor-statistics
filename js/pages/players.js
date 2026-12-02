// Players list (#/players): search + sortable leaderboard of every castaway.
// Also holds what the player page (player.js) shares with it: stat names, "?" texts, formatters.
// Data: data/players.json (scripts/derive-players.mjs). Definitions: docs/players-notes.md.
import { h, loadJSON, core, fmt, pct, help, scaleColor, playerHref } from '../ui.js';

/** A rate is only ranked or coloured with at least this many cases behind it. */
export const MIN_CASES = 10;

/** Every stat shown on either page. label: 1-3 words. why: the "?" text (under 25 words). */
export const DEFS = {
  n: { label: 'Seasons' },
  day: { label: 'Days', why: 'Last day reached each season, added up. Days on Redemption Island or Edge of Extinction count.' },
  place: { label: 'Best', lowGood: true },
  win: { label: 'Wins' },
  fin: { label: 'Finals', why: 'Times in the final two or three, facing the jury vote.' },
  jur: { label: 'Jury seats', why: 'Seasons where they sat on the jury and voted for a winner.' },
  jv: { label: 'Jury votes', why: 'Votes to win at final tribal councils, out of the jurors who voted.' },
  ii: { label: 'Ind. immunity', why: 'Solo immunity wins only. Tribe and team wins are separate because many people share them.' },
  ir: { label: 'Ind. reward', why: 'Solo reward wins. Being picked to join someone else’s reward doesn’t count.' },
  ti: { label: 'Tribe immunity', why: 'Tribal immunity challenges their tribe won. In three-tribe seasons, second place also wins immunity.' },
  tr: { label: 'Tribe reward', why: 'Tribal reward challenges won, shared by the tribe. A combined reward-and-immunity challenge counts in both.' },
  tm: { label: 'Team wins', why: 'Post-merge challenges won as part of a temporary team, shared with teammates.' },
  du: { label: 'Duels', why: 'Redemption Island and Edge of Extinction duels won or survived. Multi-person duels have several survivors.' },
  cwr: { label: 'Win rate', why: 'Every challenge they competed in, shared wins included, sit-outs left out. A rough guide only.' },
  so: { label: 'Sit-outs', why: 'Tribal challenges they sat out because their tribe had extra people.' },
  tc: { label: 'Tribals', why: 'Tribal councils attended, whether or not they could vote. The final tribal council isn’t counted.' },
  ts: { label: 'Survived', why: 'Tribal councils they walked out of still in the game. Our reading of “trials passed”.' },
  vc: { label: 'Votes cast', why: 'Ballots on the first vote of each tribal. Extra votes count; revotes after a tie don’t.' },
  cvr: { label: 'Voted right', why: 'Share of tribals where their first ballot named the person who left. Ranked only with 10 or more.' },
  va: { label: 'Votes against', why: 'First-vote ballots naming them that counted. Revotes are left out; votes cancelled by an idol are separate.' },
  vn: { label: 'Cancelled', why: 'Votes against them thrown out by an idol or a lucky Shot in the Dark.' },
  vo: { label: 'Voted out', why: 'Players who came back from Redemption Island or the Edge can be voted out twice in a season.' },
  idf: { label: 'Idols found', why: 'Idols they found, bought or won from a twist. Idols handed over by another player don’t count.' },
  idp: { label: 'Idols played', why: 'Idols they played at tribal council, for themselves or for someone else.' },
  nul: { label: 'Votes blocked', why: 'Votes wiped out by the idols they played.' },
  ids: { label: 'Idol saves', why: 'Idol plays that changed who went home, as judged by the dataset.' },
  adv: { label: 'Other adv.', why: 'Non-idol advantages found: extra votes, steal-a-votes, amulets and the like.' },
  voi: { label: 'Out with idol', why: 'Times voted out while still holding an unplayed idol.' },
  cf: { label: 'Confessionals', short: 'Confs', why: 'Times shown talking to camera alone. Counted by fans, so sources differ a little.' },
  cfe: { label: 'Per episode', why: 'Confessionals divided by the episodes they were in. Ranked only with 10 or more episodes.' },
  ctm: { label: 'Minutes', why: 'Total confessional screen time.' },
  idx: { label: 'Vs expected', why: 'Confessionals against the dataset’s estimate for someone in the same situations. +20% is a fifth more.' },
  sc: { label: 'Overall' }, sw: { label: 'Outwit' }, sp: { label: 'Outplay' }, sl: { label: 'Outlast' },
};
export const MODEL_WHY = 'A model by the survivoR dataset’s author, scaled 0 to 100. Not a raw count.';

export const ordinal = n => {
  if (n == null) return '–';
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
export const signedPct = x => x == null || Number.isNaN(x) ? '–' : (x > 0 ? '+' : '') + Math.round(x * 100) + '%';

/** "Ozzy Lusth", not "Oscar Lusth": the name fans know, built from the show nickname plus the surname. */
export function displayName(p) {
  const nick = (p.name || '').replace(/ [A-Z]\.$/, ''); // "Russell H." -> "Russell"
  if (!nick || p.full.toLowerCase().includes(nick.toLowerCase())) return p.full;
  return nick + ' ' + p.full.split(' ').slice(1).join(' ');
}

/** Fields worked out from the stored counts (rates stay null when there is nothing to divide by). */
export function derive(r) {
  r.cwr = r.cp ? r.cw / r.cp : null;
  r.cvr = r.cvN ? r.cv / r.cvN : null;
  r.cfe = r.ce ? r.cf / r.ce : null;
  r.ctm = r.ct / 60;
  r.idx = r.cx ? r.co / r.cx - 1 : null;
  return r;
}
/** The number of cases behind each rate, for the 10-case rule. */
export const CASES = { cwr: 'cp', cvr: 'cvN', cfe: 'ce', idx: 'cx' };
export const qualifies = (r, key) => !CASES[key] || r[CASES[key]] >= MIN_CASES;

/** players.json -> row objects. Career rows have n (seasons played); season rows also have sn (season number). */
export function toRows(data, coreData) {
  const cols = data.cols;
  const person = id => coreData.players[id];
  const make = (arr, extra) => {
    const r = { id: arr[0], ...extra };
    cols.forEach((k, i) => { r[k] = arr[i + 2]; });
    const p = person(r.id);
    r.name = displayName(p);
    r.search = [p.full, p.name, r.name, ...p.seasons.map(s => s.name)].join(' ').toLowerCase();
    return derive(r);
  };
  const career = data.career.map(a => make(a, { n: a[1] }));
  const seasonsPlayed = new Map(career.map(r => [r.id, r.n]));
  const seasons = data.seasons.map(a => make(a, { sn: a[1], n: seasonsPlayed.get(a[0]) }));
  return { career, seasons };
}

/** Apply the list filters. f: {q, season (0 = all), winners, minSeasons}. */
export function filterRows(rows, f) {
  const base = f.season ? rows.seasons.filter(r => r.sn === f.season) : rows.career;
  const q = (f.q || '').trim().toLowerCase();
  return base.filter(r => (!q || r.search.includes(q)) && (!f.winners || r.win > 0) && r.n >= (f.minSeasons || 1));
}

/** Sort for the leaderboard: empty values and under-10-case rates go last, ties by name. */
export function sortRows(list, key, asc) {
  const rank = r => (r[key] == null ? 2 : qualifies(r, key) ? 0 : 1);
  return [...list].sort((a, b) => rank(a) - rank(b) || (a[key] - b[key]) * (asc ? 1 : -1) || a.name.localeCompare(b.name));
}

// ---------- cells ----------
const RANGE = { cwr: [0.25, 0.6], cvr: [0.4, 0.9], idx: [-0.4, 0.4] }; // tight red→green ranges
/** One stat as [main text, the count behind it]. Every rate carries its count ("82%", "27/33"). */
export function cellParts(r, key) {
  const v = r[key];
  switch (key) {
    case 'place': return [ordinal(v)];
    case 'jv': return r.jn ? [fmt(r.jv), `/${r.jn}`] : ['–'];
    case 'ts': return r.tc ? [fmt(v), `/${r.tc}`] : ['–'];
    case 'cwr': return v == null ? ['–'] : [pct(v), `${r.cw}/${r.cp}`];
    case 'cvr': return v == null ? ['–'] : [pct(v), `${r.cv}/${r.cvN}`];
    case 'cfe': return [fmt(v, 1)];
    case 'ctm': return [fmt(v, 0)];
    case 'idx': return [signedPct(v)];
    case 'sc': case 'sw': case 'sp': case 'sl': return [v == null ? '–' : fmt(v * 100, 0)];
    default: return [fmt(v, 0)];
  }
}
export const cellColor = (r, key) => (RANGE[key] && r[key] != null && qualifies(r, key) ? scaleColor(r[key], ...RANGE[key]) : null);

// Each .seg group keeps the phone table to four or five stat columns; WIDE ones only show on a laptop.
const GROUPS = [
  { id: 'overview', label: 'Overview', cols: ['n', 'day', 'place', 'win', 'fin', 'jv'], seasonCols: ['place', 'day', 'jv'], sort: 'day', leaders: ['day', 'win', 'jv'] },
  { id: 'challenges', label: 'Challenges', cols: ['ii', 'ir', 'ti', 'tr', 'tm', 'du', 'cwr'], sort: 'ii', leaders: ['ii', 'ir', 'ti'] },
  { id: 'tribal', label: 'Tribal', cols: ['tc', 'ts', 'vc', 'cvr', 'va', 'vn', 'vo'], sort: 'ts', leaders: ['ts', 'va', 'cvr'] },
  { id: 'advantages', label: 'Advantages', cols: ['idf', 'idp', 'nul', 'ids', 'adv', 'voi'], sort: 'idf', leaders: ['idf', 'nul', 'adv'] },
  { id: 'screen', label: 'Screen', cols: ['cf', 'cfe', 'ctm', 'idx'], sort: 'cf', leaders: ['cf', 'cfe', 'idx'] },
];
const WIDE = new Set(['fin', 'tr', 'tm', 'du', 'tc', 'vc', 'vn', 'adv', 'voi']);

// ---------- shared UI bits (also used by player.js) ----------
export function ensureCss() {
  if (document.querySelector('link[data-players-css]')) return;
  const v = new URL(import.meta.url).searchParams.get('v');
  document.head.append(h('link', { rel: 'stylesheet', href: 'css/players.css' + (v ? '?v=' + v : ''), 'data-players-css': '' }));
}
/** A "?" whose bubble is placed on screen (the shared one gets cut off inside scrolling panels and at the right edge). */
export function tip(text) {
  const q = help(text);
  q.classList.add('pl-tip');
  q.addEventListener('click', () => {
    const r = q.getBoundingClientRect(), b = q.querySelector('.tip');
    const below = r.bottom < innerHeight * 0.6; // open downward in the top of the screen, upward near the bottom
    b.style.left = Math.max(8, Math.min(r.left - 110, innerWidth - 264)) + 'px';
    b.style.top = below ? r.bottom + 6 + 'px' : 'auto';
    b.style.bottom = below ? 'auto' : innerHeight - r.top + 6 + 'px';
  });
  return q;
}

// ---------- the page ----------
// Kept between visits so Back from a player page returns to the same list, sort and scroll position.
const state = { q: '', group: 'overview', season: 0, winners: false, minSeasons: 1, sort: {}, scroll: 0 };

export async function render(el) {
  ensureCss();
  // The shell hands each page its own <div>; this page fills the screen and scrolls its table instead.
  if (el.id !== 'view') el.classList.add('pl-host');
  const [coreData, data] = await Promise.all([core(), loadJSON('data/players.json')]);
  const rows = toRows(data, coreData);

  const count = h('span.muted.pl-count');
  const body = h('div.pl-body');
  const segEl = h('div.seg.pl-seg', GROUPS.map(g => h('button', { type: 'button', 'data-g': g.id, onclick: () => { state.group = g.id; state.scroll = 0; draw(); } }, g.label)));

  const search = h('input', { type: 'search', placeholder: 'Search players', 'aria-label': 'Search players', value: state.q });
  search.addEventListener('input', () => { state.q = search.value; state.scroll = 0; draw(); });
  const seasonSel = h('select', { 'aria-label': 'Season' }, h('option', { value: 0 }, 'All seasons'),
    [...coreData.seasons].reverse().map(s => h('option', { value: s.n }, `S${s.n} ${s.name}`)));
  seasonSel.value = state.season;
  seasonSel.addEventListener('change', () => { state.season = +seasonSel.value; state.scroll = 0; draw(); });
  const minSel = h('select', { 'aria-label': 'Seasons played' }, [1, 2, 3, 4].map(n => h('option', { value: n }, n === 1 ? 'All players' : n === 2 ? 'Returnees (2+)' : `${n}+ seasons`)));
  minSel.value = state.minSeasons;
  minSel.addEventListener('change', () => { state.minSeasons = +minSel.value; state.scroll = 0; draw(); });
  const winBox = h('input', { type: 'checkbox', checked: state.winners });
  winBox.addEventListener('change', () => { state.winners = winBox.checked; state.scroll = 0; draw(); });

  el.append(h('div.pl-page',
    h('div.bar.pl-bar', search, count),
    h('div.bar.pl-bar', seasonSel, minSel, h('label.pl-switch', winBox, h('i'), 'Winners')),
    segEl, body));

  function draw() {
    const g = GROUPS.find(x => x.id === state.group);
    const seasonMode = !!state.season;
    const cols = (seasonMode && g.seasonCols) || g.cols;
    const sort = state.sort[g.id + seasonMode] || (state.sort[g.id + seasonMode] = seasonMode && g.id === 'overview' ? { key: 'place', asc: true } : { key: g.sort, asc: false });
    const list = sortRows(filterRows(rows, state), sort.key, sort.asc);
    segEl.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.g === g.id));
    count.textContent = list.length === data.total && !seasonMode ? `${data.total} players` : `${list.length} of ${data.total}`;

    const label = k => (k === 'place' && seasonMode ? 'Place' : DEFS[k].label);
    // Header text: one word per line on a phone (the <br>s only show there), and a shorter word if one is set.
    const words = text => text.split(' ').flatMap((w, i) => (i ? [h('br.pl-br'), ' ', w] : [w]));
    const headLabel = k => h('span.pl-h', DEFS[k].short ? [h('span.pl-long', label(k)), h('span.pl-short', DEFS[k].short)] : words(label(k)));
    const head = h('tr', h('th.num.pl-rank', '#'), h('th.pl-name', 'Player', seasonMode ? null : tip('A gold star marks a winner.')), cols.map(k => {
      const th = h('th.num' + (WIDE.has(k) ? '.pl-wide' : ''), {
        onclick: e => {
          if (e.target.closest('.q')) return;
          state.sort[g.id + seasonMode] = { key: k, asc: sort.key === k ? !sort.asc : !!DEFS[k].lowGood };
          state.scroll = 0; draw();
        },
      }, headLabel(k), DEFS[k].why ? tip(DEFS[k].why) : null);
      if (k === sort.key) th.classList.add('sorted', ...(sort.asc ? ['asc'] : []));
      return th;
    }));
    const tbody = h('tbody', list.map((r, i) => {
      const tr = h('tr', { onclick: () => { location.hash = playerHref(r.id); } },
        h('td.num.pl-rank.muted', i + 1),
        h('td.pl-name', h('a', { href: playerHref(r.id) }, r.name), r.win && !seasonMode ? h('span.pl-crown', { title: 'Winner' }, '★') : null));
      for (const k of cols) {
        const [main, small] = cellParts(r, k);
        const value = h('span', main), c = cellColor(r, k);
        if (c) value.style.color = c;
        const td = h('td.num' + (WIDE.has(k) ? '.pl-wide' : '') + (CASES[k] ? '.pl-rate' : ''), value, small ? h('small', small) : null);
        if (!qualifies(r, k)) td.classList.add('muted');
        tr.append(td);
      }
      return tr;
    }));
    const scroller = h('div.scroll.pl-scroll', h('table.t.pl-table', h('thead', head), tbody));
    scroller.addEventListener('scroll', () => { state.scroll = scroller.scrollTop; }, { passive: true });
    const empty = list.length ? null : h('p.muted.pl-empty', 'No players match.');

    const leaders = h('aside.panel.pl-leaders', h('h2', seasonMode ? `Season ${state.season} leaders` : 'Leaders'), g.leaders.map(k => {
      const top = sortRows(filterRows(rows, state).filter(r => r[k] != null && qualifies(r, k) && (k === 'idx' || r[k] > 0)), k, false);
      // Top five, but never cut a tie in half: show the whole tied group if it is small, else just count it.
      let shown = top.slice(0, 5), tied = null;
      if (top.length > 5 && top[5][k] === top[4][k]) {
        const first = top.findIndex(r => r[k] === top[4][k]), size = top.filter(r => r[k] === top[4][k]).length;
        if (first + size <= 7) shown = top.slice(0, first + size);
        else if (first > 0) { shown = top.slice(0, first); tied = `${size} tied on ${cellParts(top[4], k)[0]}`; }
        else tied = `+${size - 5} more tied`;
      }
      const max = Math.max(...shown.map(r => Math.abs(r[k])), 0) || 1;
      return h('div.pl-lead', h('h3', label(k), DEFS[k].why ? tip(DEFS[k].why) : null),
        shown.length ? shown.map(r => h('a.pl-lead-row', { href: playerHref(r.id) },
          h('span.pl-lead-name', r.name), h('span.pl-lead-bar', h('i', { style: `width:${Math.max(2, Math.abs(r[k]) / max * 100)}%` })),
          h('span.num', cellParts(r, k)[0], cellParts(r, k)[1] ? h('small', ' ' + cellParts(r, k)[1].replace(/^\//, 'of ')) : null))) : h('p.muted', 'None.'),
        tied ? h('p.muted.pl-tied', tied) : null);
    }));

    body.replaceChildren(h('section.panel.pl-main', scroller, empty), leaders);
    scroller.scrollTop = state.scroll;
  }
  draw();
}
