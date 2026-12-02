// Tribes: how starting tribes, swaps and the merge shape who survives. Data: data/tribes.json (scripts/derive-tribes.mjs).
// Definitions live in docs/tribes-notes.md. Section is kept in the hash (#/tribes/merge) so Back returns to it.
import { loadJSON, core, h, fmt, pct, playerLink, seasonLink, help, scaleColor, table, svg, lineChart, panel } from '../ui.js';

const CSS_V = '1';
const SECTIONS = [['tribes', 'Tribes'], ['winning', 'Winning'], ['merge', 'Merge'], ['swaps', 'Swaps'], ['loyalty', 'Loyalty'], ['format', 'Format']];
let basis = 'orig';        // merge section: count by starting tribe or by last tribe before the merge

function loadCss() {
  if (document.querySelector('link[data-tribes]')) return Promise.resolve();
  return new Promise(done => {
    const l = h('link', { rel: 'stylesheet', href: `css/tribes.css?v=${CSS_V}`, 'data-tribes': '' });
    l.onload = l.onerror = done;
    setTimeout(done, 1500);
    document.head.append(l);
  });
}

export async function render(el, params) {
  await loadCss();
  const [d, c] = await Promise.all([loadJSON('data/tribes.json'), core()]);
  const ctx = makeCtx(d, c);
  let cur = SECTIONS.some(s => s[0] === params[0]) ? params[0] : 'tribes';
  const body = h('div.tr-body');
  const seg = h('div.seg.tr-seg', SECTIONS.map(([key, label]) => h('button', {
    'data-k': key, onclick: () => { cur = key; history.replaceState(null, '', '#/tribes/' + key); draw(); },
  }, label)));
  const draw = () => {
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === cur));
    body.replaceChildren(VIEWS[cur](ctx));
  };
  el.append(h('div.bar', seg), body);
  draw();
}

// ---------- shared bits ----------
function makeCtx(d, c) {
  const seasonBy = Object.fromEntries(c.seasons.map(s => [s.vs, s]));
  const name = id => c.players[id]?.name || id;
  const dot = (vs, t) => h('span.tr-dot', { style: `background:${d.colors[vs]?.[t] || 'var(--muted)'}` });
  const tribe = (vs, t) => t ? h('span.tr-tribe', dot(vs, t), t) : h('span.muted', '–');
  // "S10 Palau"; the numbered seasons (41 on) have no other name, so just "S41"
  const season = vs => {
    const a = seasonLink(vs, /^(Season|Survivor) \d+$/.test(seasonBy[vs].name) ? `S${seasonBy[vs].n}` : `S${seasonBy[vs].n} ${seasonBy[vs].name}`);
    a.className = 'tr-season';
    return a;
  };
  /** Merge-day groups, biggest first; the winner's group gets a star. */
  const split = (vs, groups, win) => h('span.tr-split', groups.map(g => h('span.tr-tribe', dot(vs, g.t), `${g.t} ${g.n}`, g.t === win ? h('span.tr-star', { title: 'The winner’s tribe' }, ' ★') : null)));
  return { d, c, name, dot, tribe, season, split, player: id => playerLink(id, name(id)) };
}
const of = (k, n) => `${fmt(k)} of ${fmt(n)}`;
const rate = (k, n) => n ? `${of(k, n)} (${pct(k / n)})` : '–';
const pts = (x, d = 0) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x * 100).toFixed(d);
/** Big number with a short label; sub = the counts behind it. */
const stat = (big, label, sub, extra) => h('div.tr-stat', h('b', big), h('span.tr-lab', label), sub ? h('span.tr-sub', sub) : null, extra || null);
/** "Holds up" only when the season-resampled interval for a difference stays on one side of zero. */
function verdict(ci, unit = 'points') {
  const holds = ci[0] > 0 || ci[1] < 0;
  return h('span.chip.tr-verdict' + (holds ? '.yes' : ''), holds ? 'Holds up' : 'About the same',
    help(`Seasons resampled 2,000 times: the gap ranged from ${pts(ci[0], 1)} to ${pts(ci[1], 1)} ${unit}. It holds up only if that range excludes zero.`));
}
const scroll = node => h('div.scroll', node);
const recordText = t => t.w + t.l ? `${t.w}–${t.l}` : '–';

