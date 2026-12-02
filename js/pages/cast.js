// Cast: who gets cast and how each kind of person does. Route #/cast/<section>/<sub>.
// Data: data/cast.json (scripts/derive-cast.mjs). Definitions and sources: docs/cast-notes.md.
import { h, core, loadJSON, pct, fmt, playerLink, seasonLink, help, panel, table } from '../ui.js';

const V = new URL(import.meta.url).search; // the shell's ?v= stamp, reused for the stylesheet
function loadCss() {
  if (document.getElementById('cast-css')) return Promise.resolve();
  return new Promise(done => {
    const link = h('link', { id: 'cast-css', rel: 'stylesheet', href: 'css/cast.css' + V });
    link.onload = link.onerror = done;
    document.head.append(link);
  });
}

const SECTIONS = [['who', 'Who'], ['results', 'Results'], ['first', 'First out'], ['time', 'Over time'], ['extremes', 'Extremes']];
// Remembered sub-choice per section (also kept in the address so Back returns to it).
const subs = { who: 'percap', results: 'pctl', first: 'first', time: 'bipoc', extremes: '' };
const SUB_OK = {
  who: ['percap', 'count'], results: ['pctl', 'merge', 'jury', 'ftc', 'win', 'winners'], first: ['first', 'first3'],
  time: ['bipoc', 'african', 'asian', 'latin_american', 'native_american', 'lgbt', 'female', 'age40', 'under25', 'returning', 'medAge'], extremes: [''],
};

export async function render(el, params) {
  const [data, c] = await Promise.all([loadJSON('data/cast.json'), core(), loadCss()]);
  let sec = SECTIONS.some(s => s[0] === params[0]) ? params[0] : 'who';
  if (SUB_OK[sec].includes(params[1])) subs[sec] = params[1];
  el.className = 'cast';
  const body = h('div');
  const seg = h('div.seg.cast-seg', SECTIONS.map(([k, label]) => h('button', { 'data-k': k, onclick: () => { sec = k; draw(); } }, label)));
  el.append(h('div.bar', seg), body);
  const ctx = { data, c, get sub() { return subs[sec]; }, setSub(v) { subs[sec] = v; draw(); } };
  function draw() {
    // replaceState: the address follows the view (so Back from a player returns here) without re-running the router.
    history.replaceState(null, '', `#/cast/${sec}${subs[sec] ? '/' + subs[sec] : ''}`);
    for (const b of seg.children) b.classList.toggle('on', b.dataset.k === sec);
    body.replaceChildren(VIEWS[sec](ctx));
  }
  draw();
}

// ------------------------------------------------------------------ small pieces
const segOf = (options, current, pick) => h('div.seg', options.map(([k, label]) => h('button' + (k === current ? '.on' : ''), { onclick: () => pick(k) }, label)));
const small = (...kids) => h('small', ...kids);
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const tile = (big, label, why) => h('div.cast-stat', h('b', big), h('span', label, why ? help(why) : null));

/** Ranked bars: items [{label, value, text, title}] */
function barList(items, { max } = {}) {
  const m = max ?? Math.max(...items.map(i => i.value), 0) ?? 1;
  return h('div.cb', items.map(i => h('div.cb-row',
    h('span.cb-l', { title: i.title }, i.label), h('span.cb-b', h('i', { style: `width:${Math.max(0, Math.min(100, i.value / (m || 1) * 100)).toFixed(1)}%` })), h('span.cb-v', i.text))));
}

