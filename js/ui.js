// Shared helpers for every page. Page builders: don't edit this file; put extra helpers in your own page file.
const jsonCache = new Map();
/** Fetch a JSON file once (path relative to the site root). */
export function loadJSON(path) {
  if (!jsonCache.has(path)) jsonCache.set(path, fetch(path + '?v=' + DATA_V).then(r => {
    if (!r.ok) throw new Error(path + ' ' + r.status);
    return r.json();
  }));
  return jsonCache.get(path);
}
const DATA_V = '2026-12-01.3';

/** The season list + player index (see scripts/derive-core.mjs). */
export const core = () => loadJSON('data/core.json');

/** Tiny element builder: h('div.panel', {onclick}, child, 'text'). */
export function h(tag, attrs, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (v != null && v !== false) el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
  return el;
}

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = (x, d = 0) => x == null || Number.isNaN(x) ? '–' : Number(x).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
export const pct = (x, d = 0) => x == null || Number.isNaN(x) ? '–' : (x * 100).toFixed(d) + '%';

export const playerHref = id => `#/player/${id}`;
export const seasonHref = vs => `#/season/${vs}`;
export const playerLink = (id, name) => h('a', { href: playerHref(id) }, name);
export const seasonLink = (vs, label) => h('a', { href: seasonHref(vs) }, label ?? vs.replace(/^US0?/, 'S'));

/** Small "?" that explains WHY a number matters (tap to open). */
export const help = text => h('span.q', { role: 'button', 'aria-label': 'Why this matters' }, '?', h('span.tip', text));

/** Red→green colour for a good/bad number. t in [0,1] (1 = good). */
export function scaleColor(v, lo, hi, higherIsBetter = true) {
  if (v == null || hi === lo) return null;
  let t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  if (!higherIsBetter) t = 1 - t;
  return `hsl(${Math.round(t * 120)} 55% 42%)`;
}

/**
 * Sortable table. cols: [{key, label, num?, fmt?(v,row), cell?(row)->Node, color?(v)->css, help?}]
 * opts: {sort: key, asc: false, limit, rowClick(row)}
 */
export function table(cols, rows, opts = {}) {
  let sortKey = opts.sort ?? null, asc = !!opts.asc;
  const t = h('table.t');
  const thead = h('thead'), tbody = h('tbody');
  t.append(thead, tbody);
  const draw = () => {
    thead.innerHTML = '';
    thead.append(h('tr', cols.map(c => {
      const th = h('th' + (c.num ? '.num' : ''), { onclick: e => { if (e.target.closest('.q')) return; /* the "?" opens its tip, it doesn't sort */ asc = sortKey === c.key ? !asc : !c.num; sortKey = c.key; draw(); } }, c.label, c.help ? help(c.help) : null);
      if (c.key === sortKey) th.classList.add('sorted', ...(asc ? ['asc'] : []));
      return th;
    })));
    let r = [...rows];
    if (sortKey) {
      const c = cols.find(x => x.key === sortKey);
      const val = c?.sortVal || (row => row[sortKey]);
      r.sort((a, b) => {
        const x = val(a), y = val(b);
        if (x == null) return 1; if (y == null) return -1;
        return (x < y ? -1 : x > y ? 1 : 0) * (asc ? 1 : -1);
      });
    }
    if (opts.limit) r = r.slice(0, opts.limit);
    tbody.innerHTML = '';
    for (const row of r) {
      const tr = h('tr', opts.rowClick ? { onclick: () => opts.rowClick(row), style: 'cursor:pointer' } : null);
      for (const c of cols) {
        const v = row[c.key];
        const td = h('td' + (c.num ? '.num' : ''));
        if (c.cell) td.append(c.cell(row)); else td.textContent = c.fmt ? c.fmt(v, row) : (v ?? '–');
        const col = c.color?.(v, row); if (col) td.style.color = col;
        tr.append(td);
      }
      tbody.append(tr);
    }
  };
  draw();
  return t;
}

const SVGNS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
}

/** Horizontal bar chart. items: [{label, value, color?, title?}] */
export function barChart(items, { width = 420, barH = 18, fmtV = v => fmt(v, 0), max } = {}) {
  const m = (max ?? Math.max(...items.map(i => i.value), 0)) || 1;
  const labelW = 120, H = items.length * (barH + 4) + 4;
  const s = svg('svg', { class: 'chart', viewBox: `0 0 ${width} ${H}` });
  items.forEach((it, i) => {
    const y = 2 + i * (barH + 4), w = Math.max(0, (width - labelW - 50) * it.value / m);
    s.append(
      svg('text', { x: labelW - 6, y: y + barH * 0.7, 'text-anchor': 'end' }, it.label),
      svg('rect', { x: labelW, y, width: w, height: barH, rx: 3, fill: it.color || 'var(--accent)' }, svg('title', {}, it.title || `${it.label}: ${fmtV(it.value)}`)),
      svg('text', { x: labelW + w + 4, y: y + barH * 0.7 }, fmtV(it.value)),
    );
  });
  return s;
}

/** Simple line/point chart. series: [{name, color, points:[{x,y,label?}]}] */
export function lineChart(series, { width = 520, height = 220, xLabel = '', yLabel = '', yMin, yMax, dots = true, lines = true } = {}) {
  const pts = series.flatMap(s => s.points);
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = yMin ?? Math.min(...ys), y1 = yMax ?? Math.max(...ys);
  const L = 36, R = 10, T = 10, B = 26;
  const X = x => L + (x - x0) / ((x1 - x0) || 1) * (width - L - R);
  const Y = y => height - B - (y - y0) / ((y1 - y0) || 1) * (height - T - B);
  const s = svg('svg', { class: 'chart', viewBox: `0 0 ${width} ${height}` });
  s.append(svg('line', { class: 'axis', x1: L, y1: height - B, x2: width - R, y2: height - B }), svg('line', { class: 'axis', x1: L, y1: T, x2: L, y2: height - B }));
  s.append(svg('text', { x: L - 4, y: T + 8, 'text-anchor': 'end' }, fmt(y1, 1)), svg('text', { x: L - 4, y: height - B, 'text-anchor': 'end' }, fmt(y0, 1)));
  s.append(svg('text', { x: L, y: height - 8 }, fmt(x0)), svg('text', { x: width - R, y: height - 8, 'text-anchor': 'end' }, fmt(x1)));
  if (xLabel) s.append(svg('text', { x: (L + width) / 2, y: height - 8, 'text-anchor': 'middle' }, xLabel));
  if (yLabel) s.append(svg('text', { x: L + 6, y: T + 8 }, yLabel)); // right of the axis, clear of the top tick
  for (const se of series) {
    const p = [...se.points].sort((a, b) => a.x - b.x);
    if (lines && p.length > 1) s.append(svg('polyline', { points: p.map(q => `${X(q.x)},${Y(q.y)}`).join(' '), fill: 'none', stroke: se.color || 'var(--accent)', 'stroke-width': 2 }));
    if (dots) for (const q of p) s.append(svg('circle', { cx: X(q.x), cy: Y(q.y), r: 3, fill: se.color || 'var(--accent)' }, svg('title', {}, q.label || `${se.name}: ${fmt(q.y, 2)}`)));
  }
  return s;
}

/** Wrap content in a titled panel: panel('Most immunity wins', node, {wide, help}) */
export function panel(title, content, { wide = false, help: why } = {}) {
  return h('section.panel' + (wide ? '.wide' : ''), h('h2', title, why ? help(why) : null), content);
}
