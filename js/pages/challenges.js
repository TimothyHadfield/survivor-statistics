// Challenges tab: #/challenges/<section>. Data: data/challenges.json (scripts/derive-challenges.mjs).
// Definitions and sources: docs/challenges-notes.md.
import { loadJSON, core, h, fmt, pct, playerLink, seasonLink, help, scaleColor, table, barChart, lineChart, panel } from '../ui.js';

const SECTIONS = [['records', 'Records'], ['types', 'Types'], ['who', 'Who wins'], ['matter', 'Does it matter'], ['tribes', 'Tribes']];
// Kept between visits so Back lands where you were.
const state = { scope: 'career', kind: 'puzzle', rec: 0, back: null };
const MIN_RATE = { career: 10, season: 6 };

let cssReady;
function loadCss() {
  cssReady ??= new Promise(done => {
    const link = h('link', { rel: 'stylesheet', href: 'css/challenges.css?v=1' });
    link.onload = link.onerror = done;
    document.head.append(link);
  });
  return cssReady;
}

export async function render(el, params) {
  const [C, D] = await Promise.all([core(), loadJSON('data/challenges.json'), loadCss()]);
  const fromLink = SECTIONS.some(s => s[0] === params[0]);
  let sec = fromLink ? params[0] : 'records';
  if (!fromLink) state.back = null;
  const ctx = makeCtx(C, D);
  const draw = { records: () => records(ctx), types: () => types(ctx), who: () => who(ctx), matter: () => matter(ctx), tribes: () => tribes(ctx) };

  // The shell scrolls #view; el is a host div inside it.
  const scroller = el.closest('#view') || el;
  const body = h('div.ch-body');
  const seg = h('div.seg', SECTIONS.map(([k, label]) => h('button', { 'data-k': k, onclick: () => show(k) }, label)));
  const show = k => {
    sec = k;
    for (const b of seg.children) b.classList.toggle('on', b.dataset.k === k);
    history.replaceState(null, '', '#/challenges/' + k);
    body.replaceChildren(draw[k]());
  };
  const root = h('div.ch',
    // Remember the scroll spot when leaving through a link, so Back returns to it.
    { onclick: e => { if (e.target.closest('a[href]')) state.back = { sec, top: scroller.scrollTop }; } },
    h('div.bar', h('h1', 'Challenges'), seg,
      h('span.muted.ch-meta', `${fmt(D.meta.challenges)} challenges · ${D.meta.seasons} seasons`)),
    body);
  el.append(root);
  show(sec);
  if (state.back?.sec === sec) scroller.scrollTop = state.back.top;
  state.back = null;
}

// ---------- shared bits ----------
const SUFFIX = /\s+(Jr\.?|Sr\.?|II|III|IV)$/;
function makeCtx(C, D) {
  const P = C.players;
  const dn = id => {
    const p = P[id], last = p.full.replace(SUFFIX, '').split(' ').at(-1);
    const first = p.name.replace(/\s[A-Z]\.$/, '');
    return first.includes(last) ? first : first + ' ' + last;
  };
  const rowOf = (a, perSeason) => {
    const o = { id: a[0], vs: perSeason ? a[1] : null, name: dn(a[0]) };
    D.cols.forEach((c, i) => { o[c] = a[i + 2]; });
    return o;
  };
  return {
    C, D, P, dn,
    career: D.players.map(a => rowOf(a, false)),
    seasons: D.ps.map(a => rowOf(a, true)),
    pl: id => playerLink(id, dn(id)),
    short: id => playerLink(id, P[id].name),
  };
}
const cPlayer = { key: 'name', label: 'Player', cell: r => playerLink(r.id, r.name) };
const cSeason = { key: 'vs', label: 'Season', cell: r => seasonLink(r.vs) };
const num = (key, label, extra = {}) => ({ key, label, num: true, fmt: v => fmt(v), ...extra });
const rate = (key, label, extra = {}) => ({ key, label, num: true, fmt: v => v == null ? '–' : pct(v, 0), ...extra });
const list = (cols, rows, sort, limit = 30, cls = '') => h('div.scroll.ch-list' + cls, table(cols, rows, { sort, limit }));
const by = (...keys) => (a, b) => { for (const [k, dir] of keys) { if (a[k] !== b[k]) return (a[k] < b[k] ? -1 : 1) * dir; } return 0; };
const hero = (value, label, small) => h('div.ch-hero', h('b', value), h('span', label), h('small', small));
const joinNodes = (nodes, sep = ', ') => nodes.flatMap((n, i) => i ? [sep, n] : [n]);
const note = text => h('p.muted.ch-note', text);
const times = v => v == null ? '–' : v.toFixed(2) + '×';
const sn = vs => +vs.slice(2);

