// data/traits-analysis.json: everything the Traits page (#/traits) shows about the RATED traits.
// Reads data/traits.json + data/traits-reliability.json (written by scripts/traits/merge-ratings.mjs),
// data/core.json, data/seasons.json (era cut-offs) and the raw castaways / boot_mapping tables.
// Works for any number of rated seasons (3 pilot seasons or all 50). Definitions: docs/traits-notes.md.
// Run: node scripts/derive-traits.mjs
import fs from 'node:fs';
import path from 'node:path';
import { OUT, raw, write, round, groupBy } from './lib.mjs';
import * as S from './traits-stats.mjs';

const read = f => JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));
const T = read('traits.json'), REL = read('traits-reliability.json'), core = read('core.json');
const ERAS = read('seasons.json').eras.map(({ key, name, from, to }) => ({ key, name, from, to })); // the Seasons page's eras
const K = T.traits.map(t => t.key), NT = K.length;
const each = f => K.map((k, i) => f(i, k));

const MIN_ROWS = 20;        // a trait needs this many scored castaways before any test is run
const MIN_COUNT = 10;       // nothing from fewer cases than this is shown as a finding
const AGREE_MIN = 0.5;      // reader agreement below this: greyed and left out of the headlines
const SHRINK = 0.5;         // controlled link under this share of the plain one: "shrinks", not "holds"
const HIND_MIN = 15;        // hindsight numbers are shown from this many castaways
const HIND_GAP = 0.1;       // early-text and full-text links this far apart count as different

// ---------------------------------------------------------------- who got how far
const castaways = raw('castaways');   // one row per castaway per season: place, jury, finalist, winner
const bootMap = raw('boot_mapping');  // who was on which tribe at every stage of the game
const castSize = {};
for (const c of castaways) castSize[c.version_season] = (castSize[c.version_season] || 0) + 1;
// Made the merge: was on the merged tribe while in the game, at any stage (so a player who came back from
// Redemption Island or the Edge of Extinction after the merge counts; one left on the Edge does not).
const merged = new Set(), edgeSeasons = new Set();
for (const r of bootMap) {
  if (r.tribe_status === 'Merged' && (r.game_status === 'In the game' || r.game_status === 'Returned')) merged.add(r.version_season + '|' + r.castaway_id);
  if (r.game_status === 'Edge of Extinction') edgeSeasons.add(r.version_season);
}
const P = new Map(castaways.map(c => {
  const key = c.version_season + '|' + c.castaway_id, cast = castSize[c.version_season], merge = merged.has(key);
  // Reached the jury phase: sat on the jury or in the final. In the two Edge of Extinction seasons everyone
  // voted out became a juror, so a juror there counts only if they also played after the merge.
  const jury = c.finalist || (c.jury && (merge || !edgeSeasons.has(c.version_season)));
  return [key, { id: c.castaway_id, vs: c.version_season, n: c.season, place: c.place, cast,
    fin: (cast - c.place) / (cast - 1), merge, jury, final: !!c.finalist, win: !!c.winner }];
}));

// ---------------------------------------------------------------- rated rows
const R = T.rows.map(r => {
  const p = P.get(r.vs + '|' + r.id);
  if (!p) throw new Error(`rated row ${r.vs} ${r.id} is not in the castaways table`);
  return { ...r, ...p, shift: r.shift || null };
});
const bySeason = groupBy(R, r => r.vs);
for (const rs of Object.values(bySeason)) { const z = S.volumePctl(rs); rs.forEach((r, i) => { r.z = z[i]; }); }
const ratedSeasons = Object.keys(bySeason).sort();

