// #/patterns — what winners have in common, and what goes with finishing higher (seasons 1–50).
// Data: data/patterns.json (scripts/derive-patterns.mjs). Definitions and sources: docs/patterns-notes.md.
// Every finding is one panel: title + "?", a headline with the number, a small chart, the counts.
import { h, svg, loadJSON, help, table, playerLink, seasonLink } from '../ui.js';

const Q = new URL(import.meta.url).search; // same ?v= as the router gave this module

/** Add css/patterns.css once and wait for it, so the page never flashes unstyled. */
let cssReady;
function ensureCss() {
  cssReady ||= new Promise(done => {
    const link = h('link', { rel: 'stylesheet', href: 'css/patterns.css' + Q });
    link.onload = link.onerror = done;
    document.head.append(link);
    setTimeout(done, 3000);
  });
  return cssReady;
}

// Number formats (the same codes scripts/derive-patterns.mjs uses in its headlines).
const F = {
  d0: x => x.toFixed(0), d1: x => x.toFixed(1), d2: x => x.toFixed(2),
  pct: x => (x * 100).toFixed(0) + '%', pct1: x => (x * 100).toFixed(1) + '%', pct0: x => x.toFixed(0) + '%',
  spct: x => (x >= 0 ? '+' : '−') + Math.abs(x * 100).toFixed(0) + '%', x2: x => x.toFixed(2) + '×',
};
// One colour per group, the same in every chart. Every mark is also labelled, so colour never works alone.
const G = { W: 'var(--accent)', F: 'var(--accent2)', J: 'var(--muted)', P: '#7f7163' };
const sNo = vs => 'S' + Number(vs.slice(2));

/** "[[p:US0321|Fabio]] won [[s:US21|S21]]" -> text and links. */
function rich(text) {
  const out = [], re = /\[\[(p|s):([^|\]]+)\|([^\]]+)\]\]/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(m[1] === 'p' ? playerLink(m[2], m[3]) : seasonLink(m[2], m[3]));
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const state = { back: null }; // { hash, top }: where to put the scroll when Back returns here

export async function render(el, params) {
  const [data] = await Promise.all([loadJSON('data/patterns.json'), ensureCss()]);
  const view = document.getElementById('view');
  const sections = data.sections;
  let tab = sections.some(s => s.id === params[0]) ? params[0] : sections[0].id;
  const hashOf = id => (id === sections[0].id ? '#/patterns' : '#/patterns/' + id);

  const body = h('div.grid');
  const seg = h('div.seg', sections.map(s => h('button', {
    'data-k': s.id,
    onclick: () => {
      if (tab === s.id) return;
      tab = s.id;
      history.replaceState(null, '', hashOf(tab)); // Back returns to this section
      draw();
      view.scrollTop = 0;
    },
  }, s.label)));
  const note = h('span.pt-note', `Seasons 1–${data.seasons}`,
    help('“More” or “less” appears only when chance alone would give that gap under 1 time in 100.'));
  const root = h('div.pt', h('div.bar', seg, note), body);
  el.append(root);

  // Leaving through a link: remember the scroll so Back lands on the same panel.
  root.addEventListener('click', e => {
    if (e.target.closest('a[href^="#/"]')) state.back = { hash: hashOf(tab), top: view.scrollTop };
  });

  function draw() {
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === tab));
    body.innerHTML = '';
    body.append(...sections.find(s => s.id === tab).findings.map(f => finding(f, data)));
  }
  draw();
  if (state.back && state.back.hash === hashOf(tab)) view.scrollTop = state.back.top;
  state.back = null;
}

// ---------------------------------------------------------------- one finding = one panel
function finding(f, data) {
  const c = f.chart;
  const wide = c.type === 'tiles' || (c.type === 'table' && f.wide);
  const draw = { tiles, bars, dots, cols, line: scatter, table: tableOf }[c.type];
  // Bar and dot rows already carry their own n: don't repeat the same counts underneath.
  const rowN = (c.type === 'bars' || c.type === 'dots') && c.items.every(i => i.n != null);
  const plain = rowN && [i => `${i.n} ${i.label.toLowerCase()}`, i => `${i.n} ${i.label}`, i => `${i.n} seasons`]
    .some(fn => f.counts === 'n: ' + c.items.map(fn).join(' · '));
  return h('section.panel.pt-f' + (wide ? '.wide' : '') + (f.span === 2 ? '.pt-span2' : ''), { 'data-id': f.id },
    h('div.pt-k', h('h2', f.kicker), help(f.help)),
    h('p.pt-head', rich(f.head)),
    draw ? draw(c, data) : null,
    f.list ? h('ul.pt-list', f.list.map(t => h('li', rich(t)))) : null,
    f.counts && !plain ? h('div.pt-n', f.counts) : null);
}