// ---------- 1. Records ----------
function records(ctx) {
  const { career, seasons, D, short } = ctx;
  const wrap = h('div');
  const topII = Math.max(...seasons.map(r => r.ii));
  const holders = seasons.filter(r => r.ii === topII).sort(by(['vs', 1]));
  const topCareer = [...career].sort(by(['ii', -1]))[0];
  const topStreak = Math.max(...D.streaks.map(s => s[2]));
  const streakers = D.streaks.filter(s => s[2] === topStreak);
  const topDuel = [...career].sort(by(['duW', -1]))[0];
  wrap.append(h('div.ch-heroes',
    hero(topII, 'Immunities, one season', joinNodes(holders.map(r => short(r.id)))),
    hero(topCareer.ii, 'Immunities, career', short(topCareer.id)),
    hero(topStreak, 'Immunities in a row', joinNodes(streakers.map(s => short(s[0])))),
    hero(topDuel.duW, 'Duel wins', short(topDuel.id))));

  const grid = h('div.ch-grid');
  const scopeSeg = h('div.seg', [['career', 'Career'], ['season', 'One season']].map(([k, label]) =>
    h('button', { 'data-k': k, onclick: () => { state.scope = k; fill(); } }, label)));
  wrap.append(h('div.bar', scopeSeg, h('span.muted', 'Individual and tribe results are never mixed.')), grid);

  function fill() {
    const one = state.scope === 'season', min = MIN_RATE[state.scope];
    for (const b of scopeSeg.children) b.classList.toggle('on', b.dataset.k === state.scope);
    const rows = (one ? seasons : career).map(r => ({
      ...r,
      iiR: r.iiA ? r.ii / r.iiA : null,
      indR: r.indA >= min ? r.ind / r.indA : null,
      indI: r.indX ? r.ind / r.indX : null,
    }));
    const who = one ? [cPlayer, cSeason] : [cPlayer];
    const pick = (f, ...order) => rows.filter(f).sort(by(...order));
    grid.replaceChildren(
      panel('Individual immunity', list([...who, num('ii', 'Wins'), num('iiA', 'Tries'), rate('iiR', 'Rate', { sortVal: r => r.iiA >= min ? r.iiR : null })],
        pick(r => r.ii > 0, ['ii', -1], ['iiA', 1]), 'ii'),
      { help: `Safety won alone. Tries leave out challenges sat out. Sorting by rate needs ${min} tries.` }),
      panel('Best win rate', h('div', list([...who, num('ind', 'Wins', { fmt: (v, r) => `${r.ind} of ${r.indA}` }), rate('indR', 'Rate'), num('indI', 'vs chance', { fmt: times })],
        pick(r => r.indR != null, ['indR', -1], ['indA', -1]), 'indR', 30, '.ch-short'), note(`Individual challenges, immunity or reward. At least ${min} tries.`)),
      { help: 'vs chance compares wins with even odds. It is fairer than rate, because late challenges have fewer players.' }),
      panel('Individual reward', list([...who, num('ir', 'Wins'), num('irA', 'Tries')],
        pick(r => r.ir > 0, ['ir', -1], ['irA', 1]), 'ir'),
      { help: 'Rewards won alone. Rewards a winner shared with friends count only for the winner.' }),
      panel('Tribe and team wins', list([...who, num('trW', 'Tribe', { fmt: (v, r) => `${r.trW} of ${r.trA}` }), num('tmW', 'Team', { fmt: (v, r) => r.tmA ? `${r.tmW} of ${r.tmA}` : '–' })],
        pick(r => r.trW + r.tmW > 0, ['trW', -1], ['trA', 1]), 'trW'),
      { help: 'Tribe is before the merge, team is random teams after it. Only challenges the player took part in.' }),
      panel('Immunity streaks', list([cPlayer, cSeason, num('len', 'In a row')],
        D.streaks.map(s => ({ id: s[0], name: ctx.dn(s[0]), vs: s[1], len: s[2] })), 'len'),
      { help: 'Individual immunities in a row within one season. Sitting out or losing ends the streak.' }),
      panel('Never won alone', list([...who, num('indA', 'Tries'), num('ind', 'Wins')],
        pick(r => r.ind === 0 && r.indA > 0, ['indA', -1]), 'indA'),
      { help: 'Most individual challenges entered without one win. Winning the game does not need one.' }),
      panel('Sat out most', list([...who, num('sit', 'Sat out')],
        pick(r => r.sit > 0, ['sit', -1]), 'sit'),
      { help: 'A bigger tribe must bench players. Who gets benched shows who the tribe rated weakest.' }),
      panel('Duels', list([...who, num('duW', 'Won'), num('duS', 'Survived'), num('duA', 'Duels')],
        pick(r => r.duA > 0, ['duW', -1], ['duS', -1]), 'duW'),
      { help: 'Redemption Island and Edge of Extinction. Survived also counts three-way duels where only last place left.' }),
    );
  }
  fill();
  return wrap;
}