/** One group per season: the castaways scored on trait i (and passing `keep`), their percentile, an outcome, text volume. */
function groupsFor(i, y, keep) {
  const out = [];
  for (const vs of ratedSeasons) {
    const rows = bySeason[vs].filter(r => r.s[i] != null && (!keep || keep(r)));
    if (rows.length < S.MIN_GROUP) continue;
    out.push({ vs, rows, x: S.pctlWithin(rows.map(r => r.s[i])), y: rows.map(y), z: rows.map(r => r.z) });
  }
  return out;
}
const nOf = gs => S.sum(gs.map(g => g.rows.length));
const testable = gs => gs.length >= 2 && nOf(gs) >= MIN_ROWS;

/** Plain and text-controlled link for one set of groups. */
function link(label, gs, { ci = false } = {}) {
  if (!testable(gs)) return { n: nOf(gs), seasons: gs.length, plain: { r: null, p: null }, ctl: { r: null, p: null } };
  const a = S.permWithin(label, gs), b = S.permWithinControlled(label + ':ctl', gs);
  const plain = { r: round(a.r, 3), p: round(a.p, 4) }, ctl = { r: round(b.r, 3), p: round(b.p, 4) };
  if (ci && gs.length >= MIN_COUNT) {
    const [lo, hi] = S.bootGroups(label, gs, g => S.withinCorr(g).r), [lo2, hi2] = S.bootGroups(label + ':ctl', gs, g => S.partialWithin(g).r);
    Object.assign(plain, { lo: round(lo, 3), hi: round(hi, 3) }); Object.assign(ctl, { lo: round(lo2, 3), hi: round(hi2, 3) });
  }
  return { n: a.n, seasons: a.groups, plain, ctl };
}

/** Benjamini-Hochberg over the twelve traits, for the plain and the controlled p-values separately. */
function markFdr(links) {
  for (const side of ['plain', 'ctl']) {
    const { pass, adj } = S.bh(links.map(l => l[side].p));
    links.forEach((l, i) => { l[side].sig = pass[i]; l[side].q = round(adj[i], 4); });
  }
}
const grey = i => !(REL.traits[K[i]]?.rho >= AGREE_MIN);
function verdict(i, l) {
  if (grey(i)) return 'disagree';
  if (l.plain.r == null) return 'few';
  // With hundreds of castaways a tiny leftover still passes the test, so "holds" also needs half the size to remain.
  if (l.plain.sig && l.ctl.sig && Math.sign(l.plain.r) === Math.sign(l.ctl.r)) return Math.abs(l.ctl.r) < SHRINK * Math.abs(l.plain.r) ? 'shrinks' : 'holds';
  if (l.plain.sig) return 'fades';
  if (l.ctl.sig) return 'hidden';
  return 'none';
}

// ---------------------------------------------------------------- 1. survival
const stageCount = rows => [rows.length, rows.filter(r => r.merge).length, rows.filter(r => r.jury).length, rows.filter(r => r.final).length, rows.filter(r => r.win).length];
function thirds(gs, pctls) {
  const bins = [[], [], []];
  gs.forEach((g, gi) => g.rows.forEach((r, k) => bins[S.third(pctls[gi][k])].push(r)));
  return bins.map(stageCount);
}
const survival = each((i, k) => {
  const gs = groupsFor(i, r => r.fin);
  const l = link('finish:' + k, gs, { ci: true });
  // Thirds inside each cast, plain; and again after taking out what text volume explains of the trait percentile.
  l.thirds = { plain: thirds(gs, gs.map(g => g.x)), ctl: gs.length ? thirds(gs, S.partialWithin(gs).rx.map(S.pctlWithin)) : thirds([], []) };
  // Exploratory split. Before the merge: does the trait go with reaching it? After: among merge players, with getting further?
  const pre = link('pre:' + k, groupsFor(i, r => (r.merge ? 1 : 0)));
  const post = link('post:' + k, groupsFor(i, r => r.fin, r => r.merge));
  l.pre = pre; l.post = post;
  return l;
});
markFdr(survival);
survival.forEach((l, i) => { l.verdict = verdict(i, l); });