// ---------- 1. every starting tribe ----------
function viewTribes({ d, tribe, season, player }) {
  const rated = d.tribes.filter(t => t.w + t.l >= 4);
  const best = [...rated].sort((a, b) => b.pct - a.pct || (b.w + b.l) - (a.w + a.l)).slice(0, 6);
  const worst = [...rated].sort((a, b) => a.pct - b.pct || (b.w + b.l) - (a.w + a.l)).slice(0, 6);
  const list = rows => h('table.t.tr-mini',
    h('thead', h('tr', h('th', 'Tribe'), h('th', 'Season'), h('th.num', 'Record'), h('th.num', 'Merged'))),
    h('tbody', rows.map(t => h('tr',
      h('td', tribe(t.vs, t.t), t.win ? h('span.tr-star', { title: 'Produced the winner' }, ' ★') : null), h('td', season(t.vs)),
      h('td.num', { style: `color:${scaleColor(t.pct, 0, 1)}` }, recordText(t)), h('td.num', `${t.merge} of ${t.size}`)))),
  );
  const starNote = () => h('p.tr-note', h('span.tr-star', '★'), ' produced the season’s winner');
  const head = t => stat(recordText(t), h('span', tribe(t.vs, t.t), ' · ', season(t.vs)), `${t.merge} of ${t.size} made the merge`);
  const recHelp = 'Tribal immunity challenges won–lost before any swap or the merge. After a swap the name stays but the people change.';
  const cols = [
    { key: 't', label: 'Tribe', cell: r => tribe(r.vs, r.t) },
    { key: 'n', label: 'Season', num: false, cell: r => season(r.vs), sortVal: r => r.n },
    { key: 'size', label: 'Size', num: true },
    { key: 'pct', label: 'Record', num: true, help: recHelp, fmt: (v, r) => recordText(r), color: v => scaleColor(v, 0, 1), sortVal: r => r.pct == null ? null : r.pct * 100 + (r.w + r.l) / 100 },
    { key: 'merge', label: 'Merge', num: true, help: 'Members who played on the merged tribe, including players who came back from Redemption Island or the Edge.', fmt: (v, r) => `${v} of ${r.size}`, sortVal: r => r.merge / r.size },
    { key: 'jury', label: 'Jury', num: true, help: 'Jurors plus finalists. On Edge of Extinction seasons everyone on the Edge sat on the jury.' },
    { key: 'final', label: 'Final', num: true },
    { key: 'win', label: 'Winner', cell: r => r.win ? player(r.win) : h('span.muted', '–'), sortVal: r => r.win ? 1 : 0 },
    { key: 'place', label: 'Avg finish', num: true, help: 'Average final placement of its members (1 = winner). Lower is better.', fmt: v => fmt(v, 1), color: v => scaleColor(v, 6, 14, false) },
  ];
  return h('div.grid',
    panel('Best record', h('div', head(best[0]), list(best.slice(1)), starNote()), { help: recHelp + ' Needs 4+ challenges to rank here.' }),
    panel('Worst record', h('div', head(worst[0]), list(worst.slice(1)), starNote())),
    panel(`All ${d.tribes.length} starting tribes`, scroll(table(cols, d.tribes, { sort: 'n', asc: true })), { wide: true }),
  );
}