// ---------- 2. Challenge types ----------
function types(ctx) {
  const { D, P, pl } = ctx, T = D.types;
  const wrap = h('div.ch-grid.two');
  const flagBars = barChart(T.flags.map(f => ({ label: `${f.label} (${fmt(f.n)})`, value: f.n / T.total, title: `${f.label}: ${fmt(f.n)} of ${fmt(T.total)}` })),
    { fmtV: v => pct(v), max: 1 });
  const heat = h('table.t.ch-heat',
    h('thead', h('tr', h('th', 'Kind'), T.eras.map(e => h('th.num', e.label)))),
    h('tbody',
      T.flags.map(f => h('tr', h('td', f.label), T.eras.map(e => {
        const s = e.share[f.k];
        return h('td.num', { style: `background:hsl(28 89% 55% / ${Math.min(0.8, s).toFixed(2)})`, title: `${Math.round(s * e.n)} of ${e.n}` }, pct(s));
      }))),
      h('tr.muted', h('td', 'Challenges'), T.eras.map(e => h('td.num', fmt(e.n))))));

  // One kind at a time: its share by season, and who is best at it.
  const kindSeg = h('div.seg.ch-kinds', T.flags.map(f => h('button', { 'data-k': f.k, onclick: () => { state.kind = f.k; fillKind(); } }, f.label)));
  const chartBox = h('div'), bestBox = h('div');
  function fillKind() {
    const f = T.flags.find(x => x.k === state.kind) || T.flags[0];
    for (const b of kindSeg.children) b.classList.toggle('on', b.dataset.k === f.k);
    const pts = T.bySeason[f.k].map((s, i) => ({ x: i + 1, y: s * 100, label: `S${i + 1}: ${Math.round(s * 100)}%` }));
    chartBox.replaceChildren(
      h('h3', `${f.label}: share by season`),
      lineChart([{ name: f.label, points: pts }], { width: 520, height: 210, yMin: 0, yMax: Math.max(20, Math.ceil(Math.max(...pts.map(p => p.y)) / 10) * 10), xLabel: 'Season' }),
      note(`Percent of each season's challenges. ${fmt(f.n)} in all.`));
    const b = T.best[f.k], rows = b.rows.map(([id, w, a]) => ({ id, name: ctx.dn(id), w, a, r: w / a }));
    bestBox.replaceChildren(
      h('h3', `Best at ${f.label.toLowerCase()}`),
      rows.length >= 3
        ? list([cPlayer, num('w', 'Wins'), num('a', 'Tries'), rate('r', 'Rate')], rows.sort(by(['r', -1], ['w', -1])), 'r', 40, '.ch-short')
        : h('div.ch-list.ch-short', h('p.muted', `Too few players with ${D.meta.minType} tries.`)),
      note(`Individual challenges only (${fmt(b.n)}). At least ${D.meta.minType} tries.`));
  }
  fillKind();

  const subBars = barChart(T.sub.map(s => ({ label: s.label, value: s.n })), { barH: 14 });

  // Reused challenges.
  const recSel = h('select', { onchange: e => { state.rec = +e.target.value; fillRec(); } },
    D.recurring.map((r, i) => h('option', { value: i, selected: i === state.rec }, `${r.name} (${r.n})`)));
  const recBox = h('div');
  function fillRec() {
    const r = D.recurring[state.rec] || D.recurring[0];
    const count = {};
    for (const u of r.runs) for (const id of u.ids || []) count[id] = (count[id] || 0) + 1;
    const multi = Object.entries(count).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const rows = r.runs.map(u => ({ ...u, n: sn(u.vs) }));
    recBox.replaceChildren(
      h('p.ch-note', `Used ${r.n} times, seasons ${rows[0].n}–${rows.at(-1).n}.`,
        multi.length ? [' Won more than once: ', ...joinNodes(multi.map(([id, n]) => h('span', pl(id), ` (${n})`))), '.'] : null),
      list([
        { key: 'n', label: 'Season', cell: u => seasonLink(u.vs) },
        num('ep', 'Ep'),
        { key: 'kind', label: 'Played as' },
        { key: 'type', label: 'For' },
        { key: 'win', label: 'Won by', cell: u => u.ids?.length ? h('span', joinNodes(u.ids.map(id => playerLink(id, P[id].name)))) : (u.tribes?.join(', ') || '–') },
      ], rows, null, 0, '.ch-short'));
  }
  fillRec();
  const topRec = barChart(D.recurring.slice(0, 12).map(r => ({ label: r.name, value: r.n })), { barH: 14 });

  wrap.append(
    panel('Most common', flagBars, { help: 'A challenge is usually several kinds at once, so the shares add up to more than 100%.' }),
    panel('Mix by era', h('div.scroll', heat), { help: 'Shows how the show changed its challenges: more balance and puzzles, fewer strength contests and quizzes.' }),
    panel('One kind', h('div', h('div.bar', kindSeg), h('div.ch-split', chartBox, bestBox)),
      { wide: true, help: 'Best lists count only individual challenges, so a tribe cannot carry anyone.' }),
    panel('Reused challenges', h('div', h('div.bar', recSel), recBox),
      { help: 'The show repeats its favourite challenges. Winners of the same one can be compared directly.' }),
    panel('Most reused', h('div', topRec, h('h3.ch-gap', 'Common parts'), subBars),
      { help: 'Counts of challenges, all 50 seasons. Parts are the building blocks inside a challenge.' }),
  );
  return wrap;
}