/** Columns chart: items [{v, title, on}] ; labels [[index, text]] ; mark = index a dashed line sits before ; hline = value */
function columns(items, { max, labels = [], mark, hline, height = 96 } = {}) {
  const m = max ?? Math.max(...items.map(i => i.v), 0) ?? 1;
  const n = items.length;
  const plot = h('div.cc-plot', { style: `height:${height}px` }, items.map(i => h('i' + (i.on ? '.on' : ''), { title: i.title, style: `height:${Math.max(i.v > 0 ? 2 : 0, i.v / (m || 1) * 100).toFixed(1)}%` })));
  if (mark != null) plot.append(h('span.cc-mark', { style: `left:${(mark / n * 100).toFixed(2)}%` }));
  if (hline != null && hline <= m) plot.append(h('span.cc-hline', { style: `bottom:${(hline / m * 100).toFixed(1)}%` }));
  return h('div.cc', plot, h('div.cc-axis', labels.map(([i, t]) => h('span', { style: `left:${((i + 0.5) / n * 100).toFixed(2)}%` }, t))));
}

/**
 * Dot-and-range rows. rows: [{label, v, lo, hi, ref, text:Node[], verdict}] on a shared [min,max] scale.
 * The dot is the group, the line its 95% range, the tick the comparison value. foot: {ref, show} adds a scale row.
 */
function whiskers(rows, [min, max], { goodHigh = true, foot } = {}) {
  const X = v => Math.max(0, Math.min(100, (v - min) / ((max - min) || 1) * 100)).toFixed(1);
  const out = h('div.cw', rows.map(r => {
    const tone = r.verdict === 'higher' ? (goodHigh ? 'good' : 'bad') : r.verdict === 'lower' ? (goodHigh ? 'bad' : 'good') : '';
    const plot = r.verdict === 'few'
      ? h('span.cw-p.few', 'too few')
      : h('span.cw-p', r.ref != null ? h('i.cw-ref', { style: `left:${X(r.ref)}%` }) : null,
        h('i.cw-ci', { style: `left:${X(r.lo)}%;width:${(X(r.hi) - X(r.lo)).toFixed(1)}%` }), h('i.cw-dot', { style: `left:${X(r.v)}%` }));
    return h('div.cw-row' + (tone ? '.' + tone : '') + (r.verdict === 'few' ? '.few' : ''), h('span.cw-l', r.label), plot, h('span.cw-v', r.text));
  }));
  if (foot) out.append(h('div.cw-row.cw-foot', h('span.cw-l'), h('span.cw-p',
    h('em', { style: 'left:0' }, foot.show(min)), h('em.mid', { style: `left:${X(foot.ref)}%` }, foot.show(foot.ref)), h('em', { style: 'right:0' }, foot.show(max))), h('span.cw-v')));
  return out;
}
const legend = (...parts) => h('div.cast-legend', parts);
const key = (cls, text) => h('span', h('i.' + cls), text);

// ------------------------------------------------------------------ Who
const TILES = { // column, row on an 11 x 8 grid
  AK: [0, 0], ME: [10, 0], VT: [9, 1], NH: [10, 1],
  WA: [0, 2], ID: [1, 2], MT: [2, 2], ND: [3, 2], MN: [4, 2], IL: [5, 2], WI: [6, 2], MI: [7, 2], NY: [8, 2], RI: [9, 2], MA: [10, 2],
  OR: [0, 3], NV: [1, 3], WY: [2, 3], SD: [3, 3], IA: [4, 3], IN: [5, 3], OH: [6, 3], PA: [7, 3], NJ: [8, 3], CT: [9, 3],
  CA: [0, 4], UT: [1, 4], CO: [2, 4], NE: [3, 4], MO: [4, 4], KY: [5, 4], WV: [6, 4], VA: [7, 4], MD: [8, 4], DE: [9, 4],
  AZ: [1, 5], NM: [2, 5], KS: [3, 5], AR: [4, 5], TN: [5, 5], NC: [6, 5], SC: [7, 5], DC: [8, 5],
  OK: [3, 6], LA: [4, 6], MS: [5, 6], AL: [6, 6], GA: [7, 6],
  HI: [0, 7], TX: [3, 7], FL: [8, 7], PR: [10, 7],
};