// ---------- 2. does a winning tribe help you ----------
function viewWinning({ d }) {
  const w = d.winning, B = w.best, W = w.worst;
  const m = d.merge.orig;
  // one column per kind of tribe, so it fits a phone: the rate, with its counts underneath
  const kinds = [['Best', B], ['Middle', w.middle], ['Worst', W], ['Tied', w.tied]];
  const share = (k, n, d = 0) => [pct(k / n, d), h('span.tr-sub', of(k, n))];
  const bucketRows = [
    ['Tribes', b => fmt(b.tribes)],
    ['Players', b => fmt(b.members)],
    ['Made the merge', b => share(b.merge, b.members)],
    ['Made the final', b => share(b.final, b.members)],
    ['Won', b => share(b.win, b.members, 1)],
    ['Avg finish', b => fmt(b.place, 1), 'Average final placement (1 = winner). Lower is better.'],
  ];
  const buckets = h('table.t.tr-cmp.tr-cmp4', h('thead', h('tr', h('th', ''), kinds.map(([label]) => h('th.num', label)))),
    h('tbody', bucketRows.map(([label, f, why]) => h('tr', h('td', label, why ? help(why) : null), kinds.map(([, b]) => h('td.num.tr-on', f(b)))))));
  const two = d.tribes.filter(t => t.rank), sc = k => two.filter(t => (d.seasons.find(s => s.vs === t.vs).k === 2) === k)
    .map(t => ({ x: t.pct * 100, y: t.merge / t.size * 100, label: `${t.t} (S${t.n}): ${recordText(t)}, ${t.merge} of ${t.size} merged` }));
  const chart = lineChart([{ name: '2 tribes', color: 'var(--accent)', points: sc(true) }, { name: '3+ tribes', color: 'var(--accent2)', points: sc(false) }],
    { lines: false, xLabel: 'immunity challenges won, %', yMin: 0, yMax: 100 });
  return h('div.grid',
    panel('Where winners come from', h('div.tr-stats',
      stat(of(w.winnerFromBest.k, w.winnerFromBest.n), 'winners from the best-record tribe', `headcount alone: ${fmt(w.winnerFromBest.exp, 1)}`, verdict(w.winnerFromBest.ci)),
      stat(of(w.winnerFromWorst.k, w.winnerFromWorst.n), 'winners from the worst-record tribe', `headcount alone: ${fmt(w.winnerFromWorst.exp, 1)}`, verdict(w.winnerFromWorst.ci)),
      stat(of(m.winMaj, m.uneven), 'winners from the biggest tribe at the merge', `headcount alone: ${fmt(m.winExp, 1)}`, verdict(m.winCI)),
    ), { wide: true, help: 'Record = tribal immunity before any swap. Only seasons with 3+ such challenges and one clear best or worst tribe count.' }),
    panel('Best vs worst tribe', h('div.tr-stats',
      stat(`${pct(B.merge / B.members)} vs ${pct(W.merge / W.members)}`, 'made the merge', `${of(B.merge, B.members)} vs ${of(W.merge, W.members)}`, verdict(w.mergeDiffCI)),
      stat(`${pct(B.final / B.merge)} vs ${pct(W.final / W.merge)}`, 'of merged players reached the final', `${of(B.final, B.merge)} vs ${of(W.final, W.merge)}`, verdict(w.mergedFinalDiffCI)),
      stat(`${pct(B.win / B.merge, 1)} vs ${pct(W.win / W.merge, 1)}`, 'of merged players won', `${of(B.win, B.merge)} vs ${of(W.win, W.merge)}`, verdict(w.mergedWinDiffCI)),
    ), { help: 'The season’s single best and worst pre-swap record. The merge gap is partly built in: losing tribes vote people out.' }),
    panel('Record vs share at the merge', h('div', chart, h('div.tr-legend', h('span', 'Up: % of the tribe that made the merge'), h('span', h('i', { style: 'background:var(--accent)' }), '2-tribe seasons'), h('span', h('i', { style: 'background:var(--accent2)' }), '3+ tribe seasons'))),
      { help: 'One dot per starting tribe. With three tribes, two are safe each time, so records run higher.' }),
    panel(`By pre-swap record · ${w.seasons} seasons`, scroll(buckets), { wide: true, help: 'Tied = shared the best or worst record. Middle exists only with three or more tribes.' }),
  );
}