// ---------- 3. Who wins ----------
function who(ctx) {
  const W = ctx.D.who;
  const wrap = h('div');
  const idx = a => a && a[2] ? a[0] / a[2] : null;
  const color = v => scaleColor(v, 0.6, 1.4);
  const cell = a => a ? h('span', h('b', { style: `color:${color(idx(a))}` }, times(idx(a))), h('span.muted.ch-n', ` ${fmt(a[0])} of ${fmt(a[1])}`)) : '–';
  const G = [['Female', 'Women'], ['Male', 'Men']];
  wrap.append(h('div.ch-heroes.two',
    ...G.map(([k, label]) => {
      const a = W.gender[k];
      return hero(h('span', { style: `color:${color(idx(a))}` }, times(idx(a))), label,
        `${fmt(a[0])} wins in ${fmt(a[1])} tries (${pct(a[0] / a[1], 1)}). Even odds: ${fmt(a[2], 0)} wins.`);
    })));
  wrap.append(h('div.bar', h('span.muted', `Individual challenges only (${fmt(W.n)}). 1.00× means winning as often as chance.`,
    help('Later challenges have fewer players, so raw win rates mislead. Each number compares wins with what even odds would give.'))));

  const flat = (labels, get) => labels.map(([k, label]) => { const a = get(k); return { label, w: a[0], n: a[1], r: a[0] / a[1], x: a[2], i: idx(a) }; });
  const cols = first => [{ key: 'label', label: first }, num('w', 'Wins'), num('n', 'Tries'), rate('r', 'Rate', { fmt: v => pct(v, 1) }),
    num('x', 'Even odds', { fmt: v => fmt(v, 0) }), { key: 'i', label: 'vs chance', num: true, fmt: times, color }];
  const kindLabel = Object.fromEntries(ctx.D.types.flags.map(f => [f.k, f.label]));
  const pivot = (first, rowsDef, colsDef, get) => table(
    [{ key: 'label', label: first }, ...colsDef.map(([k, label]) => ({ key: k, label, cell: r => cell(r[k]), sortVal: r => idx(r[k]) }))],
    rowsDef.map(([rk, label]) => ({ label, ...Object.fromEntries(colsDef.map(([ck]) => [ck, get(rk, ck)])) })));

  wrap.append(h('div.ch-grid.two',
    panel('By age', h('div.scroll', table(cols('Age'), flat(W.ageBands.map(b => [b, b]), k => W.age[k]))),
      { help: 'Age when the season was filmed. Shows whether youth is the edge people assume.' }),
    panel('By stage', h('div.scroll', pivot('Players left', W.stages.map(s => [s, s.replace(' left', '')]), G, (s, g) => W.stage[s + '|' + g])),
      { help: 'Tells whether the gap between women and men holds from the merge to the end.' }),
    panel('By kind', h('div.scroll', pivot('Kind', W.types.map(k => [k, kindLabel[k]]), G, (k, g) => W.typeGender[k + '|' + g])),
      { help: 'A challenge can be several kinds at once. Shows where each group does best.' }),
    panel('Kind and age', h('div.scroll', pivot('Kind', W.types.map(k => [k, kindLabel[k]]), W.age3.map(a => [a, a]), (k, a) => W.typeAge[k + '|' + a])),
      { help: 'Checks the usual belief that older players win puzzles and younger ones win endurance.' }),
  ));
  return wrap;
}