function viewWho({ data, sub, setSub }) {
  const w = data.who, P = w.people;
  const women = w.gender.find(g => g.k === 'Female').n;
  const share = n => pct(n / P);
  const stats = h('div.cast-stats',
    tile(fmt(P), 'people', 'Each person is counted once here, at their first season.'),
    tile(fmt(w.spots), 'cast spots', 'Returning players fill a spot each time they play.'),
    tile(w.age.median, 'median age'), tile(share(women), 'women'));

  // Age
  const ages = new Map(w.age.hist), lo = w.age.hist[0][0], hi = w.age.hist.at(-1)[0];
  const cols = []; for (let a = lo; a <= hi; a++) cols.push({ v: ages.get(a) || 0, title: `Age ${a}: ${ages.get(a) || 0}`, on: a === w.age.median });
  const tens = []; for (let a = Math.ceil(lo / 10) * 10; a <= hi; a += 10) tens.push([a - lo, a]);
  const bands = data.meta.ageBands;
  const eraRow = (label, b, n, med) => h('div.cast-era', h('span.cb-l', label),
    h('span.cast-stack', b.map((x, i) => h('i.b' + i, { style: `width:${(x.n / n * 100).toFixed(1)}%`, title: `${x.k}: ${x.n} of ${n} (${pct(x.n / n)})` }, x.n / n > 0.1 ? pct(x.n / n) : ''))),
    h('span.cb-v', med, small(' med')));
  const age = panel('Age at first season', h('div',
    columns(cols, { labels: tens }),
    h('p.cast-note', `Youngest ${lo}, oldest ${hi}, average ${w.age.mean}.`),
    legend(...bands.map((b, i) => key('b' + i, b))),
    eraRow('All', w.age.bands, P, w.age.median),
    w.age.byEra.map(e => eraRow('S' + e.era, e.bands, e.n, e.median))),
  { help: 'New players only, grouped by the ten-season block they first played in.' });

  // Gender, collar, flags
  const gender = panel('Gender', barList(w.gender.map(g => ({ label: g.k, value: g.n, text: [share(g.n), small(' ' + g.n)] })), { max: P }));
  const collar = panel('Collar', barList(w.collar.map(g => ({ label: g.k, value: g.n, text: [share(g.n), small(' ' + g.n)] })), { max: P }),
    { help: 'The dataset\'s own label, made by a model and marked experimental. Treat it as rough.' });
  const flags = panel('Dataset flags', barList(w.flags.map(g => ({ label: g.k, value: g.n, text: [share(g.n), small(' ' + g.n)] })), { max: P }),
    { help: 'The dataset\'s flags, taken from the Survivor Wiki. A person can have more than one; BIPOC means any of the four.' });

  // Jobs
  const jobs = panel('Jobs', barList(w.occ.map(o => ({ label: o.k, value: o.n, text: [share(o.n), small(' ' + o.n)], title: 'e.g. ' + o.eg.join(', ') }))),
    { help: 'Job titles sorted into groups by a keyword rule; first match wins. Other is whatever matched nothing.' });

  // States
  const mode = sub === 'count' ? 'count' : 'percap';
  const val = s => mode === 'count' ? s.n : s.per10m;
  const ranked = w.states.filter(s => s.n > 0).sort((a, b) => val(b) - val(a) || b.n - a.n);
  const scaleMax = val(ranked[Math.min(2, ranked.length - 1)]); // third-highest, so one outlier doesn't wash out the rest
  const grid = h('div.cast-tiles', w.states.map(s => {
    const [x, y] = TILES[s.abbr], t = Math.min(1, val(s) / scaleMax);
    return h('div' + (s.n ? '' : '.zero'), { style: `grid-column:${x + 1};grid-row:${y + 1};${s.n ? `background:rgba(47,163,154,${(0.15 + 0.85 * t).toFixed(2)})` : ''}`, title: `${s.name}: ${s.n} people, ${s.per10m} per 10 million` },
      h('b', s.abbr), h('span', s.n ? fmt(val(s)) : '0'));
  }));
  const list = h('div.scroll.cast-states', barList(ranked.map(s => ({
    label: s.name, value: val(s), text: mode === 'count' ? [fmt(s.n)] : [fmt(s.per10m, 1), small(' ' + s.n)],
  })), { max: scaleMax }));
  const states = panel('Home states', h('div',
    h('div.bar', segOf([['percap', 'Per capita'], ['count', 'Count']], mode, setSub),
      h('span.muted', mode === 'count' ? 'people' : 'people per 10 million residents', mode === 'count' ? null : help('Divided by the state\'s 2020 Census population, so big states don\'t lead on size alone.'))),
    h('div.cast-split', grid, list),
    h('p.cast-note', 'Outside the US: ' + w.outside.map(o => `${o.k} ${o.n}`).join(' · ') + '. None yet: ' + w.states.filter(s => !s.n).map(s => s.abbr).join(', ') + '.')),
  { wide: true });

  const cities = panel('Top home cities', barList(w.cities.map(x => ({ label: x.k, value: x.n, text: [fmt(x.n)] }))));

  // Returning players per season
  const allRet = w.returning.filter(r => r.ret === r.cast).length, mixed = w.returning.filter(r => r.ret > 0 && r.ret < r.cast).length;
  const ret = panel('Returning players by season', h('div',
    columns(w.returning.map(r => ({ v: r.ret / r.cast, title: `S${r.s}: ${r.ret} of ${r.cast} returning`, on: r.ret === r.cast })), { max: 1, labels: [0, 9, 19, 29, 39, 49].map(i => [i, 'S' + (i + 1)]), height: 70 }),
    h('p.cast-note', `${allRet} all-returnee seasons, ${mixed} mixed, ${w.returning.length - allRet - mixed} all new.`)));

  return h('div', stats, h('div.grid', age, jobs, h('div.cast-col', gender, flags, collar), states, h('div.cast-pair', cities, ret)));
}

