// #/traits — the RATED traits: who lasts, what winners look like, how ratings moved over 50 seasons, and how
// the rating was done. Sections live in the hash: #/traits/<survival|winners|time|method>/<trait key>.
// Data: data/traits-analysis.json (scripts/derive-traits.mjs); the full table also loads data/traits.json.
// Definitions and checks: docs/traits-notes.md. Everything here is opinion ("rated"), never "measured".
import { h, svg, core, loadJSON, fmt, pct, help, table, playerLink, seasonLink, scaleColor } from '../ui.js';

const Q = new URL(import.meta.url).search; // same ?v= as the router gave this module

/** Add css/traits.css once and wait for it, so the page never flashes unstyled. */
let cssReady;
function ensureCss() {
  cssReady ||= new Promise(done => {
    const link = h('link', { rel: 'stylesheet', href: 'css/traits.css' + Q });
    link.onload = link.onerror = done;
    document.head.append(link);
    setTimeout(done, 3000);
  });
  return cssReady;
}

const SECTIONS = [['survival', 'Survival'], ['winners', 'Winners'], ['time', 'Over time'], ['method', 'How it was rated']];
// Survives leaving the page and coming Back.
const state = { trait: null, ctl: false, back: null, q: '', season: '', wsort: null };

const sNo = vs => 'S' + Number(vs.slice(2));
const signed = (v, d = 2) => (v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// One hue, darker = more of it: the same squares as the cast grid on the season page.
const shade = v => `rgba(47, 163, 154, ${(0.14 + 0.76 * (v - 1) / 4).toFixed(2)})`;
const sq = v => (v == null ? h('span.rt-sq.none', { title: 'Not enough shown' }, '·') : h('span.rt-sq', { style: `background:${shade(v)}` }, fmt(v, 1)));
const rot = label => h('span.rt-rot', { title: label }, label);
const bold = (names) => names.flatMap((n, i) => [i ? (i === names.length - 1 ? ' and ' : ', ') : '', h('b', n)]);

const VERDICT = {
  holds: 'Holds', shrinks: 'Shrinks', fades: 'Fades', hidden: 'Controlled only', none: 'No link', disagree: 'Disagree', few: 'Too few',
};
const WHY_VERDICT = 'Holds: still there with text volume controlled. Shrinks: there, under half the size. Fades: gone. Controlled only: shows only then.';
const WHY_HIND = 'A third reader saw only the first third of each account, in five seasons. Their scores’ link with finish, against full-account scores for the same castaways.';
const HIND = {
  drop: 'Early text tracks the finish less: part of this link looks like hindsight.',
  rise: 'Early text tracks the finish at least as much: little sign of hindsight.',
  same: 'About the same from early text: little sign of hindsight.',
};
const WHY_VOLUME = 'Players who last longer get more written about them. ○ compares players with similar amounts of text. Strict: it can also hide a real link.';
function chip(verdict, r) {
  const tone = verdict === 'holds' ? (r > 0 ? '.good' : '.bad') : verdict === 'hidden' || verdict === 'shrinks' ? '.mid' : '';
  return h('span.rt-chip' + tone, VERDICT[verdict]);
}
const cell = (...kids) => h('span.rt-c', kids);
const tag = (text, tone = '') => cell(h('span.rt-chip' + tone, text));

/** A −max…+max track with a zero line: optional range, a filled dot (plain) and a ring (text controlled). */
function track(max, { v, v2, lo, hi, solid = true }) {
  const pos = x => 50 + clamp(x / max, -1, 1) * 50;
  return h('span.rt-track',
    h('i.rt-zero'),
    lo != null && hi != null ? h('i.rt-ci', { style: `left:${pos(lo)}%;width:${pos(hi) - pos(lo)}%` }) : null,
    v2 != null ? h('i.rt-ring', { style: `left:${pos(v2)}%` }) : null,
    v != null ? h('i.rt-dot' + (solid ? '' : '.faint'), { style: `left:${pos(v)}%` }) : null);
}
/** A bar from zero to v on a −max…+max track. */
function divBar(max, v, cls = '') {
  if (v == null) return h('span.rt-track', h('i.rt-zero'));
  const w = clamp(Math.abs(v) / max, 0, 1) * 50;
  return h('span.rt-track', h('i.rt-zero'), h('i.rt-fill' + cls, { style: `left:${v < 0 ? 50 - w : 50}%;width:${Math.max(w, 0.8)}%` }));
}
const axisEnds = (left, right) => h('div.rt-ends', h('span', left), h('span', right));
const titled = (title, why, ...extra) => h('div.rt-k', h('h2', title), why ? help(why) : null, ...extra);

export async function render(el, params) {
  const [c, D] = await Promise.all([core(), loadJSON('data/traits-analysis.json'), ensureCss()]);
  const view = document.getElementById('view');
  const keys = D.traits.map(t => t.key);
  const name = id => c.players[id]?.name || id, full = id => c.players[id]?.full || name(id);
  const who = (id, vs) => h('span.rt-who', playerLink(id, name(id)), ' ', h('span.muted', seasonLink(vs, sNo(vs))));

  let tab = SECTIONS.some(s => s[0] === params[0]) ? params[0] : 'survival';
  // Default trait: the strongest link that readers agree on.
  const strongest = [...keys.keys()].filter(i => !D.traits[i].grey && D.survival[i].plain.r != null)
    .sort((a, b) => Math.abs(D.survival[b].plain.r) - Math.abs(D.survival[a].plain.r))[0] ?? 0;
  let ti = keys.includes(params[1]) ? keys.indexOf(params[1]) : state.trait != null && state.trait < keys.length ? state.trait : strongest;
  state.trait = ti;
  const hashOf = () => `#/traits/${tab}/${keys[ti]}`;
  const ctx = { c, D, keys, name, full, who, get ti() { return ti; }, select };

  const body = h('div.rt-body');
  const seg = h('div.seg', SECTIONS.map(([key, label]) => h('button', {
    'data-k': key,
    onclick: () => {
      if (tab === key) return;
      tab = key;
      history.replaceState(null, '', hashOf()); // Back returns to this section
      draw();
      view.scrollTop = 0;
    },
  }, label)));
  const partial = D.seasonsRated < D.seasonsTotal;
  const note = h('span.rt-note', partial ? `${D.seasonsRated} of ${D.seasonsTotal} seasons rated so far` : `Seasons 1–${D.seasonsTotal}`,
    ' · rated, not measured', help('AI readers’ opinion of behaviour on the show, from written accounts. See “How it was rated”.'));
  const root = h('div.rt', h('div.bar', seg, note), body);
  el.append(root);

  // Leaving through a link: remember the scroll so Back lands on the same spot.
  root.addEventListener('click', e => {
    if (e.target.closest('a[href^="#/"]')) { history.replaceState(null, '', hashOf()); state.back = { hash: hashOf(), top: view.scrollTop }; }
  });

  let section = null;
  /** Choose a trait: mark its rows everywhere and redraw only the detail panel (nothing else moves). */
  function select(i) {
    if (i === ti) return;
    ti = state.trait = i;
    history.replaceState(null, '', hashOf());
    mark();
    section?.detail?.();
  }
  function mark() {
    body.querySelectorAll('[data-i]').forEach(n => n.classList.toggle('on', Number(n.dataset.i) === ti));
  }
  function draw() {
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === tab));
    body.innerHTML = '';
    section = { survival, winners, time: overTime, method }[tab](ctx);
    body.append(section.node);
    mark();
  }
  draw();
  if (state.back && state.back.hash === hashOf()) {
    const top = state.back.top;
    view.scrollTop = top;
    section.ready?.then(() => { view.scrollTop = top; }); // the full table arrives a moment later
  }
  state.back = null;
}