// ---------- 4. Does it matter ----------
function matter(ctx) {
  const { D, pl, short } = ctx, M = D.matter;
  const wrap = h('div');
  const zero = M.winners.filter(w => w[2] === 0);
  const finalWon = M.finalImm.filter(f => f[2]).length;
  const finalEven = M.finalImm.reduce((s, f) => s + f[1].length / f[3], 0);
  wrap.append(h('div.ch-heroes',
    hero(`${zero.length} of ${M.winners.length}`, 'Winners, no immunity', 'Won the season without one individual immunity.'),
    hero(`${finalWon} of ${M.finalImm.length}`, 'Final immunity, then won', `Even odds among those left: about ${fmt(finalEven, 0)}.`),
    hero(`${M.beast.all[0]} of ${M.beast.all[1]}`, 'Leaders out on a loss', `Even odds: about ${fmt(M.beast.x, 0)}.`),
    hero(fmt(M.groups.Winners.ii / M.groups.Winners.n, 1), 'Immunities per winner', `Other finalists ${fmt(M.groups['Other finalists'].ii / M.groups['Other finalists'].n, 1)}, jury ${fmt(M.groups.Jury.ii / M.groups.Jury.n, 1)}.`)));
  wrap.append(h('div.bar', h('span.muted', 'These describe what happened. They do not show that winning challenges causes anything.')));

  // Under 10 wins is too few to call a rate.
  const groupRows = Object.entries(M.groups).map(([label, g]) => ({ label, ...g, each: g.ii / g.n, iiR: g.ii >= 10 ? g.ii / g.iiA : null, i: g.ind >= 10 ? g.ind / g.indX : null, tiR: g.tiW / g.tiA }));
  const withN = (v, a, b) => v == null ? '–' : h('span', pct(v, 0), h('span.muted.ch-n', ` ${fmt(a)} of ${fmt(b)}`));
  const dist = [0, 1, 2, 3, 4, 5, 6, 7].map(k => ({ label: k + (k === 1 ? ' win' : ' wins'), value: M.winners.filter(w => w[2] === k).length })).filter((x, i, a) => a.slice(i).some(y => y.value));
  const lossOrder = ['0–1', '2', '3', '4', '5+'];

  wrap.append(h('div.ch-grid.two',
    panel('Winners and the rest', h('div.scroll', table([
      { key: 'label', label: 'Group' }, num('n', 'Players'),
      num('each', 'Each', { fmt: v => fmt(v, 2) }),
      { key: 'iiR', label: 'Win rate', num: true, cell: r => withN(r.iiR, r.ii, r.iiA) },
      { key: 'i', label: 'vs chance', num: true, fmt: times, color: v => scaleColor(v, 0.6, 1.4) },
      { key: 'tiR', label: 'Tribe immunity', num: true, cell: r => withN(r.tiR, r.tiW, r.tiA) },
    ], groupRows)),
    { wide: true, help: 'Individual immunity wins per player, then the win rate. Winners play more late challenges with fewer rivals; "vs chance" removes that.' }),
    panel('Winners by immunity wins', h('div', barChart(dist, { fmtV: v => fmt(v) }),
      h('p.ch-note', 'No individual immunity: ', joinNodes(zero.map(w => h('span', short(w[0]), ' ', seasonLink(w[1])))), '.')),
    { help: 'Shows how many winners needed the necklace. About one in four never held it.' }),
    panel('Final immunity', list([
      { key: 'n', label: 'Season', cell: r => seasonLink(r.vs) },
      { key: 'who', label: 'Won it', cell: r => h('span', joinNodes(r.ids.map(pl))) },
      num('left', 'Left'),
      { key: 'won', label: 'Title', cell: r => r.won ? h('span.chip.win', 'Won') : h('span.muted', 'No') },
    ], M.finalImm.map(f => ({ vs: f[0], n: sn(f[0]), ids: f[1], who: ctx.dn(f[1][0]), won: f[2], left: f[3] })), null, 0),
    { help: 'The last individual immunity of each season, and whether its winner took the title.' }),
    panel('Tribe losses, then what', h('div.scroll', table([
      { key: 'label', label: 'Losses' }, num('n', 'Players'),
      { key: 'finR', label: 'Reached final', num: true, cell: r => withN(r.fin / r.n, r.fin, r.n), sortVal: r => r.fin / r.n },
      { key: 'winR', label: 'Won', num: true, cell: r => withN(r.win / r.n, r.win, r.n), sortVal: r => r.win / r.n },
      num('place', 'Avg place', { fmt: v => fmt(v, 1) }),
    ], lossOrder.filter(k => M.lossBuckets[k]).map(k => ({ label: k, ...M.lossBuckets[k] })))),
    { help: 'Players who reached the merge, grouped by tribal immunity losses before it. Tests whether a losing tribe sinks its members.' }),
    panel('Leaders who lose', h('div',
      note(`First time it happened in a season: ${M.beast.first[0]} of ${M.beast.first[1]} went home.`),
      list([cPlayer, cSeason, num('wins', 'Wins'), num('ep', 'Ep'),
        { key: 'out', label: 'That round', cell: r => r.out ? h('span.chip', 'Out') : h('span.muted', 'Safe') }],
      M.beast.list.map(b => ({ id: b[0], name: ctx.dn(b[0]), vs: b[1], wins: b[2], ep: b[3], out: b[4] })), null, 0, '.ch-short')),
    { help: 'The sole leader in individual immunity wins (two or more) loses a challenge. Were they voted out before the next one?' }),
  ));
  return wrap;
}