// ---------- 3. the merge numbers game ----------
function viewMerge(ctx) {
  const { d, split, season } = ctx;
  const wrap = h('div');
  const draw = () => {
    const m = d.merge[basis];
    const names = key => d.seasons.filter(s => s[key].sweep).map(s => `S${s.n}`).join(', ');
    const val = (main, sub) => [main, sub ? h('span.tr-sub', sub) : null];
    const metric = (label, f, why) => ({ label, why, orig: f(d.merge.orig, 'orig'), last: f(d.merge.last, 'last') });
    const cmp = [
      metric('Seasons with one biggest tribe', x => val(of(x.uneven, 50)), 'The rest merged with two or more tribes tied for biggest, so there is no majority to track.'),
      metric('First out from a smaller tribe', x => val(of(x.firstMin, x.uneven), `chance ${fmt(x.firstExp, 1)}`), 'Chance = what headcount alone predicts if everyone at the merge were equally likely to go.'),
      ...[2, 3, 4].map(k => metric(`First ${k} out, all smaller tribes`, x => val(of(x.firstK[k - 1].hit, x.firstK[k - 1].n)), k === 2 ? 'Only seasons where the smaller tribes had at least that many players.' : null)),
      metric('Winner from the biggest tribe', x => val(of(x.winMaj, x.uneven), `chance ${fmt(x.winExp, 1)}`)),
      metric('Finalists from the biggest tribe', x => val(of(x.finalists, x.finalistsAll), `chance ${fmt(x.finalistsExp, 1)}`)),
      metric('Biggest tribe later outnumbered', x => val(of(x.overtaken, x.uneven)), 'At some later point another single tribe had more players left than the merge-day biggest.'),
      metric('Clean sweeps', (x, key) => val(String(x.sweeps), names(key)), 'One tribe lost nobody until every other merged player was gone.'),
    ];
    const cmpTable = h('table.t.tr-cmp', h('thead', h('tr', h('th', ''), h('th.num', 'Starting tribe'), h('th.num', 'Last tribe', help('The tribe each player was on right before the merge, after any swaps.')))),
      h('tbody', cmp.map(r => h('tr', h('td', r.label, r.why ? help(r.why) : null), h('td.num' + (basis === 'orig' ? '.tr-on' : ''), r.orig), h('td.num' + (basis === 'last' ? '.tr-on' : ''), r.last)))));
    const rows = d.seasons.map(s => ({ ...s, b: s[basis] }));
    const cols = [
      { key: 'n', label: 'Season', cell: r => season(r.vs) },
      { key: 'groups', label: 'Split', help: 'Players per tribe on merge day, biggest first. The star marks the winner’s tribe.', cell: r => split(r.vs, r.b.groups, r.b.win), sortVal: r => r.b.maj ? r.b.majN / r.mergeN : 0 },
      { key: 'run', label: 'Safe run', num: true, help: 'Players who left after the merge before the biggest tribe lost anyone. Blank when no tribe was biggest.', fmt: (v, r) => r.b.maj ? r.b.run : '–', sortVal: r => r.b.maj ? r.b.run : null, color: (v, r) => r.b.maj ? scaleColor(r.b.run, 0, 4) : null },
      { key: 'ot', label: 'Outnumbered', num: true, help: 'Players left when another tribe first outnumbered the merge-day biggest tribe.', fmt: (v, r) => r.b.overtaken ? `at ${r.b.overtaken}` : '–', sortVal: r => r.b.overtaken || null },
      { key: 'mergeN', label: 'Merged', num: true, help: 'Players on the merged tribe on day one. New-era seasons count from the official merge, after the merge-episode vote.' },
    ];
    wrap.replaceChildren(h('div.grid',
      panel('After the merge', h('div.tr-stats',
        stat(of(m.firstMin, m.uneven), 'first out came from a smaller tribe', `headcount alone: ${fmt(m.firstExp, 1)}`, verdict(m.firstCI)),
        stat(of(m.winMaj, m.uneven), 'winners from the biggest tribe', `headcount alone: ${fmt(m.winExp, 1)}`, verdict(m.winCI)),
        stat(of(m.overtaken, m.uneven), 'biggest tribe later outnumbered'),
        stat(String(m.sweeps), h('span', 'clean sweeps', help('One tribe lost nobody until every other merged player was gone. Borneo’s Tagi over Pagong is the original.')), names(basis)),
      ), { help: 'Seasons where one tribe had the most players on merge day. "Pagonging" = the bigger tribe voting the smaller one out in order.' }),
      panel('Two ways to count', scroll(cmpTable), { help: 'Starting tribe = where each player began. Last tribe = where they were right before the merge.' }),
      panel('Every merge', scroll(table(cols, rows, { sort: 'n', asc: true })), { wide: true }),
    ));
    wrap.querySelector('.grid > .panel:nth-child(3)').classList.add('tr-tall');
  };
  const seg = h('div.seg', [['orig', 'Starting tribe'], ['last', 'Last tribe']].map(([k, label]) => h('button', { 'data-k': k, onclick: () => { basis = k; sync(); draw(); } }, label)));
  const sync = () => seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === basis));
  sync(); draw();
  return h('div', h('div.bar', h('span.muted', 'Count by'), seg), wrap);
}