// ------------------------------------------------------------------ Results
const METRICS = [
  ['pctl', 'Finish', 'Place as a percentile of that season\'s cast: winner 100, first out 0. Casts run 16 to 24, so raw places don\'t compare.'],
  ['merge', 'Merge', 'Was on the merged tribe at some point, by the dataset\'s tribe records.'],
  ['jury', 'Jury', 'Sat on the jury or reached the final. Edge of Extinction seasons put nearly everyone on the jury.'],
  ['ftc', 'Final', 'Faced the jury at Final Tribal Council: two or three people a season.'],
  ['win', 'Win', 'Share of the group\'s cast spots that ended in a win. One winner a season, so 5.5% overall.'],
  ['winners', 'Winners', 'The group\'s share of the 50 winners (dot) beside its share of all cast spots (tick).'],
];
const SCALE_MIN_N = 40;
const HOLDS ='A gap counts only if it keeps its sign in 99% of 4,000 season resamples, plus an exact test for rates.';

/** Sentence listing the differences that hold up for one metric. */
function verdictLine(data, metric, word, dims) {
  const hits = [];
  for (const d of dims) for (const g of d.groups) {
    const v = g[metric].verdict;
    if (v === 'higher' || v === 'lower') hits.push(`${d.key === 'age' ? 'ages ' : ''}${g.k}${d.key === 'expMixed' ? ' (mixed casts)' : ''} ${v}`);
  }
  return h('p.cast-verdict' + (hits.length ? '.hit' : ''),
    hits.length ? `Holds up: ${hits.join(', ')}. Others about the same.` : 'No group differs. All about the same as everyone else.', help(HOLDS));
}

