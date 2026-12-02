// data/cast.json: who gets cast and how each kind of person does (page: js/pages/cast.js).
// Inputs: castaways (age, city, state, place, jury, finalist, winner), castaway_details (gender, the
// african/asian/latin_american/native_american/bipoc/lgbt flags, occupation, collar), tribe_mapping (merge),
// boot_order (first out), season_summary (cast size, premiere date). Definitions: docs/cast-notes.md.
import { pathToFileURL } from 'node:url';
import { raw, write, round } from './lib.mjs';

// ---------------------------------------------------------------- fixed inputs
export const ERAS = [[1, 10], [11, 20], [21, 30], [31, 40], [41, 50]].map(([lo, hi]) => ({ k: `${lo}–${hi}`, lo, hi }));
export const AGE_BANDS = [['18–24', 18, 24], ['25–29', 25, 29], ['30–39', 30, 39], ['40–49', 40, 49], ['50+', 50, 200]];
export const ageBand = a => AGE_BANDS.find(([, lo, hi]) => a >= lo && a <= hi)[0];

// CBS announced on 2020-11-09 that its reality casts would be at least 50% BIPOC "beginning with the
// 2021-22 broadcast TV season" (https://tvline.com/2020/11/09/cbs-reality-shows-diversity-2021-22-tv-season/,
// https://www.cnbc.com/2020/11/09/cbs-reality-shows-must-now-have-50percent-non-white-casts-network-says.html).
// Survivor 41 (premiered 2021-09-22) was the first season under it
// (https://en.wikipedia.org/wiki/Survivor_(American_TV_series): "Survivor 41 was the first season to implement this rule").
export const TARGET_FIRST_SEASON = 41;

// Resident population, April 1 2020 estimates base, and Census region. Source: U.S. Census Bureau,
// NST-EST2024-ALLDATA.csv (https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/state/totals/), opened 2026-12-01.
const STATES = [
  ['Alabama', 'AL', 5025369, 'South'], ['Alaska', 'AK', 733395, 'West'], ['Arizona', 'AZ', 7158110, 'West'],
  ['Arkansas', 'AR', 3011553, 'South'], ['California', 'CA', 39555674, 'West'], ['Colorado', 'CO', 5775324, 'West'],
  ['Connecticut', 'CT', 3607701, 'Northeast'], ['Delaware', 'DE', 989955, 'South'], ['District of Columbia', 'DC', 689545, 'South'],
  ['Florida', 'FL', 21538192, 'South'], ['Georgia', 'GA', 10713755, 'South'], ['Hawaii', 'HI', 1455252, 'West'],
  ['Idaho', 'ID', 1839140, 'West'], ['Illinois', 'IL', 12821814, 'Midwest'], ['Indiana', 'IN', 6786587, 'Midwest'],
  ['Iowa', 'IA', 3190546, 'Midwest'], ['Kansas', 'KS', 2937745, 'Midwest'], ['Kentucky', 'KY', 4506302, 'South'],
  ['Louisiana', 'LA', 4657874, 'South'], ['Maine', 'ME', 1363196, 'Northeast'], ['Maryland', 'MD', 6181629, 'South'],
  ['Massachusetts', 'MA', 7033132, 'Northeast'], ['Michigan', 'MI', 10079338, 'Midwest'], ['Minnesota', 'MN', 5706692, 'Midwest'],
  ['Mississippi', 'MS', 2961278, 'South'], ['Missouri', 'MO', 6154854, 'Midwest'], ['Montana', 'MT', 1084216, 'West'],
  ['Nebraska', 'NE', 1961996, 'Midwest'], ['Nevada', 'NV', 3105595, 'West'], ['New Hampshire', 'NH', 1377546, 'Northeast'],
  ['New Jersey', 'NJ', 9289014, 'Northeast'], ['New Mexico', 'NM', 2117555, 'West'], ['New York', 'NY', 20203772, 'Northeast'],
  ['North Carolina', 'NC', 10441499, 'South'], ['North Dakota', 'ND', 779046, 'Midwest'], ['Ohio', 'OH', 11799453, 'Midwest'],
  ['Oklahoma', 'OK', 3959405, 'South'], ['Oregon', 'OR', 4237224, 'West'], ['Pennsylvania', 'PA', 13002909, 'Northeast'],
  ['Rhode Island', 'RI', 1097354, 'Northeast'], ['South Carolina', 'SC', 5118252, 'South'], ['South Dakota', 'SD', 886729, 'Midwest'],
  ['Tennessee', 'TN', 6912347, 'South'], ['Texas', 'TX', 29149458, 'South'], ['Utah', 'UT', 3271608, 'West'],
  ['Vermont', 'VT', 643082, 'Northeast'], ['Virginia', 'VA', 8631388, 'South'], ['Washington', 'WA', 7707586, 'West'],
  ['West Virginia', 'WV', 1793736, 'South'], ['Wisconsin', 'WI', 5894170, 'Midwest'], ['Wyoming', 'WY', 576844, 'West'],
  ['Puerto Rico', 'PR', 3285874, null],
];
const STATE = new Map(STATES.map(([name, abbr, pop, region]) => [name, { name, abbr, pop, region }]));
// The dataset's spellings that differ from the Census names.
const STATE_FIX = { 'D.C.': 'District of Columbia', Pensylvania: 'Pennsylvania', Tennasse: 'Tennessee' };
export const fixState = s => STATE_FIX[s] || s;
export const REGION_OTHER = 'Outside the states';
export const regionOf = s => STATE.get(fixState(s))?.region || REGION_OTHER; // Canada, Mexico, Puerto Rico