// ---------- 4. swaps ----------
function viewSwaps({ d, season }) {
  const s = d.swaps, r = (a) => a[0] / a[1];
  const events = d.seasons.flatMap(x => x.swaps.map((e, i) => ({ ...e, vs: x.vs, n: x.n, i: i + 1, key: x.n * 10 + i })));
  const cols = [
    { key: 'key', label: 'Season', cell: e => season(e.vs) },
    { key: 'ep', label: 'Episode', num: true },
    { key: 'left', label: 'Players left', num: true },
    { key: 'from', label: 'Tribes', num: true, fmt: (v, e) => `${e.from} → ${e.to}` },
  ];
  const eraBars = h('div.tr-eras', s.byEra.map(e => h('div', h('span.muted', 'S' + e.label), h('div.tr-track', h('div.tr-fill', { style: `width:${e.withSwap / e.seasons * 100}%` })), h('span.num', of(e.withSwap, e.seasons)))));
  return h('div.grid',
    panel('How often', h('div.tr-stats',
      stat(of(s.seasons, 50), 'seasons had a tribe swap', `${s.events} swaps in all · ${s.twice} seasons swapped twice`),
      stat(`Episode ${s.medianEp}`, 'typical swap', `${s.medianLeft} players left (median)`),
    ), { help: 'A swap = 3+ players change tribe, or a tribe is dissolved. One-player switches, the Outcasts and the Cook Islands mutiny are not counted.' }),
    panel('Swap seasons by era', eraBars),
    panel('Outnumbered after a swap', h('div.tr-stats',
      stat(`${pct(r(s.min))} vs ${pct(r(s.maj))}`, 'voted out per tribal council: minority vs majority', `${of(s.min[0], s.min[1])} vs ${of(s.maj[0], s.maj[1])} seats`, verdict(s.diffCI)),
      stat(of(s.min[0], s.tribals), 'post-swap boots came from the minority', `headcount alone: ${fmt(s.expMin, 1)}`),
      stat(`${pct(r(s.first.min))} vs ${pct(r(s.first.maj))}`, 'first tribal council after the swap only', `${of(s.first.min[0], s.first.min[1])} vs ${of(s.first.maj[0], s.first.maj[1])} seats`, verdict(s.first.diffCI)),
    ), { wide: true, help: `Majority = the starting tribe with the most people at that tribal council. ${s.tribals} councils count; ${s.even} tied ones and ${s.joint} two-tribe councils are left out.` }),
    panel(`All ${events.length} swaps`, scroll(table(cols, events, { sort: 'key', asc: true })), { wide: true }),
  );
}