function viewResults({ data, sub, setSub }) {
  const metric = sub, shareMode = metric === 'winners', m = shareMode ? 'win' : metric, isPctl = m === 'pctl';
  const meta = METRICS.find(x => x[0] === metric);
  const pick = g => shareMode ? { v: g.win.share.v, lo: g.win.share.lo, hi: g.win.share.hi, ref: g.share } : { v: g[m].v, lo: g[m].lo, hi: g[m].hi };
  // The scale is set by the larger groups (40+ cast spots); a small group's wide range is cut off at the edge instead of squeezing everyone.
  const shown = data.groups.flatMap(d => d.groups.filter(g => g[m].verdict !== 'few' && (shareMode || g.n >= SCALE_MIN_N)).map(pick));
  const lo = Math.min(...shown.map(s => Math.min(s.lo, s.ref ?? s.lo))), hi = Math.max(...shown.map(s => Math.max(s.hi, s.ref ?? s.hi)));
  const half = Math.ceil(Math.max(50 - lo, hi - 50) / 5) * 5; // finish: centred on 50, whole fives
  const scale = isPctl ? [50 - half, 50 + half] : [0, Math.min(1, hi * 1.05)];
  const show = v => isPctl ? fmt(v, Number.isInteger(v) ? 0 : 1) : pct(v);

  const panels = data.groups.map(d => {
    const base = (d.base || data.overall)[m];
    const rows = d.groups.map(g => {
      const st = g[m], p = pick(g);
      const text = shareMode ? [h('b', pct(p.v)), small(` ${st.x}/${st.share.of}`), small({ class: 'ref' }, ` casts ${pct(g.share)}`)]
        : isPctl ? [h('b', fmt(st.v, 1)), small(` ${st.n} spots`)] : [h('b', pct(st.v)), small(` ${st.x}/${st.n}`)];
      return { label: g.k, ...p, ref: shareMode ? g.share : base.v, text, verdict: st.verdict };
    });
    return panel(d.label, whiskers(rows, scale, { foot: shareMode ? null : { ref: base.v, show } }), {
      help: d.key === 'flags' ? 'The dataset\'s flags, from the Survivor Wiki. Groups overlap; each is compared with everyone outside it.'
        : d.key === 'expMixed' ? 'Only the nine seasons that mixed new and returning players, where the two can be compared directly.'
          : d.key === 'exp' ? 'All-returnee seasons average 50 by construction; see Mixed casts only.'
            : d.key === 'collar' ? 'The dataset\'s own model-made label, marked experimental.'
              : d.key === 'occ' ? 'Keyword rule on the job title; first match wins.'
                : d.key === 'region' ? 'Census region of the home state that season. Outside the states: Canada, Mexico, Puerto Rico.' : undefined,
    });
  });

  return h('div',
    h('div.bar', segOf(METRICS.map(x => [x[0], x[1]]), metric, setSub), help(meta[2])),
    verdictLine(data, m, meta[1], data.groups),
    legend(key('k-dot', 'group'), key('k-ci', '95% range'), key('k-ref', shareMode ? 'share of casts' : 'everyone'), key('k-good', 'holds up')),
    h('div.grid', panels));
}

// ------------------------------------------------------------------ First out
function viewFirst({ data, c, sub, setSub }) {
  const m = sub === 'first3' ? 'first3' : 'first';
  const dims = data.groups.filter(d => d.key !== 'expMixed');
  const shown = dims.flatMap(d => d.groups.filter(g => g[m].verdict !== 'few'));
  const hi = Math.max(...shown.map(g => Math.max(g[m].share.hi, g.share)));
  const scale = [0, Math.min(1, hi * 1.05)];
  const panels = dims.map(d => panel(d.label, whiskers(d.groups.map(g => ({
    label: g.k, v: g[m].share.v, lo: g[m].share.lo, hi: g[m].share.hi, ref: g.share, verdict: g[m].verdict,
    text: [h('b', pct(g[m].share.v)), small(` ${g[m].x}/${g[m].share.of}`), small({ class: 'ref' }, ` casts ${pct(g.share)}`)],
  })), scale, { goodHigh: false })));
  const player = id => c.players[id];
  const list = panel('Every first out', h('div.scroll.cast-firsts', table([
    { key: 's', label: 'Season', num: true, cell: r => seasonLink(r.vs) },
    { key: 'name', label: 'Name', cell: r => playerLink(r.id, player(r.id).full) },
    { key: 'age', label: 'Age', num: true },
    { key: 'gender', label: 'Gender' },
    { key: 'how', label: 'How' },
  ], data.first.list.map(r => ({ ...r, how: r.how.replace(/^1st v/, 'V'), s: Number(r.vs.slice(2)), name: player(r.id).full })), { sort: 's', asc: true })),
  { help: 'First person to leave each season, by any route. Two of them later returned to the same game.' });
  return h('div',
    h('div.bar', segOf([['first', 'First out'], ['first3', 'First 3 out']], m, setSub),
      help(m === 'first' ? 'Share of the 50 first exits that came from each group, beside the group\'s share of all cast spots.' : 'Share of the 150 earliest exits (first three each season) from each group, beside its share of cast spots.')),
    verdictLine(data, m, m === 'first' ? 'First out' : 'First 3 out', dims),
    legend(key('k-dot', m === 'first' ? 'share of first outs' : 'share of first 3'), key('k-ci', '95% range'), key('k-ref', 'share of casts'), key('k-bad', 'holds up')),
    h('div.grid', panels.slice(0, -1), h('div.cast-pair', panels.at(-1), list)));
}