// ---------------------------------------------------------------- occupation groups
// Keyword rule: take the job title (the first one when the dataset lists several, split on ";"), lower-case it,
// and walk this list top to bottom. The first pattern that matches gives the group. Nothing matches -> "Other".
export const OCC_RULES = [
  ['Home & family', /homemaker|stay-at-home|wife|single mom/],
  ['Student', /student|ph\.?d|graduate/],
  ['Sales & marketing', /sales|marketing|marketer|advertising|\bad executive|real estate|realtor|\bpr\b|brand|merchandiser|retail|media buyer|land broker|timeshare|pharmaceutical|social media|account (manager|executive)/],
  ['Health', /doctor|physician|surgeon|surgical|nurse|dentist|pharmacist|therapist|psychologist|veterinarian|dietitian|dietician|urologist|anesthesiologist|podiatrist|phlebotomist|healthcare|heart valve|medical assistant/],
  ['Police, fire & military', /police|firefighter|fireman|fire (captain|lieutenant)|sheriff|trooper|s\.w\.a\.t|detective|lapd|nypd|fbi|federal agent|correction|probation|army|navy|^marine$|air force|military|veteran|drill sergeant|\bsgt\b|security (officer|specialist)|\bemt\b/],
  ['Law', /attorney|lawyer|law clerk|judge|public defender|legal/],
  ['Business & finance', /financ|bank|accountant|bookkeeper|insurance|loan|equity|investment|hedge fund|asset|corporate|career|\bmba\b/],
  ['Tech & science', /engineer|software|scientist|developer|programmer|\bit\b|\bdata\b|computer|cyber|chemist|astronaut|\bux\b|web producer|\bai\b|tech (product|investor)|technology|aerospace|robotics|actuary|research|internet|quantitative|architect/],
  ['Education', /teacher|professor|principal|admissions|college administrator|guidance counselor|educational/],
  ['Service & hospitality', /bartender|waitress|waiter|barista|flight attendant|hair|salon|cosmetolog|barber|make-?up|chef|nanny|bellhop|doorman|lunch lady|kitchen|restaurant owner|pizzeria|bar manager|scooper|fast food|airline|airport|customer service|clerk|caretaker|vendor/],
  ['Arts & media', /model|musician|singer|\bactor\b|actress|writer|artist|producer|\bhost\b|reporter|anchor|designer|photograph|film|comedian|dancer|performer|pageant|\bmiss\b|music|video|editor|creative|content|youtube|pop star|\btv\b|television|radio|podcast|entertain|showgirl|magician|commentator|stylist|fashion|talent|celebrity|\bart\b/],
  ['Sports & fitness', /personal trainer|fitness|crossfit|yoga|yogi|pilates|(?<!parent )coach|nfl|nba|mlb|nhl|olympi|paralympi|athlete|(?<!poker )player|wrestler|boxer|mma|bodybuilder|cyclist|racecar|barrel racer|roller girl|volleyball|cheerlead|instructor|gym/],
  ['Community & faith', /social worker|pastor|missionary|counselor|mentor|non-?profit|charity|advocate|scout|ymca|youth|case manager|homeless|parent coach/],
  ['Trades & outdoors', /construction|contractor|builder|farmer|rancher|truck|driver|mechanic|fisherman|fishing|fishmonger|electrician|worker|repair|postal|mail carrier|post office|steel|oil|lumberjill|gravedigger|gardener|maintenance|warehouse|factory|assembler|technician|treatment|guide|animal|dog trainer|horse|dolphin|zookeeper|toymaker|jeweler|auto|pest control|highway|cremator|lifeguard|crewman|pilot|captain/],
  ['Business & finance', /consultant|manager|executive|entrepreneur|owner|director|analyst|ceo|president|coordinator|administrat|assistant|associate|business|recruit|strateg|v\.p\.|planner|officer|secretary|buyer|lead\b|support/],
];
export const OCC_OTHER = 'Other';
export const occGroup = occupation => {
  const t = String(occupation || '').split(';')[0].toLowerCase();
  for (const [group, re] of OCC_RULES) if (re.test(t)) return group;
  return OCC_OTHER;
};