// ---------- 5. tribe loyalty in votes ----------
function viewLoyalty({ d }) {
  const L = d.loyalty;
  const gap = a => a.votes ? a.own / a.votes - a.exp / a.votes : null;
  const eraTable = phase => table([
    { key: 'label', label: 'Seasons' },
    { key: 'own', label: 'Own tribe', num: true, fmt: (v, r) => r.votes ? rate(r.own, r.votes) : '–' },
    { key: 'exp', label: 'Headcount', num: true, fmt: (v, r) => r.votes ? pct(r.exp / r.votes) : '–' },
    { key: 'gap', label: 'Gap', num: true, fmt: v => v == null ? '–' : pts(v) },
  ], L.eras.map(e => ({ label: e.label, ...e[phase], gap: gap(e[phase]) })));
  const half = (phase) => {
    const x = L.halves[phase];
    return h('p.tr-note', `Gap went from ${pts(gap(x.old))} points (seasons 1–25) to ${pts(gap(x.neu))} (26–50). `, verdict(x.ci));
  };
  // one bar per season: how far below (or above) headcount the own-tribe vote share was after the merge
  const W = 520, H = 170, L0 = 30, T = 10, B = 18, gaps = L.seasons.map(s => ({ n: s.n, g: s.merge[1] ? (s.merge[0] - s.merge[2]) / s.merge[1] * 100 : 0, s }));
  const lo = Math.min(...gaps.map(x => x.g), 0), hi = Math.max(...gaps.map(x => x.g), 0);
  const Y = v => T + (hi - v) / (hi - lo) * (H - T - B), bw = (W - L0 - 6) / 50;
  const chart = svg('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}` },
    gaps.map(x => svg('rect', { x: L0 + (x.n - 1) * bw + 1, y: Math.min(Y(0), Y(x.g)), width: bw - 2, height: Math.max(1, Math.abs(Y(x.g) - Y(0))), rx: 1.5, fill: x.g < 0 ? 'var(--accent2)' : 'var(--accent)' },
      svg('title', {}, `S${x.n}: ${x.s.merge[0]} of ${x.s.merge[1]} votes on own tribe, ${fmt(x.s.merge[2], 1)} by headcount`))),
    svg('line', { class: 'axis', x1: L0, y1: Y(0), x2: W - 4, y2: Y(0) }),
    svg('text', { x: L0 - 4, y: Y(hi) + 8, 'text-anchor': 'end' }, pts(hi / 100)), svg('text', { x: L0 - 4, y: Y(0) + 3, 'text-anchor': 'end' }, '0'), svg('text', { x: L0 - 4, y: Y(lo), 'text-anchor': 'end' }, pts(lo / 100)),
    svg('text', { x: L0, y: H - 4 }, 'S1'), svg('text', { x: W - 4, y: H - 4, 'text-anchor': 'end' }, 'S50'),
  );
  const A = L.all;
  return h('div.grid',
    panel('Votes against your own starting tribe', h('div.tr-stats',
      stat(`${pct(A.merge.own / A.merge.votes)} vs ${pct(A.merge.exp / A.merge.votes)}`, 'after the merge: actual vs headcount', `${of(A.merge.own, A.merge.votes)} votes`, verdict(L.allCI.merge)),
      stat(`${pct(A.swap.own / A.swap.votes)} vs ${pct(A.swap.exp / A.swap.votes)}`, 'in swapped tribes: actual vs headcount', `${of(A.swap.own, A.swap.votes)} votes`, verdict(L.allCI.swap)),
    ), { wide: true, help: 'Headcount = the share you would see if each voter picked at random among the others at that tribal council. Lower than headcount = loyalty.' }),
    panel('After the merge, season by season', h('div', h('div.tr-chart', chart), h('div.tr-legend', h('span', h('i', { style: 'background:var(--accent2)' }), 'spared own tribe'), h('span', h('i', { style: 'background:var(--accent)' }), 'turned on own tribe')), half('merge')),
      { wide: true, help: 'Bar = own-tribe vote share minus the headcount share, in points. Below zero means voters spared their starting tribe.' }),
    panel('After the merge', h('div', scroll(eraTable('merge'))), { help: 'First-round votes at merged tribal councils. Gap = actual minus headcount, in points.' }),
    panel('In swapped tribes', h('div', scroll(eraTable('swap')), half('swap')), { help: 'Votes at pre-merge tribal councils where people from two or more starting tribes sat together.' }),
  );
}