/** Twelve selectable rows in a shared grid. cells(i) -> nodes after the label. */
function traitRows(ctx, order, cells, cls = '', { top = null, foot = null } = {}) {
  const { D } = ctx;
  return h('div.rt-rows' + cls, top, order.map(i => h('div.rt-row' + (D.traits[i].grey ? '.grey' : ''), {
    'data-i': i, role: 'button', tabindex: 0,
    onclick: () => ctx.select(i),
    onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctx.select(i); } },
  }, h('span.rt-lab', D.traits[i].label), cells(i))), foot);
}
const byGreyThen = (D, val) => [...D.traits.keys()].sort((a, b) => (D.traits[a].grey - D.traits[b].grey) || ((val(b) ?? -9) - (val(a) ?? -9)));

// ================================================================ 1. Survival
function survival(ctx) {
  const { D } = ctx, SV = D.survival;
  const L = i => D.traits[i].label.toLowerCase();
  const order = byGreyThen(D, i => SV[i].plain.r);
  const max = Math.max(0.4, Math.ceil(Math.max(...SV.flatMap(l => [l.plain.r, l.ctl.r, l.plain.lo, l.plain.hi].filter(v => v != null).map(Math.abs)), 0) * 10) / 10);

  // Headline: what holds, what fades.
  const of = (v, sign, side = 'plain') => order.filter(i => SV[i].verdict === v && (sign == null || Math.sign(SV[i][side].r) === sign));
  const names = list => bold(list.map(i => D.traits[i].label));
  const up = of('holds', 1), down = of('holds', -1), shrinks = of('shrinks'), fades = of('fades');
  const head = [];
  if (up.length) head.push(h('p', 'Lasting longer went with higher rated ', bold(up.map(L)), '.'));
  if (down.length) head.push(h('p', 'Leaving sooner went with higher rated ', bold(down.map(L)), '.'));
  const hinds = order.filter(i => D.traits[i].hind?.flag === 'drop' && ['holds', 'shrinks', 'fades'].includes(SV[i].verdict));
  const both = hinds.length && hinds.length === shrinks.length && hinds.every(i => shrinks.includes(i)); // one line, not two
  if (shrinks.length) head.push(h('p.sub', names(shrinks), ': the link shrinks by over half with text volume controlled',
    both ? [', and part looks like hindsight.', help(WHY_HIND)] : '.'));
  if (fades.length) head.push(h('p.sub', names(fades), ': the link fades with text volume controlled.'));
  for (const [sign, words] of [[1, 'lasting longer'], [-1, 'leaving sooner']]) {
    const list = of('hidden', sign, 'ctl');
    if (list.length) head.push(h('p.sub', names(list), `: went with ${words}, only with text volume controlled.`));
  }
  if (hinds.length && !both) head.push(h('p.sub', names(hinds), ': part of the link looks like hindsight.', help(WHY_HIND)));
  if (!head.length) head.push(h('p', 'No rated trait shows a link with finish beyond chance.'));
  if (D.seasonsRated < D.minCount) head.push(h('p.sub', `Only ${D.seasonsRated} seasons so far: an early look, not a finding.`));

  const over = h('section.panel.rt-over',
    titled('Rated traits and lasting longer', `Each castaway is compared with their own castmates. Tested against shuffling ratings inside every season; false alarms held to ${D.fdr * 100}% over the twelve traits.`),
    h('div.rt-head', head),
    h('div.rt-legend', h('span', h('i.rt-dot'), 'plain'), h('span', h('i.rt-ring'), 'text volume controlled', help(WHY_VOLUME)), h('span.rt-right', 'verdict', help(WHY_VERDICT))),
    traitRows(ctx, order, i => {
      const l = SV[i];
      return [track(max, { v: l.plain.r, v2: l.ctl.r, lo: l.plain.lo, hi: l.plain.hi }),
        h('span.rt-val', signed(l.plain.r)), h('span.rt-nn', 'n ' + l.n), cell(chip(l.verdict, l.plain.r))];
    }, '.c5', { foot: h('div.rt-row.rt-axis', h('span.rt-lab'), axisEnds('← out sooner', 'longer →'), h('span.rt-val', 'r', help('Correlation inside casts between rated percentile and finish. 0 = none, 1 = perfect.')), h('span.rt-nn'), h('span')) }));

  const detailEl = h('section.panel.rt-detail');
  function detail() {
    const i = ctx.ti, t = D.traits[i], l = SV[i], side = state.ctl ? 'ctl' : 'plain';
    const STAGES = ['Merge', 'Jury', 'Final', 'Won'];
    const rate = (row, k) => {
      const n = row[0], v = n ? row[k + 1] / n : null, base = D.base[k + 1] / D.base[0];
      const td = h('td.num', h('b', pct(v)), h('span.rt-of', `${row[k + 1]} of ${n}`));
      if (n >= D.minCount && v != null) td.querySelector('b').style.color = scaleColor(v, base * 0.5, base * 1.5) || '';
      else td.classList.add('thin');
      return td;
    };
    const rows = [['High third', 2], ['Middle third', 1], ['Low third', 0]];
    const sw = h('div.seg.rt-sw', [['plain', 'Plain'], ['ctl', 'Text controlled']].map(([k, label]) => h('button' + (side === k ? '.on' : ''), {
      onclick: () => { if ((k === 'ctl') !== state.ctl) { state.ctl = k === 'ctl'; detail(); } },
    }, label)));
    const thirds = h('table.t.rt-thirds',
      h('thead', h('tr', h('th', 'Within cast'), STAGES.map((s, k) => h('th.num', s, k === 1 ? help('Sat on the jury or reached the final. Edge of Extinction jurors count only if they played after the merge.') : null)))),
      h('tbody', rows.map(([label, b]) => h('tr', h('th', label), STAGES.map((_, k) => rate(l.thirds[side][b], k)))),
        h('tr.rt-base', h('th', 'All rated'), STAGES.map((_, k) => h('td.num', h('b', pct(D.base[k + 1] / D.base[0])), h('span.rt-of', `${D.base[k + 1]} of ${D.base[0]}`))))));
    const m2 = Math.max(0.4, ...[l.pre, l.post].flatMap(x => [x.plain.r, x.ctl.r]).filter(v => v != null).map(v => Math.ceil(Math.abs(v) * 10) / 10));
    const split = (label, x) => h('div.rt-row.flat', h('span.rt-lab', label),
      track(m2, { v: x.plain.r, v2: x.ctl.r, solid: x.plain.p != null && x.plain.p < 0.05 }),
      h('span.rt-val', signed(x.plain.r)), h('span.rt-val.ring', signed(x.ctl.r)), h('span.rt-nn', 'n ' + x.n));
    const hb = t.hind, m3 = hb ? Math.max(0.4, Math.ceil(Math.max(Math.abs(hb.early), Math.abs(hb.full)) * 10) / 10) : 0;
    const hrow = (label, v) => h('div.rt-row.flat', h('span.rt-lab', label), track(m3, { v }), h('span.rt-val', signed(v)), h('span.rt-nn', 'n ' + hb.n));
    detailEl.replaceChildren(...[
      titled(`${t.label} · rated`, t.def, chip(l.verdict, l.plain.r)),
      h('div.rt-meta', coverage(D, t), ' · readers agree ', t.rho == null ? '–' : fmt(t.rho, 2), t.grey ? h('b.rt-warn', ' · readers disagree') : null),
      h('div.rt-sub', h('h3', 'How far each third got', help(state.ctl ? 'Thirds of the rating after removing what text volume explains of it, inside each cast.' : 'Castaways sorted into thirds by rating inside their own cast. Ties stay together.')), sw),
      thirds,
      h('div.rt-sub', h('h3', 'Before and after the merge'), h('span.rt-chip', 'Exploratory'),
        help('To the merge: does the rating go with reaching it? After: among merge players, with finishing higher? A look, not a finding. Grey dot = could easily be chance.')),
      h('div.rt-rows.c5b', split('To the merge', l.pre), split('After the merge', l.post),
        h('div.rt-row.rt-axis', h('span.rt-lab'), axisEnds('← worse', 'better →'), h('span.rt-val', '●'), h('span.rt-val.ring', '○'), h('span.rt-nn'))),
      hb ? h('div.rt-sub', h('h3', 'Hindsight check'), help(WHY_HIND)) : null,
      hb ? h('div.rt-rows.c4', hrow('Early text only', hb.early), hrow('Full account', hb.full)) : null,
      hb ? h('p.rt-hs' + (hb.flag === 'drop' ? '.warn' : ''), HIND[hb.flag]) : null,
    ].filter(Boolean));
  }
  detail();
  return { node: h('div.rt-split', over, detailEl), detail };
}