// ---------------------------------------------------------------- small statistics helpers
/** Deterministic random numbers, so the file is the same on every run. */
function mulberry32(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const quantile = (sorted, q) => { const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo); };
const median = xs => quantile([...xs].sort((a, b) => a - b), 0.5);
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
/** Wilson 95% interval for x of n. */
export function wilson(x, n, z = 1.96) {
  if (!n) return [null, null];
  const p = x / n, d = 1 + z * z / n, c = p + z * z / (2 * n), w = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [Math.max(0, (c - w) / d), Math.min(1, (c + w) / d)];
}
const LF = [0]; const lfact = n => { for (let i = LF.length; i <= n; i++) LF[i] = LF[i - 1] + Math.log(i); return LF[n]; };
/** Fisher exact test, two-sided: group a of n1 vs rest b of n2. */
export function fisher(a, n1, b, n2) {
  const K = a + b, N = n1 + n2;
  const lp = x => lfact(n1) - lfact(x) - lfact(n1 - x) + lfact(n2) - lfact(K - x) - lfact(n2 - K + x) - (lfact(N) - lfact(K) - lfact(N - K));
  const obs = lp(a); let p = 0;
  for (let x = Math.max(0, K - n2); x <= Math.min(n1, K); x++) { const l = lp(x); if (l <= obs + 1e-9) p += Math.exp(l); }
  return Math.min(1, p);
}

const B = 4000; // season resamples

/**
 * Season-resampled statistics for one group against everyone else.
 * per[s] = {gx, gn, tx, tn}: the group's sum and count and the whole cast's sum and count in season s.
 * Returns the group's ratio (sum/count), its 95% interval, and whether the gap to everyone else keeps one sign
 * in 99% of resamples.
 */
function resample(per, draws) {
  const S = per.length, vals = [], gaps = [];
  for (const d of draws) {
    let gx = 0, gn = 0, tx = 0, tn = 0;
    for (let i = 0; i < S; i++) { const p = per[d[i] % S]; gx += p.gx; gn += p.gn; tx += p.tx; tn += p.tn; }
    if (gn > 0) { vals.push(gx / gn); if (tn > gn) gaps.push(gx / gn - (tx - gx) / (tn - gn)); }
  }
  vals.sort((a, b) => a - b); gaps.sort((a, b) => a - b);
  return {
    lo: vals.length ? quantile(vals, 0.025) : null, hi: vals.length ? quantile(vals, 0.975) : null,
    gapLo: gaps.length ? quantile(gaps, 0.005) : null, gapHi: gaps.length ? quantile(gaps, 0.995) : null,
  };
}

