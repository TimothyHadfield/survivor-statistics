// Votes tab: Tribal Council records, idols and advantages, the shape of the vote, voting pairs, the jury.
// Route: #/votes/<section>/<arg>. Numbers come precomputed from scripts/derive-votes.mjs (definitions: docs/votes-notes.md).
import { h, core, loadJSON, table, panel, help, fmt, pct, svg, playerLink, seasonLink, scaleColor } from '../ui.js';

const SECTIONS = [['tribal', 'Tribal'], ['idols', 'Idols'], ['shape', 'Shape'], ['together', 'Together'], ['jury', 'Jury']];

// ---- page plumbing -------------------------------------------------------------------------------------------------
const V = new URL(import.meta.url).searchParams.get('v') || '';
let cssReady;
function loadCss() {
  cssReady ||= new Promise(done => {
    const link = h('link', { rel: 'stylesheet', href: 'css/votes.css' + (V ? '?v=' + V : '') });
    link.onload = link.onerror = done;
    setTimeout(done, 1500);
    document.head.append(link);
  });
  return cssReady;
}

// Back returns to where you were: each history entry remembers its own scroll position (a fresh visit starts at the top).
let busy = true, saveTimer;
function saveScroll(el) {
  if (busy || !location.hash.startsWith('#/votes')) return;
  const y = Math.round(el.scrollTop);
  if ((history.state?.votesY || 0) === y) return;
  try { history.replaceState({ ...(history.state || {}), votesY: y }, ''); } catch { /* Safari limits how often this may run */ }
}
addEventListener('hashchange', () => { busy = true; clearTimeout(saveTimer); });
function watchScroll(el) {
  if (el.dataset.votesScroll) return;
  el.dataset.votesScroll = '1';
  el.addEventListener('scroll', () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => saveScroll(el), 150); }, { passive: true });
  el.addEventListener('click', e => { if (e.target.closest?.('a, button')) { clearTimeout(saveTimer); saveScroll(el); } }, true); // before a tapped link leaves the page
}

let C; // core.json
const P = id => C.players[id];
/** "Ozzy Lusth", "Boston Rob Mariano", "Joe Del Campo": the name viewers know, then the rest of the full name. */
function nm(id) {
  const p = P(id);
  if (!p) return id;
  const short = (p.name || '').replace(/\s[A-Z]\.$/, ''), full = p.full || short;
  const words = full.toLowerCase().split(' '), sh = short.toLowerCase();
  if (!short || words[0].startsWith(sh.split(' ')[0]) || words.includes(sh)) return full; // already in the name ("Cochran")
  return short + ' ' + full.split(' ').slice(1).join(' ');
}
const who = id => (P(id) ? playerLink(id, nm(id)) : h('span', '–'));
/** First-name form for tight two-name rows; the full name is the link's tooltip. */
const whoShort = id => { if (!P(id)) return h('span', '–'); const a = playerLink(id, P(id).name || nm(id)); a.title = nm(id); return a; };
const sn = vs => +vs.slice(2);
const sLink = vs => { const a = seasonLink(vs); const s = C.seasons.find(x => x.vs === vs); if (s) a.title = s.name; return a; };
const of = (a, b) => `${fmt(a)} of ${fmt(b)}`;
const ord = n => n === 1 ? 'Won' : n === 2 ? '2nd' : n === 3 ? '3rd' : n + 'th';

// ---- small display helpers -----------------------------------------------------------------------------------------
/** Row of big numbers: [{v, label, sub?, why?}] */
const stats = items => h('div.v-stats.n' + items.length, items.map(s => h('div.v-stat', h('b', s.v), h('span', s.label, s.why ? help(s.why) : null), s.sub ? h('small', s.sub) : null)));

/** Horizontal bars with the count beside each: [{label, value, note?, color?}] */
function bars(items, { max, fmtV = v => fmt(v) } = {}) {
  const m = max ?? Math.max(...items.map(i => i.value), 1);
  return h('div.v-bars', items.map(i => h('div.v-bar',
    h('span.v-bar-l', i.label),
    h('span.v-bar-t', h('i', { style: `width:${Math.max(1, 100 * i.value / m)}%;background:${i.color || 'var(--accent)'}` })),
    h('span.v-bar-v', fmtV(i.value), i.note ? h('small', ' ' + i.note) : null))));
}