// ================================================================ 2. Winners
function winners(ctx) {
  const { D, name, full } = ctx, W = D.winners, nT = D.traits.length;
  const seasonN = Object.fromEntries(ctx.c.seasons.map(s => [s.vs, s.n]));
  const few = W.list.length < D.minCount;

  // ---- profile grid: winners down, traits across
  const gridBox = h('div.scroll.rt-gridbox');
  function grid() {
    const k = state.wsort;
    const rows = [...W.list].sort((a, b) => (k == null ? 0 : (b.s[k] ?? -1) - (a.s[k] ?? -1)) || seasonN[a.vs] - seasonN[b.vs]);
    gridBox.replaceChildren(h('table.t.rt-grid',
      h('thead', h('tr', h('th', { onclick: () => { state.wsort = null; grid(); } }, 'Winner'),
        D.traits.map((t, i) => h('th.num' + (k === i ? '.sorted' : '') + (t.grey ? '.grey' : ''), { 'data-i': i, onclick: () => { state.wsort = k === i ? null : i; ctx.select(i); grid(); mark(); } }, rot(t.label))))),
      h('tbody', rows.map(w => h('tr', h('td', h('span.muted', seasonLink(w.vs, sNo(w.vs))), ' ', h('a', { href: `#/player/${w.id}`, title: full(w.id) }, name(w.id))),
        w.s.map(v => h('td.num', sq(v)))))),
      h('tfoot', h('tr', h('td', 'Average winner'), W.avg.map(v => h('td.num', sq(v == null ? null : Math.round(v * 10) / 10)))))));
  }
  const mark = () => gridBox.querySelectorAll('th[data-i]').forEach(n => n.classList.toggle('on', Number(n.dataset.i) === ctx.ti));
  grid();
  const profile = h('section.panel.rt-prof',
    titled('Winners’ rated profiles', 'Each winner’s own 1–5 ratings. Tap a trait to put the highest first; tap it again for season order.'),
    gridBox,
    h('div.rt-legend', h('span', h('span.rt-sq', { style: `background:${shade(1)}` }, '1'), '→', h('span.rt-sq', { style: `background:${shade(5)}` }, '5'), 'more of it'), h('span', h('span.rt-sq.none', '·'), 'not enough shown')));

  // ---- winner minus their cast
  const order = byGreyThen(D, i => W.vsCast[i].diff);
  const maxD = Math.max(1, Math.ceil(Math.max(...W.vsCast.map(l => Math.abs(l.diff ?? 0)))));
  const top = order.filter(i => !D.traits[i].grey && W.vsCast[i].diff != null)[0];
  const vsCast = h('section.panel',
    titled('Winner vs their cast', 'Winner’s rating minus the average of everyone rated in that cast, in points. Tested like Survival, but exploratory.'),
    few ? h('p.muted.rt-few', `Too few rated winners for a finding (${W.list.length} of ${D.minCount}).`)
      : top != null ? h('div.rt-head', h('p', 'Winners sat furthest above their casts on rated ', h('b', D.traits[top].label.toLowerCase()), ` (${signed(W.vsCast[top].diff, 1)}).`),
        D.traits[top].hind?.flag === 'drop' ? h('p.sub', 'Part of that looks like hindsight: the readers knew who won.', help(WHY_HIND)) : null) : null,
    traitRows(ctx, order, i => {
      const l = W.vsCast[i];
      return [divBar(maxD, l.diff, '.win'), h('span.rt-val', signed(l.diff, 1)), h('span.rt-nn', 'n ' + l.winners), cell(chip(l.verdict, l.plain.r))];
    }, '.c5', { foot: h('div.rt-row.rt-axis', h('span.rt-lab'), axisEnds('← below cast', 'above cast →'), h('span.rt-val', 'pts'), h('span.rt-nn', 'winners'), h('span', help(WHY_VERDICT))) }));

  // ---- winner vs the finalists they beat
  const orderF = byGreyThen(D, i => W.vsFinal[i].stat);
  const vsFinal = h('section.panel',
    titled('Winner vs the finalists they beat', 'Only inside each final: was the winner rated higher than each losing finalist? Finalists all have plenty of text, so volume matters less here.'),
    h('div.rt-legend', h('span', h('i.rt-key.hi'), 'winner higher'), h('span', h('i.rt-key.eq'), 'level'), h('span', h('i.rt-key.lo2'), 'finalist higher')),
    traitRows(ctx, orderF, i => {
      const f = W.vsFinal[i], n = f.pairs || 1;
      return [h('span.rt-stack', h('i.hi', { style: `width:${f.higher / n * 100}%` }), h('i.eq', { style: `width:${f.tied / n * 100}%` }), h('i.lo2', { style: `width:${f.lower / n * 100}%` })),
        h('span.rt-val', `${f.higher}–${f.tied}–${f.lower}`), h('span.rt-nn', `${f.finals} final${f.finals === 1 ? '' : 's'}`),
        f.finals < D.minCount ? tag('Too few') : D.traits[i].grey ? tag('Disagree') : f.sig ? tag('Beyond chance', '.mid') : tag('Chance')];
    }, '.c5'),
    h('div.rt-n', 'Counts are winner-vs-finalist pairs: higher – level – lower.'));

  // ---- most typical / most unusual
  const ranked = W.list.filter(w => w.dist != null).sort((a, b) => a.dist - b.dist);
  const far = w => w.far.map(([i, z]) => `${z > 0 ? 'more' : 'less'} ${D.traits[i].label.toLowerCase()}`).join(', ');
  const li = (w, extra) => h('li', ctx.who(w.id, w.vs), extra ? h('span.muted', ' · ' + extra) : null);
  const typical = h('section.panel',
    titled('Typical and unusual winners', 'Distance of each winner’s rated profile from the average winner, over the traits they were rated on. Unusual is not worse.'),
    few || !ranked.length
      ? h('p.muted', `Needs ${D.minCount} rated winners (${W.list.length} so far).`)
      : h('div.rt-two',
        h('div', h('h3', 'Closest to the average winner'), h('ol.rt-list', ranked.slice(0, 3).map(w => li(w)))),
        h('div', h('h3', 'Furthest from it'), h('ol.rt-list', ranked.slice(-3).reverse().map(w => li(w, far(w)))))));

  return { node: h('div.rt-split.w', profile, h('div.rt-stackcol', vsCast, vsFinal, typical)), detail: mark };
}