// ---------------------------------------------------------------- 2. winners
const winnerOf = vs => bySeason[vs].find(r => r.win) || null;
const castMean = (vs, i) => S.mean(bySeason[vs].filter(r => r.s[i] != null).map(r => r.s[i]));
const winnerRows = ratedSeasons.map(winnerOf).filter(Boolean);
const wAvg = each(i => S.mean(winnerRows.filter(w => w.s[i] != null).map(w => w.s[i])));
const wSd = each(i => S.sd(winnerRows.filter(w => w.s[i] != null).map(w => w.s[i])));
const winnersList = winnerRows.map(w => {
  // Distance from the average winner: root mean square of (score − winners' mean) / winners' spread, over scored traits.
  const zs = each(i => (w.s[i] != null && wSd[i] ? (w.s[i] - wAvg[i]) / wSd[i] : null));
  const have = zs.filter(z => z != null);
  const dist = winnerRows.length >= MIN_COUNT && have.length >= NT / 2 ? Math.sqrt(S.mean(have.map(z => z * z))) : null;
  const far = zs.map((z, i) => [i, z]).filter(e => e[1] != null).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 2).map(([i, z]) => [i, round(z, 1)]);
  return { id: w.id, vs: w.vs, s: w.s, d: each(i => (w.s[i] == null ? null : round(w.s[i] - castMean(w.vs, i), 2))), dist: round(dist, 2), far: dist == null ? [] : far };
});
const vsCast = each((i, k) => {
  // Only casts whose winner has a score on the trait: 1 = the winner, 0 = everyone else scored.
  const gs = groupsFor(i, r => (r.win ? 1 : 0)).filter(g => g.rows.some(r => r.win));
  const l = link('winner:' + k, gs);
  const ws = gs.map(g => g.rows.findIndex(r => r.win));
  l.winners = gs.length;
  l.diff = round(S.mean(gs.map((g, j) => g.rows[ws[j]].s[i] - S.mean(g.rows.map(r => r.s[i])))), 2);
  l.pctl = round(S.mean(gs.map((g, j) => g.x[ws[j]])), 3);
  return l;
});
markFdr(vsCast);
vsCast.forEach((l, i) => { l.verdict = l.winners < MIN_COUNT ? 'few' : verdict(i, l); });
const vsFinal = each((i, k) => {
  const finals = ratedSeasons.map(vs => {
    const f = bySeason[vs].filter(r => r.final && r.s[i] != null), w = f.find(r => r.win);
    return w ? { w: w.s[i], others: f.filter(r => !r.win).map(r => r.s[i]) } : null;
  }).filter(Boolean);
  const t = S.withinFinal('final:' + k, finals);
  return { ...t, stat: round(t.stat, 3), p: round(t.p, 4) };
});
{ const { pass } = S.bh(vsFinal.map(t => (t.finals >= MIN_COUNT ? t.p : null))); vsFinal.forEach((t, i) => { t.sig = pass[i] && !grey(i); }); }