// ------------------------------------------------------------------ Over time
const MEASURES = [
  ['bipoc', 'BIPOC'], ['african', 'African'], ['asian', 'Asian'], ['latin_american', 'Latin American'], ['native_american', 'Native American'],
  ['lgbt', 'LGBT'], ['female', 'Women'], ['under25', 'Under 25'], ['age40', 'Age 40+'], ['returning', 'Returning'], ['medAge', 'Median age'],
];
function viewTime({ data, c, sub, setSub }) {
  const t = data.time, first = t.targetFirstSeason;
  const rate = (r, k) => k === 'medAge' ? r.medAge : r[k] / r.cast;
  const cell = (r, k) => k === 'medAge' ? [fmt(r.medAge, 1)] : [pct(r[k] / r.cast), small(' ' + r[k])];
  const big = (label, r) => h('div.cast-stat', h('b', pct(r.bipoc / r.cast)), h('span', label, small(` ${r.bipoc} of ${r.cast}`)));
  const flagRows = MEASURES.slice(0, 6);
  const target = panel('Casting target', h('div',
    h('div.cast-ba', big(`Seasons 1–${first - 1}`, t.before), h('span.cast-arrow', '→'), big(`Seasons ${first}–50`, t.after)),
    h('p.cast-note', `New players only: ${pct(t.beforeNew.bipoc / t.beforeNew.cast)} (${t.beforeNew.bipoc} of ${t.beforeNew.cast}) → ${pct(t.afterNew.bipoc / t.afterNew.cast)} (${t.afterNew.bipoc} of ${t.afterNew.cast}).`),
    h('table.t.cast-t', h('thead', h('tr', h('th', 'Share of casts'), h('th.num', `S1–${first - 1}`), h('th.num', `S${first}–50`))),
      h('tbody', flagRows.map(([k, label]) => h('tr', h('td', label), h('td.num', cell(t.before, k)), h('td.num', cell(t.after, k))))))),
  { help: `CBS said in November 2020 its reality casts would be at least 50% BIPOC from the 2021–22 season. Season ${first} was the first.` });

  const k = sub, label = MEASURES.find(x => x[0] === k)[1], isAge = k === 'medAge';
  const max = isAge ? Math.max(...t.seasons.map(s => s.medAge)) : Math.max(0.6, ...t.seasons.map(s => rate(s, k)));
  const chart = panel('Season by season', h('div',
    h('div.bar', h('select', { 'aria-label': 'Measure', onchange: e => setSub(e.target.value) }, MEASURES.map(([v, l]) => h('option', { value: v, selected: v === k }, l))),
      h('span.muted', isAge ? 'median age of the cast' : 'share of each cast')),
    columns(t.seasons.map(s => ({
      v: rate(s, k), on: s.s >= first,
      title: `S${s.s} ${c.seasons.find(x => x.vs === s.vs)?.name || ''}: ` + (isAge ? s.medAge : `${s[k]} of ${s.cast} (${pct(rate(s, k))})`),
    })), { max, mark: first - 1, hline: isAge ? null : 0.5, labels: [0, 9, 19, 29, 39, 49].map(i => [i, 'S' + (i + 1)]), height: 120 }),
    legend(key('k-col', `seasons 1–${first - 1}`), key('k-colon', `seasons ${first}–50`), isAge ? null : key('k-half', '50%'))),
  { wide: true });

  const eraHead = () => h('thead', h('tr', h('th', ''), t.eras.map(e => h('th.num', e.era))));
  const eras = panel('By ten-season block', h('div.cast-x', h('table.t.cast-t.cast-eras', eraHead(), h('tbody',
    h('tr', h('td', 'Cast spots'), t.eras.map(e => h('td.num', fmt(e.cast)))),
    MEASURES.map(([key2, l]) => h('tr' + (key2 === k ? '.sel' : ''), h('td', l), t.eras.map(e => h('td.num', cell(e, key2)))))))),
  { help: 'Share of all cast spots in the block; the small number is the count.' });

  const finish = panel('Finish by block', h('div.cast-x', h('table.t.cast-t.cast-eras', eraHead(), h('tbody', t.pctlByEra.flatMap(d => [
    h('tr.head', h('td', { colspan: t.eras.length + 1 }, d.label)),
    ...d.groups.map(g => h('tr', h('td', g.k), g.eras.map(e => h('td.num' + (e.verdict === 'higher' ? '.good' : e.verdict === 'lower' ? '.bad' : e.n < data.meta.eraMinN ? '.few' : ''),
      e.n ? [fmt(e.v, 1), small(' ' + e.n)] : '–')))),
  ])))),
  { help: 'Average finish percentile (50 is the middle) and cast spots. Coloured only when the gap holds up; under 20 spots is greyed.' });

  finish.classList.add('cast-last'); // third column on a laptop, below the chart on a phone
  return h('div', h('div.grid', target, eras, finish, chart));
}