export function build() {
  // ---------------------------------------------------------------- rows
  const summary = new Map(raw('season_summary').map(s => [s.version_season, s]));
  const details = new Map(raw('castaway_details', { allVersions: true }).map(d => [d.castaway_id, d]));
  const cast = raw('castaways').filter(c => summary.has(c.version_season));
  const merged = new Set(raw('tribe_mapping').filter(r => r.tribe_status === 'Merged').map(r => r.version_season + r.castaway_id));
  const bootOrder = raw('boot_order');
  const firstOut = new Set(bootOrder.filter(b => b.order === 1).map(b => b.version_season + b.castaway_id));
  const first3 = new Set(bootOrder.filter(b => b.order <= 3).map(b => b.version_season + b.castaway_id));
  const firstOutHow = Object.fromEntries(bootOrder.filter(b => b.order === 1).map(b => [b.version_season, b.result]));

  const seasonNos = [...new Set(cast.map(c => c.season))].sort((a, b) => a - b);
  const castSize = {}; for (const c of cast) castSize[c.season] = (castSize[c.season] || 0) + 1;
  const firstSeason = {}; for (const c of [...cast].sort((a, b) => a.season - b.season)) firstSeason[c.castaway_id] ??= c.season;
  const mixed = new Set(seasonNos.filter(n => { const r = cast.filter(c => c.season === n); const k = r.filter(c => firstSeason[c.castaway_id] < n).length; return k > 0 && k < r.length; }));
  const eraOf = n => ERAS.find(e => n >= e.lo && n <= e.hi).k;
  const FLAGS = [['bipoc', 'BIPOC'], ['african', 'African'], ['asian', 'Asian'], ['latin_american', 'Latin American'], ['native_american', 'Native American'], ['lgbt', 'LGBT']];

  const rows = cast.map(c => {
    const d = details.get(c.castaway_id), key = c.version_season + c.castaway_id, n = castSize[c.season];
    const returning = firstSeason[c.castaway_id] < c.season;
    return {
      id: c.castaway_id, vs: c.version_season, s: c.season, era: eraOf(c.season), age: c.age, place: c.place, result: c.result,
      state: fixState(c.state), city: c.city, dob: d.date_of_birth,
      pctl: (n - c.place) / (n - 1) * 100,
      merge: merged.has(key) ? 1 : 0, jury: c.jury || c.finalist ? 1 : 0, ftc: c.finalist ? 1 : 0, win: c.winner ? 1 : 0,
      first: firstOut.has(key) ? 1 : 0, first3: first3.has(key) ? 1 : 0, returning,
      g: {
        gender: d.gender, age: ageBand(c.age), collar: d.collar, occ: occGroup(d.occupation), region: regionOf(c.state),
        exp: returning ? 'Returning' : 'First time',
        expMixed: mixed.has(c.season) ? (returning ? 'Returning' : 'First time') : null,
      },
      flags: Object.fromEntries(FLAGS.map(([f]) => [f, d[f] === true])),
    };
  });
  const N = rows.length;

  // ---------------------------------------------------------------- dimensions
  const occOrder = [...new Set(OCC_RULES.map(r => r[0])), OCC_OTHER];
  const DIMS = [
    { key: 'gender', label: 'Gender', order: ['Female', 'Male', 'Non-binary'] },
    { key: 'age', label: 'Age that season', order: AGE_BANDS.map(b => b[0]) },
    { key: 'flags', label: 'Dataset flags', overlap: true, order: FLAGS.map(f => f[1]) },
    { key: 'exp', label: 'First time or returning', order: ['First time', 'Returning'] },
    { key: 'expMixed', label: 'Mixed casts only', order: ['First time', 'Returning'] },
    { key: 'collar', label: 'Collar', order: ['White collar', 'Blue collar', 'No collar', 'Unknown'] },
    { key: 'region', label: 'Home region', order: ['Northeast', 'Midwest', 'South', 'West', REGION_OTHER] },
    { key: 'occ', label: 'Job group', order: occOrder },
  ];
  const inGroup = (dim, k) => dim.key === 'flags'
    ? (r => r.flags[FLAGS.find(f => f[1] === k)[0]])
    : (r => r.g[dim.key] === k);
  const inDim = dim => dim.key === 'expMixed' ? (r => r.g.expMixed != null) : (() => true);

  // ---------------------------------------------------------------- resampling
  const rng = mulberry32(20261201);
  const S = seasonNos.length;
  const draws = Array.from({ length: B }, () => Array.from({ length: S }, () => Math.floor(rng() * S)));
  const METRICS = ['pctl', 'merge', 'jury', 'ftc', 'win', 'first', 'first3'];
  const MIN_N = 10;
  const ERA_MIN_N = 20; // an era is only 10 seasons, so resampling is shakier: ask for more cast spots before a verdict

  /** One group's numbers for one metric, against the rest of `pool` (rows), resampling `seasons`. */
  function stat(pool, test, metric, seasons, drawSet, minN = MIN_N) {
    const per = seasons.map(n => {
      const rs = pool.filter(r => r.s === n), g = rs.filter(test);
      return { gx: g.reduce((a, r) => a + r[metric], 0), gn: g.length, tx: rs.reduce((a, r) => a + r[metric], 0), tn: rs.length };
    });
    const gx = per.reduce((a, p) => a + p.gx, 0), gn = per.reduce((a, p) => a + p.gn, 0);
    const tx = per.reduce((a, p) => a + p.tx, 0), tn = per.reduce((a, p) => a + p.tn, 0);
    if (!gn) return { x: 0, n: 0, v: null, lo: null, hi: null, verdict: 'few' };
    const bs = resample(per, drawSet);
    const v = gx / gn; let { lo, hi } = bs;
    const binary = metric !== 'pctl';
    let holds = bs.gapLo != null && (bs.gapLo > 0 || bs.gapHi < 0);
    if (binary) {
      const [wl, wh] = wilson(gx, gn); lo = Math.min(lo, wl); hi = Math.max(hi, wh);
      holds = holds && fisher(gx, gn, tx - gx, tn - gn) < 0.01;
    }
    const rest = tn > gn ? (tx - gx) / (tn - gn) : null;
    const verdict = gn < minN || tn - gn < minN ? 'few' : !holds ? 'same' : v > rest ? 'higher' : 'lower';
    const d = binary ? 4 : 1;
    const out = { x: binary ? gx : undefined, n: gn, v: round(v, d), lo: round(lo, d), hi: round(hi, d), rest: round(rest, d), verdict };
    if (['win', 'first', 'first3'].includes(metric)) {
      // The group's share of all winners / first boots (to set beside its share of the cast).
      const sb = resample(per.map(p => ({ gx: p.gx, gn: p.tx, tx: 0, tn: 0 })), drawSet), [wl, wh] = wilson(gx, tx);
      out.share = { v: round(gx / tx, 4), of: tx, lo: round(Math.min(sb.lo, wl), 4), hi: round(Math.max(sb.hi, wh), 4) };
    }
    return out;
  }

  const overall = Object.fromEntries(METRICS.map(m => [m, { x: rows.reduce((a, r) => a + r[m], 0), n: N, v: round(mean(rows.map(r => r[m])), m === 'pctl' ? 1 : 4) }]));
  const groups = DIMS.map(dim => {
    const pool = rows.filter(inDim(dim));
    const base = dim.key === 'expMixed' ? Object.fromEntries(METRICS.map(m => [m, { x: pool.reduce((a, r) => a + r[m], 0), n: pool.length, v: round(mean(pool.map(r => r[m])), m === 'pctl' ? 1 : 4) }])) : undefined;
    return {
      key: dim.key, label: dim.label, overlap: dim.overlap || undefined, base,
      groups: dim.order.map(k => {
        const test = inGroup(dim, k), g = pool.filter(test);
        const out = { k, n: g.length, people: new Set(g.map(r => r.id)).size, share: round(g.length / pool.length, 4) };
        for (const m of METRICS) out[m] = stat(pool, test, m, seasonNos, draws);
        return out;
      }).filter(g => g.n > 0),
    };
  });

  // Finish percentile by group, era by era (seasons resampled inside the era).
  const eraDraws = Array.from({ length: 2000 }, () => Array.from({ length: 10 }, () => Math.floor(rng() * 10)));
  const eraDims = ['gender', 'age', 'flags', 'collar'];
  const pctlByEra = DIMS.filter(d => eraDims.includes(d.key)).map(dim => ({
    key: dim.key, label: dim.label,
    groups: dim.order.map(k => ({
      k, eras: ERAS.map(e => {
        const seasons = seasonNos.filter(n => n >= e.lo && n <= e.hi);
        const st = stat(rows.filter(r => r.era === e.k), inGroup(dim, k), 'pctl', seasons, eraDraws, ERA_MIN_N);
        return { era: e.k, n: st.n, v: st.v, lo: st.lo, hi: st.hi, verdict: st.verdict };
      }),
    })).filter(g => g.eras.some(e => e.n > 0)),
  }));

  // ---------------------------------------------------------------- who plays (each person once, at their first season)
  const people = []; const seen = new Set();
  for (const r of [...rows].sort((a, b) => a.s - b.s)) if (!seen.has(r.id)) { seen.add(r.id); people.push(r); }
  const P = people.length;
  const count = (list, f, order) => {
    const m = new Map(); for (const r of list) { const k = f(r); m.set(k, (m.get(k) || 0) + 1); }
    const out = [...m.entries()].map(([k, n]) => ({ k, n }));
    return order ? out.sort((a, b) => order.indexOf(a.k) - order.indexOf(b.k)) : out.sort((a, b) => b.n - a.n || String(a.k).localeCompare(String(b.k)));
  };
  const bandShares = list => AGE_BANDS.map(([k]) => ({ k, n: list.filter(r => r.g.age === k).length }));
  const ageHist = count(people, r => r.age).map(({ k, n }) => [Number(k), n]).sort((a, b) => a[0] - b[0]);
  const stateCounts = count(people, r => r.state);
  const states = STATES.map(([name, abbr, pop, region]) => {
    const n = stateCounts.find(s => s.k === name)?.n || 0;
    return { name, abbr, n, region, per10m: round(n / pop * 1e7, 1) };
  });
  const outside = stateCounts.filter(s => !STATE.has(s.k));
  const occExamples = {};
  for (const r of people) {
    const title = String(details.get(r.id).occupation || '').split(';')[0];
    const m = (occExamples[r.g.occ] ||= new Map()); m.set(title, (m.get(title) || 0) + 1);
  }
  const who = {
    people: P, spots: N, seasons: S,
    age: {
      median: median(people.map(r => r.age)), mean: round(mean(people.map(r => r.age)), 1), hist: ageHist, bands: bandShares(people),
      byEra: ERAS.map(e => { const l = people.filter(r => r.era === e.k); return { era: e.k, n: l.length, median: median(l.map(r => r.age)), mean: round(mean(l.map(r => r.age)), 1), bands: bandShares(l) }; }),
    },
    gender: count(people, r => r.g.gender),
    states, outside,
    regions: count(people, r => r.g.region, ['Northeast', 'Midwest', 'South', 'West', REGION_OTHER]),
    cities: count(people, r => `${r.city}, ${STATE.get(r.state)?.abbr || r.state}`).slice(0, 10),
    occ: count(people, r => r.g.occ).map(o => ({ ...o, eg: [...occExamples[o.k].entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 4).map(e => e[0]) })),
    collar: count(people, r => r.g.collar, ['White collar', 'Blue collar', 'No collar', 'Unknown']),
    flags: FLAGS.map(([f, label]) => ({ k: label, n: people.filter(r => r.flags[f]).length })),
    returning: seasonNos.map(n => { const l = rows.filter(r => r.s === n); return { vs: l[0].vs, s: n, cast: l.length, ret: l.filter(r => r.returning).length }; }),
  };

  // ---------------------------------------------------------------- representation over time (cast spots)
  const shareRow = l => ({
    cast: l.length, female: l.filter(r => r.g.gender === 'Female').length, male: l.filter(r => r.g.gender === 'Male').length,
    nonbinary: l.filter(r => r.g.gender === 'Non-binary').length,
    ...Object.fromEntries(FLAGS.map(([f]) => [f, l.filter(r => r.flags[f]).length])),
    medAge: median(l.map(r => r.age)), age40: l.filter(r => r.age >= 40).length, under25: l.filter(r => r.age < 25).length,
    returning: l.filter(r => r.returning).length,
  });
  const time = {
    targetFirstSeason: TARGET_FIRST_SEASON, targetAnnounced: '2020-11-09',
    seasons: seasonNos.map(n => { const l = rows.filter(r => r.s === n); return { vs: l[0].vs, s: n, ...shareRow(l) }; }),
    eras: ERAS.map(e => ({ era: e.k, ...shareRow(rows.filter(r => r.era === e.k)) })),
    before: shareRow(rows.filter(r => r.s < TARGET_FIRST_SEASON)), after: shareRow(rows.filter(r => r.s >= TARGET_FIRST_SEASON)),
    // New players only: returnee seasons re-use people cast years earlier.
    beforeNew: shareRow(rows.filter(r => r.s < TARGET_FIRST_SEASON && !r.returning)), afterNew: shareRow(rows.filter(r => r.s >= TARGET_FIRST_SEASON && !r.returning)),
    pctlByEra,
  };

  // ---------------------------------------------------------------- first out
  const first = {
    how: count(rows.filter(r => r.first), r => firstOutHow[r.vs]),
    list: rows.filter(r => r.first).sort((a, b) => a.s - b.s).map(r => ({ vs: r.vs, id: r.id, age: r.age, gender: r.g.gender, how: firstOutHow[r.vs], place: r.place })),
  };

  // ---------------------------------------------------------------- extremes
  // Ties on age (whole years) are ordered by exact age on the season's premiere date.
  const exact = r => (new Date(summary.get(r.vs).premiered) - new Date(r.dob)) / 864e5;
  const slim = r => ({ id: r.id, vs: r.vs, age: r.age, place: r.place, result: r.result });
  const youngestFirst = (a, b) => a.age - b.age || exact(a) - exact(b);
  const oldestFirst = (a, b) => b.age - a.age || exact(b) - exact(a);
  const winners = rows.filter(r => r.win), finalists = rows.filter(r => r.ftc);
  const tally = (list, f) => {
    const m = new Map(); for (const r of list) { const k = f(r); (m.get(k) || m.set(k, []).get(k)).push({ id: r.id, vs: r.vs }); }
    return [...m.entries()].map(([k, w]) => ({ k, n: w.length, winners: w.sort((a, b) => a.vs.localeCompare(b.vs)) })).sort((a, b) => b.n - a.n || a.k.localeCompare(b.k));
  };
  const extremes = {
    youngest: [...rows].sort(youngestFirst).slice(0, 10).map(slim), oldest: [...rows].sort(oldestFirst).slice(0, 10).map(slim),
    youngestWinners: [...winners].sort(youngestFirst).slice(0, 6).map(slim), oldestWinners: [...winners].sort(oldestFirst).slice(0, 6).map(slim),
    oldestFinalists: [...finalists].sort(oldestFirst).slice(0, 6).map(slim), youngestFinalists: [...finalists].sort(youngestFirst).slice(0, 6).map(slim),
    winnerStates: tally(winners, r => r.state), winnerOcc: tally(winners, r => r.g.occ),
    womenWins: winners.filter(r => r.g.gender === 'Female').length, womenWinners: new Set(winners.filter(r => r.g.gender === 'Female').map(r => r.id)).size,
  };

  const meta = {
    eras: ERAS, ageBands: AGE_BANDS.map(b => b[0]), resamples: B, minN: MIN_N, eraMinN: ERA_MIN_N,
    mixedSeasons: [...mixed].sort((a, b) => a - b),
    occRules: OCC_RULES.map(([g, re]) => [g, re.source]),
    coverage: {
      people: P,
      ...Object.fromEntries(['gender', 'occupation', 'collar', 'bipoc', 'lgbt', 'date_of_birth', 'personality_type', 'race', 'ethnicity']
        .map(c => [c, [...new Set(rows.map(r => r.id))].filter(id => { const v = details.get(id)[c]; return v !== undefined && v !== null && v !== ''; }).length])),
      collarKnown: [...new Set(rows.map(r => r.id))].filter(id => details.get(id).collar !== 'Unknown').length,
    },
  };
  return { meta, overall, who, groups, first, time, extremes, _rows: rows };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { _rows, ...out } = build();
  write('cast.json', out);
}