/** Line chart with named x ticks and a legend. series: [{name, color, points: [{x, y, tip}]}] */
function chart(series, { xTicks = [], yMax, yFmt = v => fmt(v), W = 360, H = 170, dots = true } = {}) {
  const pts = series.flatMap(s => s.points);
  const x0 = Math.min(...pts.map(p => p.x)), x1 = Math.max(...pts.map(p => p.x));
  const top = yMax ?? Math.ceil(Math.max(...pts.map(p => p.y)) / 2) * 2;
  const L = 30, R = 8, T = 8, B = 20;
  const X = x => L + (x - x0) / ((x1 - x0) || 1) * (W - L - R), Y = y => H - B - y / (top || 1) * (H - T - B);
  const s = svg('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img' });
  for (const f of [0, 0.5, 1]) {
    s.append(svg('line', { class: 'axis', x1: L, x2: W - R, y1: Y(top * f), y2: Y(top * f), 'stroke-dasharray': f ? '2 3' : null }),
      svg('text', { x: L - 4, y: Y(top * f) + 3, 'text-anchor': 'end' }, yFmt(top * f)));
  }
  xTicks.forEach((t, i) => s.append(svg('text', { x: X(t.x), y: H - 6, 'text-anchor': i === xTicks.length - 1 ? 'end' : i ? 'middle' : 'start' }, t.label)));
  for (const se of series) {
    const p = [...se.points].sort((a, b) => a.x - b.x);
    s.append(svg('polyline', { points: p.map(q => `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join(' '), fill: 'none', stroke: se.color, 'stroke-width': 1.8, 'stroke-linejoin': 'round' }));
    if (dots) for (const q of p) s.append(svg('circle', { cx: X(q.x), cy: Y(q.y), r: 2.2, fill: se.color }, svg('title', {}, q.tip || `${se.name}: ${yFmt(q.y)}`)));
  }
  const legend = series.length > 1 ? h('div.v-legend', series.map(se => h('span', h('i', { style: `background:${se.color}` }), se.name))) : null;
  return h('div', s, legend);
}
const A1 = 'var(--accent)', A2 = 'var(--accent2)';
const seasonTicks = (from, to) => [from, ...[10, 20, 30, 40].filter(n => n > from + 2 && n < to - 2), to].map(n => ({ x: n, label: 'S' + n }));

/** A list panel: a table that scrolls inside a fixed-height box, so the page never jumps. */
const list = (title, cols, rows, opts = {}, popts = {}) => panel(title, h('div.scroll.v-list' + (popts.tall ? '.tall' : ''), table(cols, rows, opts)), popts);
const colPlayer = (label = 'Player', key = 'id') => ({ key, label, cell: r => who(r[key]), sortVal: r => nm(r[key]) });
const colPlayerAt = { key: 'id', label: 'Player', cell: r => { const s = sLink(r.vs); s.className = 'v-s'; return h('span.v-ps', who(r.id), ' ', s); }, sortVal: r => nm(r.id) };
const colShort = (label, key) => ({ key, label, cell: r => whoShort(r[key]), sortVal: r => P(r[key])?.name || '' });
const yes = v => (v ? 'Yes' : 'No');
const colSeason = { key: 'vs', label: 'Season', cell: r => sLink(r.vs), sortVal: r => sn(r.vs) };
const num = (key, label, extra = {}) => ({ key, label, num: true, fmt: v => fmt(v), ...extra });
const note = (...kids) => h('p.v-note', ...kids);

// ---- 1. Tribal Council records -----------------------------------------------------------------------------------
function tribalSection(D, arg) {
  const season = arg === 'season';
  const T = D.tribal.totals;
  const rows = season
    ? D.seasons.map(([id, vs, att, surv, out, voted, right, votes, nulled, place, flag]) => ({ id, vs, att, surv, out, voted, right, wrong: voted - right, rate: voted ? right / voted : null, votes, nulled, place, flag }))
    : D.career.map(([id, seasons, att, surv, out, voted, right, votes, nulled]) => ({ id, seasons, att, surv, out, voted, right, wrong: voted - right, rate: voted ? right / voted : null, votes, nulled }));
  const all = D.seasons.map(([id, vs, , , , , , votes, nulled, place, flag]) => ({ id, vs, votes, nulled, place, flag }));
  const lead = [season ? colPlayerAt : colPlayer()];
  const minVotes = season ? D.mins.accuracySeason : D.mins.accuracyCareer;
  const winners = all.filter(r => r.flag === 2), finalists = all.filter(r => r.flag >= 1);
  const clean = finalists.filter(r => r.votes + r.nulled === 0);
  const res = { ...D.tribal.resLabel, default: 'Only option' };
  const resCount = {};
  for (const t of D.tribal.ties) resCount[t.res] = (resCount[t.res] || 0) + 1;
  const f4 = D.tribal.f4fire;
  const fires = [...f4.map(f => ({ ...f, type: 'Final 4' })), ...D.tribal.fireTiebreaks.map(f => ({ ...f, type: 'Tie' }))];
  const scope = h('div.seg', { role: 'tablist', 'aria-label': 'Career or one season' },
    [['', 'Career'], ['season', 'One season']].map(([k, label]) => h('button' + ((k === 'season') === season ? '.on' : ''), { onclick: () => { location.hash = '#/votes/tribal' + (k ? '/' + k : ''); } }, label)));
  const mg = D.tribal.margins;

  return [
    stats([
      { v: fmt(T.tribals), label: 'tribal councils' },
      { v: fmt(T.ballots), label: 'votes cast', why: 'First vote at each tribal. Revotes are not counted again.' },
      { v: pct(T.unanimous / T.withVote), label: 'unanimous', sub: of(T.unanimous, T.withVote), why: 'Everyone except the person voted out voted for them, with no idol and no revote.' },
      { v: fmt(T.ties + T.allCancelled), label: 'ties', sub: `${T.rocks} went to rocks`, why: `First vote tied, or (${T.allCancelled} times) idols cancelled every vote.` },
      { v: fmt(T.oneVote), label: 'won by one vote' },
    ]),
    h('div.bar', scope),
    h('div.grid',
      list('Tribals survived', [...lead, num('surv', 'Survived'), num('att', 'Tribals')], rows, { sort: 'surv', limit: 50 },
        { help: 'Tribal councils sat through without being sent home. Tribals = every one attended, voting or not.' }),
      list('Votes against', [...lead, num('votes', 'Votes'), num('nulled', 'Cancelled')], rows, { sort: 'votes', limit: 50 },
        { help: 'First vote at each tribal, so a revote is not counted twice. Cancelled = wiped out by an idol, kept separate.' }),
      list('Voted for the person who left', [...lead, num('right', 'Right'), num('wrong', 'Wrong')], rows, { sort: 'right', limit: 50 },
        { help: 'Right = their first vote was for the person who went home. Tap “Wrong” to sort by most times on the wrong side.' }),
      list('Best voting rate', [...lead, { key: 'rate', label: 'Right', num: true, fmt: v => pct(v), color: v => scaleColor(v, 0.55, 1) }, { key: 'right', label: 'Votes', num: true, fmt: (v, r) => `${v} of ${r.voted}` }],
        rows.filter(r => r.voted >= minVotes), { sort: 'rate', limit: 50 }, { help: `Share of their votes that hit the person who left. Needs at least ${minVotes} votes so one lucky night can't top the list.` }),
      list('Most votes at one tribal', [colPlayerAt, num('votes', 'Votes'), num('counted', 'Counted')], D.tribal.oneTribal, { sort: 'votes', limit: 30 },
        { help: 'Votes with their name on the first vote. Counted is what was left after idols or a Shot in the Dark.' }),
      list(`Winners' votes against`, [colPlayer('Winner'), colSeason, num('votes', 'Votes'), num('nulled', 'Cancelled')], winners, { sort: 'votes' },
        { help: `Votes against the winner in the season they won. ${winners.filter(w => w.votes === 0).length} of ${winners.length} never had a vote count against them. Tap “Votes” to flip.` }),
      list(`Finalists never voted against (${clean.length})`, [colPlayer('Finalist'), colSeason, { key: 'place', label: 'Finish', fmt: v => ord(v), sortVal: r => r.place }], clean, { sort: 'vs', asc: true },
        { help: `Finalists nobody wrote down all season, cancelled votes included. ${clean.length} of ${finalists.length} finalists.` }),
      panel('Winning margin', [
        bars([
          { label: 'Tie', value: mg.tie }, { label: '1 vote', value: mg[1] }, { label: '2 votes', value: mg[2] }, { label: '3 votes', value: mg[3] }, { label: '4 or more', value: mg['4+'] },
        ].map(b => ({ ...b, note: pct(b.value / (T.withVote - T.allCancelled)) }))),
      ], { help: 'Votes for the top name minus the next name, on the first vote. Shows how often a tribal is close.' }),
      list('Ties and how they ended', [colSeason, { key: 'vote', label: 'First vote' }, { key: 'res', label: 'Settled by', fmt: v => res[v] }, colShort('Out', 'out')], D.tribal.ties, { sort: 'vs', asc: true },
        { help: `${Object.entries(resCount).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${res[k]} ${n}`).join(', ')}. “Past votes” was the early tiebreak.` }),
      list('Fire-making', [colSeason, colShort('Won', 'won'), colShort('Lost', 'lost'), { key: 'type', label: 'Kind' }, { key: 'place', label: 'Finish', num: true, fmt: v => ord(v) }], fires, { sort: 'vs', asc: true },
        { help: `Final 4 = the twist since season 35: ${f4.filter(f => f.place === 1).length} of ${f4.length} fire winners won the season. Tie = fire broke a tied vote.` }),
    ),
  ];
}

/** One row per voted-out player, listing what they still held. */
function holders(outWith) {
  const by = new Map();
  for (const o of outWith) {
    const k = o.vs + o.id, r = by.get(k) || { vs: o.vs, id: o.id, idols: 0, types: new Map() };
    if (o.idol) r.idols++;
    const t = o.type === 'Hidden Immunity Idol' ? 'Idol' : o.type;
    r.types.set(t, (r.types.get(t) || 0) + 1);
    by.set(k, r);
  }
  return [...by.values()].map(r => ({ ...r, what: [...r.types].map(([t, n]) => (n > 1 ? `${t} ×${n}` : t)).join(', ') }));
}

// ---- 2. Idols and advantages -------------------------------------------------------------------------------------
function idolSection(D) {
  const I = D.idols, T = I.totals;
  const seasons = I.seasons.filter(s => s.n >= T.firstSeason);
  const bigPlays = [...I.topPlays.map(p => ({ ...p, how: 'Idol' })), ...I.sitd.filter(s => s.safe && s.votes >= 4).map(s => ({ vs: s.vs, by: s.id, for: s.id, votes: s.votes, saved: true, how: 'Shot in the Dark' }))];
  const best = [...I.players].sort((a, b) => b.bestFound - a.bestFound)[0];
  const held = holders(I.outWith), heldIdol = held.filter(o => o.idols);
  const outBySeason = {};
  for (const o of heldIdol) outBySeason[o.vs] = (outBySeason[o.vs] || 0) + 1;
  const [topVs, topN] = Object.entries(outBySeason).sort((a, b) => b[1] - a[1])[0];
  const groups = Object.entries(I.typeEra).sort((a, b) => b[1].reduce((x, y) => x + y, 0) - a[1].reduce((x, y) => x + y, 0));
  const eraRows = groups.map(([type, counts]) => ({ type, total: counts.reduce((x, y) => x + y, 0), ...Object.fromEntries(counts.map((c, i) => ['e' + i, c])) }));
  const lost = Object.entries(I.lost).sort((a, b) => b[1] - a[1]);
  const S = I.sitdTotals;

  return [
    stats([
      { v: fmt(T.found), label: 'idols found', sub: `since season ${T.firstSeason}` },
      { v: fmt(T.played), label: 'idols played' },
      { v: pct(T.saved / T.played), label: 'plays saved someone', sub: of(T.saved, T.played), why: 'The protected player had the most votes before the idol cancelled them.' },
      { v: fmt(T.votes), label: 'votes cancelled' },
      { v: fmt(heldIdol.length), label: 'voted out holding one' },
    ]),
    h('div.grid',
      panel('Idols per season', chart([
        { name: 'Found', color: A1, points: seasons.map(s => ({ x: s.n, y: s.found, tip: `S${s.n}: ${s.found} found` })) },
        { name: 'Played', color: A2, points: seasons.map(s => ({ x: s.n, y: s.played, tip: `S${s.n}: ${s.played} played` })) },
      ], { xTicks: seasonTicks(T.firstSeason, 50), yFmt: v => fmt(v) }), { help: 'Each idol counts once, for whoever found it first. A split idol counts as one.' }),
      panel('What an idol play did', bars([
        { label: 'Saved the player', value: T.saved, color: 'var(--good)' },
        { label: 'Cancelled votes, not needed', value: T.hit },
        { label: 'No votes cancelled', value: T.miss, color: 'var(--bad)' },
      ].map(b => ({ ...b, note: pct(b.value / T.played) }))), { help: 'Saved = they would have gone home. Not needed = votes were cancelled, but someone else had more.' }),
      list('Most idols', [colPlayer(), num('found', 'Found'), num('played', 'Played'), num('votes', 'Cancelled')], I.players, { sort: 'found', limit: 60 },
        { help: `Career totals. Cancelled = votes their plays wiped out. Most found in one season: ${best.bestFound} (${nm(best.id)}, season ${sn(best.bestVs)}).` }),
      list('Biggest plays', [{ key: 'by', label: 'Play', cell: r => (r.by === r.for ? who(r.by) : h('span', whoShort(r.by), ' for ', whoShort(r.for))), sortVal: r => nm(r.by) }, colSeason, num('votes', 'Votes'), { key: 'how', label: 'With' }], bigPlays, { sort: 'votes' },
        { help: 'Most votes cancelled by a single idol or a safe Shot in the Dark.' }),
      list(`Voted out holding something (${held.length})`, [colPlayer(), colSeason, { key: 'what', label: 'Holding', cell: r => h('span.v-wrap', r.what) }], held, { sort: 'vs', asc: true },
        { help: `Idols or advantages they never played. ${heldIdol.length} held an idol; season ${sn(topVs)} had the most, ${topN} players.` }),
      panel('Advantages by era', h('div.scroll', table([{ key: 'type', label: 'Type' }, ...I.eras.map((e, i) => num('e' + i, e)).slice(1)], eraRows, { sort: 'total' })),
        { help: 'Columns are seasons. Counted once each, when first found. Seasons 1–10 had none.' }),
      panel('Votes not cast', bars(lost.map(([label, value]) => ({ label, value }))), { help: `${I.lostTotal} times a player sat at tribal with no vote, by cause. Almost all since season 41.` }),
      list(`Shot in the Dark: ${of(S.safe, S.played)} safe`, [colPlayer(), colSeason, { key: 'safe', label: 'Safe', fmt: yes, color: v => (v ? 'var(--good)' : null) }, num('votes', 'Votes'), { key: 'out', label: 'Out', fmt: yes }], I.sitd, { sort: 'vs', asc: true },
        { help: 'Give up your vote for a 1-in-6 chance at safety (since season 41). Too few plays to read a rate into.' }),
    ),
  ];
}

// ---- 3. The shape of the vote ------------------------------------------------------------------------------------
function shapeSection(D) {
  const S = D.shape, T = D.tribal.totals, B = S.bootVote;
  const left = S.byLeft.filter(b => b.tribals >= 10);
  const all = S.stages.reduce((a, s) => ({ t: a.t + s.tribals, v: a.v + s.toGo * s.tribals }), { t: 0, v: 0 });
  const eras = [[1, 10], [11, 20], [21, 30], [31, 40], [41, 50]].map(([a, b]) => {
    const ss = S.seasons.filter(s => s.n >= a && s.n <= b), u = ss.reduce((x, s) => x + s.unanimous, 0), v = ss.reduce((x, s) => x + s.votes, 0), three = ss.reduce((x, s) => x + s.three, 0);
    return { label: `S${a}–${b}`, u, v, three };
  });
  const bootPanel = (title, G, why, oldest) => panel(title, [
    h('div.v-kv',
      h('div', h('b', pct(G.women / G.n)), h('span', 'women'), h('small', `${of(G.women, G.n)} · cast ${pct(S.cast.women / S.cast.n)}`)),
      h('div', h('b', fmt(G.age, 1)), h('span', 'average age'), h('small', `cast ${fmt(S.cast.age, 1)}`)),
      oldest ? h('div', h('b', pct(G.oldest / G.n)), h('span', 'oldest in tribe'), h('small', `${of(G.oldest, G.n)} · tribes of ${fmt(G.tribeSize, 0)}`)) : null),
    h('div.scroll.v-list.short', table([colSeason, colPlayer(), num('age', 'Age'), { key: 'vote', label: 'Vote', fmt: v => v || '–' }], G.rows, { sort: 'vs', asc: true })),
  ], { help: why });

  return [
    stats([
      { v: fmt(all.v / all.t, 1), label: 'votes to go home', why: 'Average votes against the person voted out, on the vote that sent them home.' },
      { v: pct(T.unanimous / T.withVote), label: 'unanimous', sub: of(T.unanimous, T.withVote) },
      { v: pct(S.targets.three / T.withVote), label: '3+ names written', sub: of(S.targets.three, T.withVote) },
      { v: pct(B.alone / B.total), label: 'of boots voted alone', sub: of(B.alone, B.total), why: 'Nobody else wrote the name the voted-out player wrote. A rough sign they were out of the loop.' },
    ]),
    h('div.grid',
      panel('Votes to go home, by players left', chart([
        { name: 'Votes cast', color: A2, points: left.map(b => ({ x: -b.left, y: b.ballots, tip: `${b.left} left: ${b.ballots} votes cast (${b.tribals} tribals)` })) },
        { name: 'On the person voted out', color: A1, points: left.map(b => ({ x: -b.left, y: b.toGo, tip: `${b.left} left: ${b.toGo} votes to go home (${b.tribals} tribals)` })) },
      ], { xTicks: [20, 16, 12, 8, 4].map(n => ({ x: -n, label: n + ' left' })), yFmt: v => fmt(v, 0) }),
        { help: 'Tribes are small before the merge, so fewer votes are needed. The bump is the merge, when everyone votes together.' }),
      panel('By stage', h('div.scroll', table([{ key: 'label', label: 'Stage' }, num('toGo', 'To go', { fmt: v => fmt(v, 1) }), num('ballots', 'Cast', { fmt: v => fmt(v, 1) }),
        { key: 'unanimous', label: 'Unanimous', num: true, fmt: (v, r) => `${pct(v / r.votes)} · ${v} of ${r.votes}` }], S.stages)),
        { help: 'To go = average votes on the person voted out. Cast = average votes cast that night.' }),
      panel('Unanimous votes over the seasons', [
        chart([{ name: 'Unanimous', color: A1, points: S.seasons.map(s => ({ x: s.n, y: s.unanimous / s.votes, tip: `S${s.n}: ${s.unanimous} of ${s.votes}` })) }], { xTicks: seasonTicks(1, 50), yFmt: v => pct(v), yMax: 0.7 }),
        h('div.v-chips', eras.map(e => h('span.chip', { title: of(e.u, e.v) }, `${e.label}: ${pct(e.u / e.v)}`))),
      ], { help: 'Share of each season’s votes where everyone but the target agreed. One season is only about 14 votes, so read the era figures.' }),
      panel('Names written down', [
        bars([{ label: '1 name', value: S.targets.one }, { label: '2 names', value: S.targets.two }, { label: '3 or more', value: S.targets.three }].map(b => ({ ...b, note: pct(b.value / T.withVote) }))),
        h('div.v-chips', eras.map(e => h('span.chip', { title: of(e.three, e.v) }, `${e.label}: ${pct(e.three / e.v)} 3+`))),
      ], { help: 'How many different people got votes on the first vote. Three or more usually means a split vote or a scramble.' }),
      panel('The person voted out…', [
        bars([
          { label: 'Voted with someone', value: B.company, note: pct(B.company / B.total) },
          { label: 'Voted alone', value: B.alone, note: pct(B.alone / B.total) },
          { label: 'Had no vote', value: B.noVote, note: pct(B.noVote / B.total) },
        ]),
        note(`${pct(B.hitVoter / B.voted)} voted for someone who voted for them (${of(B.hitVoter, B.voted)}).`),
        note(`${holders(D.idols.outWith).filter(o => o.idols).length} left with an idol in their pocket.`),
        note('Voted alone, of those who voted:'),
        h('div.v-chips', B.byEra.map((e, i) => h('span.chip', { title: of(e.alone, e.voted) }, `${eras[i].label}: ${pct(e.alone / e.voted)}`))),
      ], { help: 'Where the boot’s own vote went. Voting alone suggests they did not see it coming; it does not prove it.' }),
      bootPanel('First boots', S.firstBoots, 'The first person voted out of each season, next to the whole cast. 50 seasons: a pattern, not a rule.', true),
      bootPanel('Merge boots', S.mergeBoots, 'First person voted out after the tribes merged (or at the “earn the merge” stage since season 41).'),
    ),
  ];
}

// ---- 4. Voting together ------------------------------------------------------------------------------------------
async function togetherSection(D, arg) {
  const X = await loadJSON('data/votes-pairs.json');
  const complete = C.seasons.filter(s => X.seasons[s.vs]);
  const vs = X.seasons[arg] ? arg : complete.at(-1).vs;
  const pairCell = r => h('span.v-pair', whoShort(r.a), ' + ', whoShort(r.b));
  const pairCol = { key: 'a', label: 'Pair', cell: pairCell, sortVal: r => nm(r.a) };
  const rateCol = { key: 'rate', label: 'Same vote', num: true, fmt: (v, r) => `${r.same} of ${r.shared}` };
  const pctCol = { key: 'pc', label: 'Rate', num: true, fmt: (v, r) => pct(r.rate), sortVal: r => r.rate };
  const sel = h('select', { 'aria-label': 'Season', onchange: e => { location.hash = '#/votes/together/' + e.target.value; } },
    [...complete].reverse().map(s => h('option', { value: s.vs, selected: s.vs === vs }, `S${s.n} · ${s.name}`)));
  const seasonRows = X.seasons[vs].map(([a, b, same, shared]) => ({ a, b, same, shared, rate: same / shared }));
  const career = X.career.map(p => ({ ...p, rate: p.same / p.shared, n: p.seasons.length }));

  return [
    h('div.bar', sel),
    h('div.grid',
      list(`Season ${sn(vs)} pairs`, [pairCol, rateCol, pctCol], seasonRows, { sort: 'rate' },
        { tall: true, help: `Tribals where both voted and wrote the same name. Pairs need ${X.min} tribals together to appear. Voting alike is not proof of an alliance.` }),
      list('Returnee pairs', [pairCol, rateCol, pctCol, { key: 'n', label: 'Seasons', cell: r => h('span', r.seasons.flatMap((s, i) => [i ? ' ' : null, sLink(s)])), sortVal: r => r.n }], career, { sort: 'rate' },
        { tall: true, help: `Pairs who sat at tribal together in two or more seasons, at least ${X.careerMin} tribals in all.` }),
      list('Never split', [pairCol, colSeason, num('shared', 'Tribals')], X.perfect, { sort: 'shared' },
        { tall: true, help: 'Pairs who wrote the same name at every tribal they shared in a season, nine or more times.' }),
    ),
  ];
}

// ---- 5. The jury -------------------------------------------------------------------------------------------------
function jurySection(D) {
  const J = D.jury, T = J.totals, K = J.jurorCheck;
  const finals = J.finals.map(f => ({ ...f, winner: f.finalists[0].id, vote: f.finalists.map(x => x.votes).join('-'), size: f.finalists.length }));
  const zero = finals.flatMap(f => f.finalists.filter(x => x.votes === 0).map(x => ({ id: x.id, vs: f.vs, vote: f.vote, winner: f.winner })));
  const unanimous = finals.filter(f => f.finalists[0].votes === f.jurors), close = finals.filter(f => f.margin === 1);
  const names = fs => h('div.v-chips', fs.map(f => h('span.chip', who(f.winner), ' ', sLink(f.vs), ' ', f.vote)));
  const two = finals.filter(f => f.size === 2), three = finals.filter(f => f.size === 3);
  const avg = fs => fs.reduce((a, f) => a + f.share, 0) / fs.length;

  return [
    stats([
      { v: fmt(T.seasons), label: 'final votes' },
      { v: fmt(T.unanimous), label: 'unanimous wins' },
      { v: fmt(T.oneVote), label: 'won by one vote' },
      { v: fmt(T.zeroFinalists), label: 'finalists with zero', sub: `of ${T.finalists} finalists` },
      { v: `${T.two} / ${T.three}`, label: 'final 2s / final 3s' },
    ]),
    h('div.grid',
      panel(`Winner's share of the jury`, [
        chart([{ name: 'Winner', color: A1, points: finals.map(f => ({ x: f.n, y: f.share, tip: `S${f.n}: ${f.vote}` })) }], { xTicks: seasonTicks(1, 50), yFmt: v => pct(v), yMax: 1 }),
        h('div.v-chips', h('span.chip', `Final 2: ${pct(avg(two))} average`), h('span.chip', `Final 3: ${pct(avg(three))} average`)),
      ], { help: 'Part of the jury that voted for the winner. 100% is a unanimous win; just over 50% is as close as it gets.' }),
      list('Every final vote', [colSeason, colPlayer('Winner', 'winner'), { key: 'vote', label: 'Vote', fmt: (v, r) => v + (r.tiebreak ? '*' : '') }, num('margin', 'Margin')], finals, { sort: 'vs', asc: true },
        { help: 'Tap “Margin” for the closest and widest finals. * Season 36: the jury tied 5–5 and the third finalist cast the deciding vote.' }),
      panel('Unanimous wins', names(unanimous), { help: 'Every juror voted for the winner.' }),
      panel('Decided by one vote', names(close)),
      list(`Finalists with zero jury votes (${zero.length})`, [colPlayer('Finalist'), colSeason, { key: 'vote', label: 'Vote' }], zero, { sort: 'vs', asc: true },
        { help: `${of(zero.filter(z => finals.find(f => f.vs === z.vs).size === 3).length, zero.length)} came in a final 3, where a third finalist often gets nothing.` }),
      panel('Did the least-targeted finalist win?', bars([
        { label: 'Winner had the fewest', value: T.fewestYes },
        { label: 'Tied for fewest', value: T.fewestTied },
        { label: 'Another finalist had fewer', value: T.fewestNo, color: A2 },
      ].map(b => ({ ...b, note: `of ${T.seasons}` }))), { help: 'Compares votes against each finalist over the whole season (idol-cancelled votes left out). About a coin flip.' }),
      panel('Jurors and who voted them out', [
        bars([
          { label: 'Finalist voted them out', value: K.votedOutBy.yes / K.votedOutBy.n, note: of(K.votedOutBy.yes, K.votedOutBy.n) },
          { label: 'Finalist did not', value: K.notBy.yes / K.notBy.n, note: of(K.notBy.yes, K.notBy.n) },
        ], { max: 1, fmtV: v => pct(v) }),
        note('Share of juror–finalist pairs where the juror voted for that finalist.'),
      ], { help: 'Uses the vote that sent each juror out, and only finalists who voted that night. Describes what happened, not why.' }),
    ),
  ];
}