// ---------------------------------------------------------------- charts
function tiles(c) {
  return h('div.pt-tiles', c.items.map(i => h('div.pt-tile', h('b', i.value), h('span', i.label, i.note ? ` · ${i.note}` : ''))));
}

/** Horizontal bars with the value and n written on every row. Handles values below zero. */
function bars(c) {
  const fmt = F[c.fmt] || F.d1;
  const vals = c.items.map(i => i.value);
  const lo = Math.min(0, ...vals), hi = c.max ?? Math.max(0, ...vals), span = (hi - lo) || 1;
  const zero = (0 - lo) / span * 100;
  return h('div.pt-rows', c.items.map(i => {
    const at = (i.value - lo) / span * 100;
    return h('div.pt-row',
      h('span.pt-lab', i.label),
      h('span.pt-track',
        lo < 0 ? h('i.pt-zero', { style: `left:${zero}%` }) : null,
        h('i.pt-fill', { style: `left:${Math.min(zero, at)}%;width:${Math.max(Math.abs(at - zero), 0.6)}%;background:${G[i.g] || G.F}` })),
      h('span.pt-val', fmt(i.value)),
      h('span.pt-nn', 'n ' + i.n));
  }));
}

/** One dot per row on a shared scale, with its 95% range when there is one, and a reference line. */
function dots(c) {
  const fmt = F[c.fmt] || F.d0;
  const pos = v => Math.max(0, Math.min(100, (v - c.min) / (c.max - c.min) * 100));
  const rows = c.items.map(i => h('div.pt-row' + (i.gap ? '.pt-gap' : ''),
    h('span.pt-lab', i.label),
    h('span.pt-track.pt-line',
      h('i.pt-ref', { style: `left:${pos(c.ref)}%` }),
      i.lo != null ? h('i.pt-ci', { style: `left:${pos(i.lo)}%;width:${pos(i.hi) - pos(i.lo)}%` }) : null,
      h('i.pt-dot', { style: `left:${pos(i.value)}%` })),
    h('span.pt-val', fmt(i.value)),
    h('span.pt-nn', i.note || 'n ' + i.n)));
  const axis = h('div.pt-row.pt-axis', h('span.pt-lab'),
    h('span.pt-ends', h('span', c.axis[0]), h('span.pt-mid', { style: `left:${pos(c.ref)}%` }, fmt(c.ref)), h('span', c.axis[1])),
    h('span.pt-val'), h('span.pt-nn'));
  return h('div.pt-rows', rows, axis);
}

const legend = series => h('div.pt-legend', series.map(s => h('span', h('i', { style: `background:${G[s.g] || G.F}` }), s.name)));

/** Vertical columns by category; with two series the first one carries the labels. */
function cols(c) {
  const fmt = F[c.fmt] || F.d0;
  const W = 340, H = 150, L = 4, T = 14, B = 18, n = c.cats.length, k = c.series.length;
  const max = Math.max(...c.series.flatMap(s => s.values)) || 1;
  const slot = (W - L * 2) / n, bw = Math.min(26, (slot - 8) / k - 2);
  const s = svg('svg', { class: 'chart pt-svg', viewBox: `0 0 ${W} ${H}` });
  s.append(svg('line', { class: 'axis', x1: L, y1: H - B, x2: W - L, y2: H - B }));
  c.cats.forEach((cat, i) => {
    const cx = L + slot * i + slot / 2, x0 = cx - (k * (bw + 2) - 2) / 2;
    c.series.forEach((se, j) => {
      const v = se.values[i], bh = (H - T - B) * v / max, x = x0 + j * (bw + 2);
      s.append(svg('rect', { x, y: H - B - bh, width: bw, height: Math.max(bh, 0.5), rx: 3, fill: G[se.g] || G.F },
        svg('title', {}, `${se.name}, ${cat}: ${fmt(v)} (${se.counts[i]})`)));
      if (j === 0) s.append(svg('text', { class: 'pt-v', x: x + bw / 2, y: H - B - bh - 3, 'text-anchor': 'middle' }, fmt(v)));
    });
    s.append(svg('text', { x: cx, y: H - 5, 'text-anchor': 'middle' }, cat));
  });
  return h('div.pt-chart', k > 1 ? legend(c.series) : null, s);
}