// ---------- 5. Tribes ----------
function tribes(ctx) {
  const MIN = 4;
  const rows = ctx.D.tribes.map(t => ({ vs: t[0], n: sn(t[0]), tribe: t[1], w: t[2], l: t[3], r: t[2] + t[3] ? t[2] / (t[2] + t[3]) : null, rw: t[4], rl: t[5], three: t[6] }));
  const full = rows.filter(r => r.w + r.l >= MIN);
  const best = [...full].sort(by(['r', -1], ['w', -1])), worst = [...full].sort(by(['r', 1], ['l', -1]));
  const cTribe = { key: 'tribe', label: 'Tribe', cell: r => h('span', r.tribe, r.three ? h('span.muted.ch-n', ' 3 tribes') : null) };
  const cS = { key: 'n', label: 'Season', cell: r => seasonLink(r.vs) };
  const rec = { key: 'w', label: 'Immunity', num: true, fmt: (v, r) => `${r.w}–${r.l}` };
  const rr = rate('r', 'Rate', { color: v => scaleColor(v, 0, 1) });
  const perfect = full.filter(r => r.l === 0).length, winless = full.filter(r => r.w === 0).length;
  const wrap = h('div');
  wrap.append(h('div.ch-heroes.two',
    hero(winless, 'Never won immunity', joinNodes(worst.filter(r => r.w === 0).map(r => h('span', r.tribe, ' ', seasonLink(r.vs))))),
    hero(perfect, 'Never lost immunity', joinNodes(best.filter(r => r.l === 0).map(r => h('span', r.tribe, ' ', seasonLink(r.vs)))))));
  wrap.append(h('div.ch-grid.two',
    panel('Worst records', list([cTribe, cS, rec, rr], worst, null, 15, '.ch-short'),
      { help: `Tribal immunity before the merge, win–loss. A tribe keeps its name through swaps. At least ${MIN} challenges.` }),
    panel('Best records', list([cTribe, cS, rec, rr], best, null, 15, '.ch-short'),
      { help: 'With three tribes, two usually win immunity, so those records run high.' }),
    panel('Every tribe', list([cTribe, cS, num('w', 'Imm. won'), num('l', 'Imm. lost'), rr, num('rw', 'Rewards won'), num('rl', 'Rewards lost')], rows, null, 0, '.ch-tall'),
      { wide: true, help: 'Tap a heading to sort. Reward and immunity are counted apart.' }),
  ));
  return wrap;
}