// ------------------------------------------------------------------ Extremes
function viewExtremes({ data, c }) {
  const x = data.extremes, P = id => c.players[id];
  const people = (title, list, why) => panel(title, table([
    { key: 'name', label: 'Name', cell: r => playerLink(r.id, P(r.id).full) },
    { key: 'age', label: 'Age', num: true },
    { key: 'vs', label: 'Season', num: true, cell: r => seasonLink(r.vs) },
    { key: 'place', label: 'Finish', num: true, fmt: v => ordinal(v) },
  ], list.map(r => ({ ...r, name: P(r.id).full }))), { help: why });
  const tallies = (title, list, why) => panel(title, h('div.scroll', list.map(s => h('div.cast-tally',
    h('b', s.n), h('span', s.k), h('div', s.winners.flatMap((wn, i) => [i ? ' · ' : null, playerLink(wn.id, P(wn.id).name), ' ', seasonLink(wn.vs)]))))), { help: why });
  const tie = 'Ages are whole years in the dataset; ties are ordered by birth date against the premiere.';
  return h('div.grid',
    people('Youngest castaways', x.youngest, tie), people('Oldest castaways', x.oldest, 'A returning player appears once per season played.'),
    people('Youngest winners', x.youngestWinners, tie), people('Oldest winners', x.oldestWinners),
    people('Oldest in a final', x.oldestFinalists, 'Reached Final Tribal Council, win or lose.'), people('Youngest in a final', x.youngestFinalists, tie),
    tallies('Winners by home state', x.winnerStates, 'Home state in the season they won. A two-time winner counts twice.'),
    tallies('Winners by job group', x.winnerOcc, 'Same keyword job groups as the Who tab.'));
}

const VIEWS = { who: viewWho, results: viewResults, first: viewFirst, time: viewTime, extremes: viewExtremes };