// ================================================================ 3. Over time
function overTime(ctx) {
  const { D, name } = ctx, T = D.time, total = D.seasonsTotal;
  const C = { cast: 'var(--accent2)', win: 'var(--accent)' };
  /** Runs of consecutive seasons, so a line never bridges seasons that are not rated yet. */
  const runs = pts => pts.reduce((out, p) => { const last = out.at(-1); if (last && p.n === last.at(-1).n + 1) last.push(p); else out.push([p]); return out; }, []);
  const series = i => T.seasons.filter(s => s.m[i] != null).map(s => ({ n: s.n, vs: s.vs, m: s.m[i], sd: s.sd[i], k: s.k[i], w: s.w[i] }));

  function spark(i) {
    const W = 100, H = 34, X = n => 3 + (n - 1) / Math.max(total - 1, 1) * (W - 6), Y = v => H - 3 - (v - 1) / 4 * (H - 6);
    const s = svg('svg', { class: 'rt-spark', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' }), pts = series(i);
    s.append(svg('line', { class: 'rt-mid', x1: 0, y1: Y(3), x2: W, y2: Y(3) }));
    for (const run of runs(pts)) {
      if (run.length > 1) s.append(svg('polyline', { points: run.map(p => `${X(p.n)},${Y(p.m)}`).join(' '), fill: 'none', stroke: C.cast, 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }));
      else s.append(svg('circle', { cx: X(run[0].n), cy: Y(run[0].m), r: 1.6, fill: C.cast }));
    }
    for (const p of pts) if (p.w != null) s.append(svg('circle', { cx: X(p.n), cy: Y(p.w), r: 1.5, fill: C.win }));
    return s;
  }
  const over = h('section.panel.rt-over',
    titled('Rated traits across seasons', 'Raw 1–5 ratings. Six anchor accounts were in every reader’s packet to keep seasons on one footing; small drift is still possible.'),
    h('div.rt-legend', h('span', h('i.rt-key', { style: `background:${C.cast}` }), 'cast average'), h('span', h('i.rt-dot.win'), 'winner'), h('span.rt-right', `1–5, seasons 1–${total}`)),
    h('div.rt-multi', D.traits.map((t, i) => h('div.rt-cell' + (t.grey ? '.grey' : ''), { 'data-i': i, role: 'button', tabindex: 0, onclick: () => ctx.select(i) }, h('span', t.label), spark(i)))));

  const detailEl = h('section.panel.rt-detail');
  function detail() {
    const i = ctx.ti, t = D.traits[i], pts = series(i);
    const W = 400, H = 190, L = 20, R = 6, Tp = 16, B = 18;
    const X = n => L + (n - 1) / Math.max(total - 1, 1) * (W - L - R), Y = v => H - B - (v - 1) / 4 * (H - Tp - B);
    const s = svg('svg', { class: 'chart rt-chart', viewBox: `0 0 ${W} ${H}` });
    for (const v of [1, 2, 3, 4, 5]) s.append(svg('line', { class: 'rt-gridline', x1: L, y1: Y(v), x2: W - R, y2: Y(v) }), svg('text', { x: L - 5, y: Y(v) + 3, 'text-anchor': 'end' }, v));
    D.eras.forEach((e, k) => {
      const to = Math.min(e.to, total), x0 = X(e.from);
      if (k) s.append(svg('line', { class: 'rt-era', x1: x0 - (X(2) - X(1)) / 2, y1: Tp - 4, x2: x0 - (X(2) - X(1)) / 2, y2: H - B }));
      s.append(svg('text', { x: (x0 + X(to)) / 2, y: 9, 'text-anchor': 'middle' }, e.name), svg('text', { x: x0, y: H - 5, 'text-anchor': 'middle' }, e.from));
    });
    s.append(svg('text', { x: X(total), y: H - 5, 'text-anchor': 'middle' }, total));
    for (const run of runs(pts.filter(p => p.sd != null))) {
      // Band: the middle of each cast (average ± one standard deviation), clipped to the scale.
      const up = run.map(p => `${X(p.n)},${Y(Math.min(5, p.m + p.sd))}`), dn = run.map(p => `${X(p.n)},${Y(Math.max(1, p.m - p.sd))}`).reverse();
      if (run.length > 1) s.append(svg('polygon', { class: 'rt-band', points: [...up, ...dn].join(' ') }));
      else s.append(svg('line', { class: 'rt-whisk', x1: X(run[0].n), y1: Y(Math.min(5, run[0].m + run[0].sd)), x2: X(run[0].n), y2: Y(Math.max(1, run[0].m - run[0].sd)) }));
    }
    for (const run of runs(pts)) if (run.length > 1) s.append(svg('polyline', { points: run.map(p => `${X(p.n)},${Y(p.m)}`).join(' '), fill: 'none', stroke: C.cast, 'stroke-width': 2 }));
    for (const p of pts) {
      s.append(svg('circle', { cx: X(p.n), cy: Y(p.m), r: pts.length > 20 ? 1.8 : 3, fill: C.cast }, svg('title', {}, `S${p.n} cast average ${fmt(p.m, 1)} (${p.k} rated)`)));
      if (p.w != null) s.append(svg('circle', { class: 'rt-wdot', cx: X(p.n), cy: Y(p.w), r: 3.4, fill: C.win }, svg('title', {}, `S${p.n} winner ${name(ctx.c.seasons.find(x => x.vs === p.vs)?.winnerId)}: ${fmt(p.w, 1)}`)));
    }
    const eras = h('table.t.rt-eras',
      h('thead', h('tr', h('th', 'Era'), h('th.num', 'Rated'), h('th.num', 'Cast avg'), h('th.num', 'Spread', help('Average standard deviation inside a cast: how far castmates sat from each other on this trait.')), h('th.num', 'Winners'))),
      h('tbody', D.eras.map((e, k) => {
        const x = T.eras[k];
        return h('tr' + (x.seasons ? '' : '.thin'), h('th', e.name, h('span.rt-of.inline', ` ${e.from}–${Math.min(e.to, total)}`)),
          h('td.num', `${x.seasons}`), h('td.num', h('b', fmt(x.m[i], 1))), h('td.num', fmt(x.sd[i], 1)),
          h('td.num', h('b', fmt(x.w[i], 1)), h('span.rt-of.inline', ` n ${x.wn[i]}`)));
      })));
    detailEl.replaceChildren(
      titled(`${t.label} · rated`, t.def),
      h('div.rt-meta', coverage(D, t), t.grey ? h('b.rt-warn', ' · readers disagree') : null),
      h('div.rt-legend', h('span', h('i.rt-key', { style: `background:${C.cast}` }), 'cast average'), h('span', h('i.rt-key.band'), 'middle of the cast'), h('span', h('i.rt-dot.win'), 'winner')),
      s, eras);
  }
  detail();

  // ---- returning players
  const maxR = Math.max(0.5, Math.ceil(Math.max(...T.returnees.map(r => Math.abs(r.diff ?? 0))) * 2) / 2);
  const orderR = byGreyThen(D, i => T.returnees[i].diff);
  const back = h('section.panel',
    titled('Returning players: first season vs later', 'Later ratings minus the first season, one pair per player. People are asked back after standing out, so some drop is expected.'),
    T.players ? null : h('p.muted', 'No returning player is rated in two seasons yet.'),
    T.players ? traitRows(ctx, orderR, i => {
      const r = T.returnees[i];
      return [divBar(maxR, r.diff), h('span.rt-val', signed(r.diff, 1)), h('span.rt-nn', `n ${r.n}`),
        h('span.rt-nn.wide', r.n ? `${r.up} up · ${r.down} down` : ''), r.n < D.minCount ? tag('Too few') : D.traits[i].grey ? tag('Disagree') : r.sig ? tag('Beyond chance', '.mid') : tag('Chance')];
    }, '.c6', { foot: h('div.rt-row.rt-axis', h('span.rt-lab'), axisEnds('← lower', 'higher →'), h('span.rt-val', 'pts'), h('span.rt-nn', 'players'), h('span.rt-nn.wide'), h('span')) }) : null);

  // ---- shifts after the merge
  const tot = i => T.shift[i].up + T.shift[i].down, maxS = Math.max(1, ...T.shift.map(x => Math.max(x.up, x.down)));
  const orderS = [...D.traits.keys()].sort((a, b) => tot(b) - tot(a));
  const any = T.shiftRows > 0;
  const shifts = h('section.panel',
    titled('After the merge', 'Traits both readers said clearly rose or fell after the merge, for castaways whose account covers both halves.'),
    any ? h('div.rt-legend', h('span', h('i.rt-key', { style: 'background:var(--accent2)' }), 'rose'), h('span', h('i.rt-key', { style: 'background:var(--accent)' }), 'fell'), h('span.rt-right', `of ${T.shiftOf} merge players`))
      : h('p.muted', 'No shift recorded yet: both readers must flag the same change.'),
    any ? traitRows(ctx, orderS, i => {
      const x = T.shift[i];
      return [h('span.rt-track.two', h('i.rt-zero'), h('i.rt-fill.lo', { style: `right:50%;width:${x.down / maxS * 50}%` }), h('i.rt-fill', { style: `left:50%;width:${x.up / maxS * 50}%` })),
        h('span.rt-val', `▲ ${x.up}`), h('span.rt-val.fell', `▼ ${x.down}`)];
    }, '.c4') : null);

  return { node: h('div', h('div.rt-split', over, detailEl), h('div.rt-pair', back, shifts)), detail };
}

// ================================================================ 4. How it was rated
function method(ctx) {
  const { D, c } = ctx, M = D.method;
  const how = h('section.panel',
    titled('How it was rated'),
    h('ul.rt-how',
      h('li', 'Two AI readers scored every castaway 1–5 on twelve traits.', help('Two different Claude models, working alone. Each saw the cast in a different order and the same six anchor accounts.')),
      h('li', 'They read written accounts of each season, not the episodes.'),
      h('li', 'Sources: ', h('a', { href: 'https://survivor.fandom.com', target: '_blank', rel: 'noopener' }, 'Survivor Wiki'), ' (CC BY-SA) and ', h('a', { href: 'https://en.wikipedia.org/wiki/Survivor_(American_TV_series)', target: '_blank', rel: 'noopener' }, 'Wikipedia'), ' episode summaries.'),
      h('li', 'A score counts only when both found evidence; it is their average.', M.thirdReads ? help(`${M.thirdReads} castaways the readers split on were read a third time; the middle score was used.`) : null),
      h('li', h('b', 'Rated is opinion, not measurement.'), help('The readers, and the accounts they read, know who won. They were told to score behaviour, not results; hindsight can still leak in.')),
      h('li', 'Scores describe behaviour on the show, not what a person is like.')));

  const agree = h('section.panel',
    titled('Do the two readers agree?', `Rank agreement between the readers inside each season: 1 = same order. Below ${D.agreeMin} a trait is greyed and left out of the headlines.`),
    traitRows(ctx, byGreyThen(D, i => D.traits[i].rho), i => {
      const t = D.traits[i];
      return [h('span.rt-track.zero', h('i.rt-half', { style: `left:${D.agreeMin * 100}%` }), h('i.rt-fill' + (t.grey ? '.dim' : ''), { style: `left:0;width:${clamp(t.rho ?? 0, 0, 1) * 100}%` }), h('b.rt-in', t.rho == null ? '–' : fmt(t.rho, 2))),
        h('span.rt-val', t.gap == null ? '–' : fmt(t.gap, 2)), h('span.rt-nn' + (t.rated < D.rows / 2 ? '.low' : ''), `${pct(t.rated / D.rows)} · ${t.rated}`)];
    }, '.c4b', { top: h('div.rt-row.rt-axis.top', h('span.rt-lab'), h('span', 'Agreement'), h('span.rt-val', 'Gap', help('Average distance between the two readers’ scores, in points.')), h('span.rt-nn', 'Rated', help(`Share of the ${D.rows} castaway-seasons both readers found evidence for. The rest have no score on that trait.`))) }),
    M.overlap?.length ? h('div.rt-n', 'Most alike: ', M.overlap.slice(0, 2).map(([a, b, r]) => `${labelOf(D, a)} and ${labelOf(D, b).toLowerCase()} (${signed(r)})`).join('; '), help('Correlation between two traits’ ratings. No pair is close enough (0.8) to be the same thing twice.')) : null);

  const hinds = D.traits.filter(t => t.hind), drops = hinds.filter(t => t.hind.flag === 'drop');
  const hind = h('section.panel',
    titled('Hindsight test', 'A third reader saw only the first third of each account, in five seasons. If early scores track the finish less, knowing the ending is inflating the link.'),
    hinds.length ? h('div.rt-head', h('p.sub', drops.length
      ? [bold(drops.map(t => t.label)), ': early text tracks the finish less. Part of those links looks like hindsight.']
      : 'Early text tracks the finish about as well as the full accounts.')) : null,
    hinds.length
      ? h('div.scroll', h('table.t.rt-hind', h('thead', h('tr', h('th', 'Trait'), h('th.num', 'Finish: early'), h('th.num', 'full'), h('th.num', 'Early vs full', help('How closely the early-text scores match the full-account scores (correlation).')), h('th.num', 'n'))),
        h('tbody', hinds.map(t => h('tr' + (t.hind.flag === 'drop' ? '.drop' : ''), h('th', t.label), h('td.num', h('b', signed(t.hind.early))), h('td.num', h('b', signed(t.hind.full))), h('td.num', fmt(t.hind.r, 2)), h('td.num', t.hind.n))))))
      : h('p.muted', 'Not run yet. It needs a third reader on five seasons.'));

  // ---- every rating
  const box = h('div.scroll.rt-all', h('p.muted', 'Loading…'));
  const search = h('input', { type: 'search', placeholder: 'Player', value: state.q, 'aria-label': 'Filter by player' });
  const pick = h('select', { 'aria-label': 'Season' }, h('option', { value: '' }, 'All rated seasons'));
  const count = h('span.rt-note');
  const all = h('section.panel.wide',
    titled('Every rating', 'Each castaway’s rated score per trait in that season, 1–5. Tap a trait to sort.'),
    h('div.bar.rt-filter', search, pick, count), box);
  const ready = loadJSON('data/traits.json').then(T => {
    const seasons = Object.fromEntries(c.seasons.map(s => [s.vs, s]));
    const rows = T.rows.map(r => {
      const p = c.players[r.id], ps = p?.seasons.find(s => s.vs === r.vs);
      const o = { id: r.id, vs: r.vs, n: seasons[r.vs]?.n ?? 0, name: ps?.name || p?.name || r.id, full: p?.full || '', place: ps?.place ?? null };
      r.s.forEach((v, k) => { o['t' + k] = v; });
      return o;
    }).sort((a, b) => a.n - b.n || a.place - b.place);
    for (const vs of [...new Set(rows.map(r => r.vs))]) pick.append(h('option', { value: vs, selected: vs === state.season }, `${sNo(vs)} ${seasons[vs]?.name ?? ''}`));
    const cols = [
      { key: 'name', label: 'Player', cell: r => h('a', { href: `#/player/${r.id}`, title: r.full }, r.name) },
      { key: 'n', label: 'S', num: true, cell: r => seasonLink(r.vs, String(r.n)) },
      { key: 'place', label: '#', num: true, help: 'Finish place: 1 = winner.' },
      ...T.traits.map((t, k) => ({ key: 't' + k, label: rot(t.label), num: true, cell: r => sq(r['t' + k]) })),
    ];
    const drawAll = () => {
      const q = state.q.trim().toLowerCase();
      const shown = rows.filter(r => (!state.season || r.vs === state.season) && (!q || r.name.toLowerCase().includes(q) || r.full.toLowerCase().includes(q)));
      count.textContent = `${shown.length} of ${rows.length}`;
      const t = table(cols, shown);
      t.classList.add('rt-grid', 'rt-full');
      box.replaceChildren(shown.length ? t : h('p.muted', 'No match.'));
    };
    search.addEventListener('input', () => { state.q = search.value; drawAll(); });
    pick.addEventListener('change', () => { state.season = pick.value; drawAll(); });
    drawAll();
  }).catch(e => { box.replaceChildren(h('p.muted', `Couldn’t load the ratings (${e.message}).`)); });

  return { node: h('div.grid.rt-method', how, agree, hind, all), ready };
}
/** "Rated for 311 of 917 (34%)": how many castaways have a score on the trait at all. */
const coverage = (D, t) => h('span', `Rated for ${t.rated} of ${D.rows} `, h(t.rated < D.rows / 2 ? 'b.rt-warn' : 'span', `(${pct(t.rated / D.rows)})`));
const labelOf = (D, key) => D.traits.find(t => t.key === key)?.label ?? key;