// ---------------------------------------------------------------- 3. over time
const timeSeasons = ratedSeasons.map(vs => {
  const rows = bySeason[vs], w = winnerOf(vs);
  const col = i => rows.filter(r => r.s[i] != null).map(r => r.s[i]);
  return { vs, n: rows[0].n, m: each(i => round(S.mean(col(i)), 2)), sd: each(i => round(S.sd(col(i)), 2)), k: each(i => col(i).length), w: each(i => (w ? w.s[i] : null)) };
});
const avg = (a, d = 2) => round(S.mean(a.filter(v => v != null)), d);
const timeEras = ERAS.map(e => {
  const ss = timeSeasons.filter(s => s.n >= e.from && s.n <= e.to);
  return { key: e.key, seasons: ss.length,
    m: each(i => avg(ss.filter(s => s.k[i] >= 3).map(s => s.m[i]))), sd: each(i => avg(ss.map(s => s.sd[i]))),
    w: each(i => avg(ss.map(s => s.w[i]))), wn: each(i => ss.filter(s => s.w[i] != null).length) };
});
// Returning players: first season against the average of their later seasons, one pair per player.
const firstSeason = id => core.players[id].seasons[0].vs;
const byPlayer = Object.values(groupBy(R, r => r.id)).map(rs => rs.sort((a, b) => a.n - b.n)).filter(rs => rs.length > 1 && rs[0].vs === firstSeason(rs[0].id));
const returnees = each((i, k) => {
  const d = byPlayer.map(rs => { const later = rs.slice(1).filter(r => r.s[i] != null).map(r => r.s[i]); return rs[0].s[i] != null && later.length ? S.mean(later) - rs[0].s[i] : null; }).filter(v => v != null);
  const t = S.signFlip('return:' + k, d);
  return { n: d.length, diff: round(t.mean, 2), up: d.filter(v => v > 1e-9).length, down: d.filter(v => v < -1e-9).length, p: round(t.p, 4) };
});
{ const { pass } = S.bh(returnees.map(t => (t.n >= MIN_COUNT ? t.p : null))); returnees.forEach((t, i) => { t.sig = pass[i] && !grey(i); }); }
// Shifts: traits both readers said clearly rose (1) or fell (−1) after the merge.
const mergeRows = R.filter(r => r.merge);
const shift = each((i, k) => ({ up: R.filter(r => r.shift?.[k] === 1).length, down: R.filter(r => r.shift?.[k] === -1).length }));

// ---------------------------------------------------------------- 4. how it was rated
const hindFlag = (early, full) => {
  if (early == null || full == null) return null;
  const d = Math.abs(full) - Math.abs(early);
  return d >= HIND_GAP - 1e-9 ? 'drop' : d <= -HIND_GAP + 1e-9 ? 'rise' : 'same';
};
const traits =T.traits.map((t, i) => {
  const rel = REL.traits[t.key] || {}, h = REL.hindsight?.[t.key];
  return { key: t.key, label: t.label, def: t.def, rated: R.filter(r => r.s[i] != null).length,
    rho: rel.rho ?? null, gap: rel.gap ?? null, grey: grey(i),
    // Hindsight test: a third reader saw only the first third of each account. If those early scores track the
    // finish less than the full-account scores do ("drop"), knowing the ending is feeding the link.
    hind: h && h.n >= HIND_MIN ? { n: h.n, r: h.r, shift: h.shift, early: h.earlyWithFinish, full: h.fullWithFinish, flag: hindFlag(h.earlyWithFinish, h.fullWithFinish) } : null };
});

write('traits-analysis.json', {
  rubric: T.rubric, scale: T.scale, iters: S.ITERS, fdr: S.FDR_Q, minGroup: S.MIN_GROUP, minCount: MIN_COUNT, agreeMin: AGREE_MIN, shrink: SHRINK, hindGap: HIND_GAP,
  seasonsTotal: core.seasons.length, seasonsRated: ratedSeasons.length, rows: R.length, rowsTotal: castaways.length,
  traits, eras: ERAS,
  // How far whole casts got, for every season (rated or not): what the tests check against outside sources.
  stages: core.seasons.map(({ vs }) => { const all = [...P.values()].filter(p => p.vs === vs); return { vs, rated: bySeason[vs]?.length ?? 0, c: stageCount(all) }; }),
  base: stageCount(R),
  survival,
  winners: { list: winnersList, avg: wAvg.map(v => round(v, 2)), vsCast, vsFinal },
  time: { seasons: timeSeasons, eras: timeEras, returnees, players: byPlayer.length, shift, shiftOf: mergeRows.length, shiftRows: R.filter(r => r.shift).length },
  method: { thirdReads: REL.thirdReads ?? 0, maxReaderOffset: REL.maxReaderOffset ?? null, overlap: (REL.overlap || []).slice(0, 4),
    hindsightN: Math.max(0, ...Object.values(REL.hindsight || {}).map(h => h.n || 0)) },
});