// ---------- 6. format changes ----------
function viewFormat({ d, season }) {
  const fmtCol = { 2: 'var(--panel2)', 3: 'var(--accent2)', 4: 'var(--accent)' };
  const strip = h('div.tr-strip', d.seasons.map(s => h('a', { href: `#/season/${s.vs}`, style: `background:${fmtCol[s.k]}`, title: `${s.k} starting tribes` }, s.n)));
  const legend = h('div.tr-legend', [2, 3, 4].map(k => h('span', h('i', { style: `background:${fmtCol[k]}` }), `${k} tribes · ${d.formats.find(f => f.k === k).seasons}`)));
  // one column per format, so it fits a phone; a format with under 5 seasons is flagged, not compared
  const metrics = [
    ['Seasons', f => [String(f.seasons), f.seasons < 5 ? h('span.tr-sub', 'too few to compare') : null]],
    ['Had a swap', f => of(f.withSwap, f.seasons)],
    ['Players at the merge', f => fmt(f.mergeN, 1), 'Average number of players on merge day.'],
    ['Biggest tribe won', f => of(f.winMaj, f.uneven), 'Winner came from the starting tribe with the most players at the merge, in seasons that had one.'],
    ['First loser lost again', f => f.fl.later >= 10 ? [of(f.fl.lostAgain, f.fl.later), h('span.tr-sub', `chance ${fmt(f.fl.chance, 1)}`)] : '–', 'Later pre-swap immunity challenges also lost by the tribe that lost the first one. Chance = one loser picked at random.'],
    ['First loser ended worst', f => f.fl.ranked >= 10 ? of(f.fl.worst, f.fl.ranked) : '–', 'Seasons where that first loser finished with the single worst pre-swap record.'],
  ];
  const byFormat = h('table.t.tr-cmp', h('thead', h('tr', h('th', ''), d.formats.map(f => h('th.num', `${f.k} tribes`)))),
    h('tbody', metrics.map(([label, f, why]) => h('tr', h('td', label, why ? help(why) : null), d.formats.map(x => h('td.num.tr-on', f(x)))))));
  const rows = d.seasons.map(s => ({ ...s, sw: s.swaps.length }));
  const sCols = [
    { key: 'n', label: 'Season', cell: s => season(s.vs) },
    { key: 'k', label: 'Tribes', num: true },
    { key: 'theme', label: 'Split by', help: 'Only what the dataset’s own description of the season says. Blank = it names no theme.', fmt: v => v || '–' },
    { key: 'sw', label: 'Swaps', num: true },
    { key: 'mergeN', label: 'At merge', num: true },
  ];
  const three = d.formats.find(f => f.k === 3), two = d.formats.find(f => f.k === 2);
  return h('div.grid',
    panel('Starting tribes, season 1 to 50', h('div', strip, legend), { wide: true }),
    panel('Does the first loser keep losing?', h('div.tr-stats',
      stat(`${pct(three.fl.lostAgain / three.fl.later)} vs ${pct(three.fl.chance / three.fl.later)}`, 'three tribes: lost again vs chance', `${of(three.fl.lostAgain, three.fl.later)} later challenges`, verdict(three.flCI)),
      stat(`${pct(two.fl.lostAgain / two.fl.later)} vs ${pct(two.fl.chance / two.fl.later)}`, 'two tribes: lost again vs chance', `${of(two.fl.lostAgain, two.fl.later)} later challenges`, verdict(two.flCI)),
    ), { wide: true, help: 'First loser = the tribe that lost the season’s first tribal immunity challenge. Later = its other challenges before any swap.' }),
    panel('By format', scroll(byFormat)),
    panel('Every season', scroll(table(sCols, rows, { sort: 'n', asc: true }))),
  );
}

const VIEWS = { tribes: viewTribes, winning: viewWinning, merge: viewMerge, swaps: viewSwaps, loyalty: viewLoyalty, format: viewFormat };