/** Dots on two axes (no connecting line), with a zero line or a "same as before" diagonal. */
function scatter(c) {
  const pts = c.series.flatMap(s => s.points);
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const x0 = c.xMin ?? Math.min(...xs), x1 = c.xMax ?? Math.max(...xs);
  const pad = (Math.max(...ys) - Math.min(...ys)) * 0.06;
  const y0 = c.yMin ?? Math.min(...ys) - pad, y1 = c.yMax ?? Math.max(...ys) + pad;
  const W = 340, H = 200, L = 34, R = 8, T = 8, B = 26;
  const X = x => L + (x - x0) / ((x1 - x0) || 1) * (W - L - R), Y = y => H - B - (y - y0) / ((y1 - y0) || 1) * (H - T - B);
  const s = svg('svg', { class: 'chart pt-svg', viewBox: `0 0 ${W} ${H}` });
  s.append(svg('line', { class: 'axis', x1: L, y1: H - B, x2: W - R, y2: H - B }), svg('line', { class: 'axis', x1: L, y1: T, x2: L, y2: H - B }));
  const yTick = (v, txt) => s.append(svg('text', { x: L - 4, y: Y(v) + 3, 'text-anchor': 'end' }, txt));
  yTick(y1, Math.round(y1)); yTick(y0, Math.round(y0));
  if (c.ref != null && c.ref > y0 && c.ref < y1) {
    s.append(svg('line', { class: 'pt-refline', x1: L, y1: Y(c.ref), x2: W - R, y2: Y(c.ref) }));
    yTick(c.ref, c.ref);
  }
  if (c.diag) {
    s.append(svg('line', { class: 'pt-refline', x1: X(x0), y1: Y(x0), x2: X(x1), y2: Y(x1) }));
  }
  s.append(svg('text', { x: L, y: H - 9 }, Math.round(x0)), svg('text', { x: W - R, y: H - 9, 'text-anchor': 'end' }, Math.round(x1)));
  if (c.xLabel) s.append(svg('text', { x: (L + W - R) / 2, y: H - 9, 'text-anchor': 'middle' }, c.xLabel + ' →'));
  for (const se of c.series) for (const p of se.points) {
    s.append(svg('circle', { class: 'pt-pt', cx: X(p.x), cy: Y(p.y), r: 3.2, fill: G[se.g] || G.F }, svg('title', {}, p.label || `${p.x}, ${p.y}`)));
  }
  return h('div.pt-chart', c.yLabel ? h('div.pt-ylab', '↑ ' + c.yLabel + (c.diag ? ' · above the line = better' : '')) : null, s);
}

// ---------------------------------------------------------------- tables
const signed = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '%';
const TABLES = {
  edit: () => ({ cols: [
    { key: 'name', label: 'Player', cell: r => playerLink(r.id, r.name) },
    { key: 'vs', label: 'Season', sortVal: r => Number(r.vs.slice(2)), cell: r => seasonLink(r.vs, sNo(r.vs)) },
    { key: 'place', label: 'Place', num: true },
    { key: 'conf', label: 'Shown', num: true, help: 'Confessionals in the season.' },
    { key: 'idx', label: 'Vs expected', num: true, fmt: signed },
  ] }),
  mixed: () => ({ cols: [
    { key: 'vs', label: 'Season', sortVal: r => Number(r.vs.slice(2)), cell: r => seasonLink(r.vs, sNo(r.vs)) },
    { key: 'n', label: 'Returnees', num: true, fmt: (v, r) => `${v} of ${r.cast}` },
    { key: 'avg', label: 'Finish', num: true, help: 'Returnees’ average share of the cast outlasted: 0 first out, 100 winner.' },
    { key: 'best', label: 'Best', num: true },
    { key: 'won', label: 'Won by', sortVal: r => (r.won ? r.won.name : null), cell: r => (r.won ? playerLink(r.won.id, r.won.name) : '–') },
  ] }),
  champs: () => ({ scroll: true, cols: [
    { key: 'name', label: 'Winner', cell: r => playerLink(r.id, r.name) },
    { key: 'won', label: 'Won', sortVal: r => Number(r.won.slice(2)), cell: r => seasonLink(r.won, sNo(r.won)) },
    { key: 'vs', label: 'Back in', sortVal: r => Number(r.vs.slice(2)), cell: r => seasonLink(r.vs, sNo(r.vs)) },
    { key: 'place', label: 'Place', num: true, fmt: (v, r) => `${v} of ${r.cast}` },
  ] }),
  pred: () => ({ scroll: true, cols: [
    { key: 'vs', label: 'Season', sortVal: r => Number(r.vs.slice(2)), cell: r => seasonLink(r.vs, sNo(r.vs)) },
    { key: 'name', label: 'Winner', cell: r => playerLink(r.id, r.name) },
    { key: 'rank', label: 'Rank', num: true, fmt: (v, r) => (v == null ? '–' : `${v}/${r.n}`), help: 'Winner’s rank among the players at the merge.' },
    { key: 'top', label: 'Score’s top 3', sortVal: r => r.top[0].name, cell: r => h('span', r.top.flatMap((p, i) => [i ? ', ' : '', playerLink(p.id, p.name)])) },
  ] }),
};
function tableOf(c) {
  const spec = TABLES[c.kind]();
  const t = table(spec.cols, c.rows);
  return h('div.scroll.pt-table' + (spec.scroll ? '' : '.pt-all'), t);
}