// ---- render --------------------------------------------------------------------------------------------------------
let turn = 0;
export async function render(el, params = []) {
  const mine = ++turn;
  const [, , D] = await Promise.all([loadCss(), core().then(c => { C = c; }), loadJSON('data/votes.json')]);
  const key = SECTIONS.some(s => s[0] === params[0]) ? params[0] : 'tribal';
  const seg = h('div.seg.v-seg', { role: 'tablist', 'aria-label': 'Votes sections' },
    SECTIONS.map(([k, label]) => h('button' + (k === key ? '.on' : ''), { onclick: () => { if (k !== key) location.hash = '#/votes/' + k; } }, label)));
  const body = key === 'idols' ? idolSection(D) : key === 'shape' ? shapeSection(D) : key === 'together' ? await togetherSection(D, params[1]) : key === 'jury' ? jurySection(D) : tribalSection(D, params[1]);
  if (mine !== turn) return; // a newer route started while this one was loading
  el.append(h('div.votes', h('div.bar', seg), body));
  const scroller = el.closest('#view'); // the shell scrolls #view; el is a host div inside it
  if (!scroller) return;                // the shell already moved on to another page
  watchScroll(scroller);
  scroller.scrollTop = history.state?.votesY || 0;
  requestAnimationFrame(() => { busy = false; });
}
