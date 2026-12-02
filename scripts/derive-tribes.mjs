// data/tribes.json: tribe dynamics (starting tribes, swaps, the merge numbers game, vote loyalty, formats).
// Definitions and every dataset correction are written up in docs/tribes-notes.md.
import { raw, write, round, groupBy } from './lib.mjs';

const PRE = ['Original', 'Swapped', 'Swapped_2'];           // tribe phases before the tribes come together
const inGame = r => r.game_status === 'In the game' || r.game_status === 'Returned';
const BOOT_N = 2000;                                        // bootstrap resamples (seasons drawn with replacement)

const castaways = raw('castaways');
const summary = raw('season_summary');
const colours = raw('tribe_colours');
const boot = raw('boot_mapping').map(r => ({ ...r }));
const votes = raw('vote_history').map(r => ({ ...r }));
const chall = raw('challenge_results');

// ---------- dataset fix: Game Changers second swap ----------
// boot_mapping / vote_history keep the three first-swap tribe names after the second swap (15 left), where
// Wikipedia has two tribes: Nuku (8) and Mana (7). The eight people at the next tribal council are the real Nuku.
{
  const nuku = new Set(votes.filter(v => v.version_season === 'US34' && v.sog_id === 6).flatMap(v => [v.castaway_id, v.voted_out_id]).filter(Boolean));
  if (nuku.size !== 8) throw new Error('US34 second-swap fix: expected 8 Nuku members, got ' + nuku.size);
  for (const r of boot) if (r.version_season === 'US34' && r.tribe_status === 'Swapped_2') r.tribe = nuku.has(r.castaway_id) ? 'Nuku' : 'Mana';
  for (const r of votes) if (r.version_season === 'US34' && r.tribe_status === 'Swapped_2') r.tribe = nuku.has(r.castaway_id) ? 'Nuku' : 'Mana';
}

// ---------- small helpers ----------
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** 95% interval for stat(rows) when whole seasons are resampled. rows: one object per season. */
function bootCI(rows, stat, seed = 7) {
  const rnd = mulberry32(seed), out = [];
  for (let i = 0; i < BOOT_N; i++) {
    const s = stat(rows.map(() => rows[Math.floor(rnd() * rows.length)]));
    if (s != null && !Number.isNaN(s)) out.push(s);
  }
  out.sort((a, b) => a - b);
  return [round(out[Math.floor(out.length * 0.025)], 4), round(out[Math.floor(out.length * 0.975)], 4)];
}
const sum = (rows, f) => rows.reduce((a, r) => a + (f(r) || 0), 0);
const uniqueMax = groups => { // groups: [{t,n}] sorted desc -> the single biggest, or null on a tie
  if (!groups.length) return null;
  return groups.length === 1 || groups[0].n > groups[1].n ? groups[0].t : null;
};
const countBy = (ids, keyOf) => {
  const m = {};
  for (const id of ids) { const k = keyOf(id); if (k != null) m[k] = (m[k] || 0) + 1; }
  return Object.entries(m).map(([t, n]) => ({ t, n })).sort((a, b) => b.n - a.n || a.t.localeCompare(b.t));
};
const eraOf = n => Math.min(4, Math.floor((n - 1) / 10));
const ERAS = ['1–10', '11–20', '21–30', '31–40', '41–50'];

// ---------- themes: only what the dataset's own tribe_setup sentence states ----------
const THEMES = [
  [/age and gender/i, 'Age + gender'], [/divided by gender/i, 'Gender'], [/ethnicity/i, 'Ethnicity'], [/divided by age/i, 'Age'],
  [/generation/i, 'Generation'], [/reputation/i, 'Reputation'], [/primary attribute/i, 'Attribute'], [/social class/i, 'Social class'],
  [/perceived trait/i, 'Trait'], [/adversity/i, 'Adversity'], [/new players against past contestants/i, 'New vs returning'],
  [/against their loved ones/i, 'Returnees vs loved ones'], [/schoolyard pick|picked by/i, 'Schoolyard pick'],
  [/divided by one selected castaway/i, 'Picked by a castaway'],
];
const themeOf = text => (THEMES.find(([re]) => re.test(text || '')) || [])[1] || null;

// ---------- per season ----------
const castBy = groupBy(castaways, c => c.version_season);
const bootBy = groupBy(boot, r => r.version_season);
const votesBy = groupBy(votes, r => r.version_season);
const challBy = groupBy(chall, r => r.version_season);

const seasonsOut = [], tribesOut = [], corrections = [];
const swapRows = [], loyaltyRows = [], firstLoserRows = [];

for (const s of [...summary].sort((a, b) => a.season - b.season)) {
  const vs = s.version_season, n = s.season;
  const cast = castBy[vs];
  const C = new Map(cast.map(c => [c.castaway_id, c]));
  const orig = id => { const t = C.get(id)?.original_tribe; return t && t !== 'None' ? t : null; };
  const startTribes = [...new Set(cast.map(c => orig(c.castaway_id)).filter(Boolean))];

  // stage of game -> rows (everyone still around at that stage)
  const stages = groupBy(bootBy[vs], r => r.sog_id);
  const sogs = Object.keys(stages).map(Number).sort((a, b) => a - b);
  const lastSog = sogs[sogs.length - 1];
  const at = sog => (stages[sog] || []).filter(inGame);
  const mergeSog = sogs.find(g => stages[g].some(r => r.tribe_status === 'Merged'));
  const joinSog = sogs.find(g => stages[g].some(r => r.tribe_status === 'Merged' || r.tribe_status === 'Mergatory'));
  const preAt = sog => at(sog).filter(r => PRE.includes(r.tribe_status) && r.tribe !== 'None');

  // --- tribe changes before the merge ---
  const changes = [];
  let prev = null;
  for (const g of sogs) {
    if (g >= joinSog) break;
    const cur = new Map(preAt(g).map(r => [r.castaway_id, r]));
    if (!cur.size) continue;
    if (prev) {
      const stA = [...new Set([...prev.values()].map(r => r.tribe_status))].sort().join(), stB = [...new Set([...cur.values()].map(r => r.tribe_status))].sort().join();
      if (stA !== stB) {
        const moved = [...cur.values()].filter(r => prev.has(r.castaway_id) && prev.get(r.castaway_id).tribe !== r.tribe).length;
        const from = new Set([...prev.values()].map(r => r.tribe)).size, to = new Set([...cur.values()].map(r => r.tribe)).size;
        // A real swap moves 3+ players, or changes the number of tribes while moving 2+ (a dissolved tribe).
        const real = moved >= 3 || (from !== to && moved >= 2);
        changes.push({ sog: g, ep: stages[g][0].episode, left: cur.size, from, to, moved, real });
      }
    }
    prev = cur;
  }
  const swaps = changes.filter(c => c.real);
  const firstSwapSog = swaps.length ? swaps[0].sog : joinSog;

  // --- who leaves at each stage ---
  const exitsAt = g => {
    if (g === lastSog) return [];
    const next = new Set(at(sogs[sogs.indexOf(g) + 1]).map(r => r.castaway_id));
    return at(g).filter(r => !next.has(r.castaway_id));
  };

  // --- pre-swap tribal immunity record of each starting tribe ---
  const immRows = challBy[vs].filter(r => r.sog_id < firstSwapSog && PRE.includes(r.tribe_status) && /Immunity/.test(r.challenge_type) && /^Tribal/.test(r.outcome_type) && r.tribe !== 'None');
  const byCh = groupBy(immRows, r => r.challenge_id);
  const chIds = Object.keys(byCh).map(Number).sort((a, b) => byCh[a][0].sog_id - byCh[b][0].sog_id || a - b);
  const record = Object.fromEntries(startTribes.map(t => [t, { w: 0, l: 0, seq: '' }]));
  const counted = [];
  chIds.forEach((id, i) => {
    const rows = byCh[id], sog = rows[0].sog_id;
    const perTribe = groupBy(rows, r => r.tribe);
    const res = {};
    for (const [t, m] of Object.entries(perTribe)) res[t] = m.filter(x => x.won_tribal_immunity === 1).length * 2 > m.length;
    const tribes = Object.keys(res), losers = tribes.filter(t => !res[t]);
    if (!losers.length || losers.length === tribes.length) return;     // no tribe-level winner: not a tribal immunity contest
    if (tribes.length >= 3 && losers.length >= 2) {
      // survivoR marks some second-place tribes "Lost" in three-tribe challenges. A tribe really lost only if it
      // then went to tribal council or lost a member before the next tribal immunity challenge.
      const nextSog = Math.min(...chIds.slice(i + 1).map(x => byCh[x][0].sog_id).filter(x => x > sog), firstSwapSog);
      const hit = new Set();
      for (let g = sog; g < nextSog; g++) {
        for (const v of votesBy[vs].filter(v => v.sog_id === g)) hit.add(v.tribe);
        for (const e of exitsAt(g)) hit.add(e.tribe);
      }
      const really = losers.filter(t => hit.has(t));
      if (really.length && really.length < losers.length) {
        for (const t of losers) if (!hit.has(t)) { res[t] = true; corrections.push({ vs, ep: rows[0].episode, challenge: id, tribe: t }); }
      }
    }
    for (const t of tribes) if (record[t]) { record[t][res[t] ? 'w' : 'l']++; record[t].seq += res[t] ? 'W' : 'L'; }
    counted.push({ id, sog, res });
  });

  // --- merge-day groups ---
  const lastTribe = {};
  for (const g of sogs) { if (g >= joinSog) break; for (const r of preAt(g)) lastTribe[r.castaway_id] = r.tribe; }
  const mergeDay = at(mergeSog).filter(r => r.tribe_status === 'Merged').map(r => r.castaway_id);
  const everMerged = new Set(bootBy[vs].filter(r => r.tribe_status === 'Merged' && inGame(r)).map(r => r.castaway_id));
  const winner = cast.find(c => c.winner);
  const finalists = cast.filter(c => c.finalist).map(c => c.castaway_id);
  const postExits = [];                                   // people leaving after the merge, in order
  for (const g of sogs) if (g >= mergeSog) for (const e of exitsAt(g).sort((a, b) => C.get(b.castaway_id).place - C.get(a.castaway_id).place)) postExits.push(e.castaway_id);

  const basis = keyOf => {
    const groups = countBy(mergeDay, keyOf);
    const maj = uniqueMax(groups);
    const out = { groups, maj, win: keyOf(winner.castaway_id) ?? null, first: postExits.slice(0, 5).map(id => keyOf(id) ?? null) };
    if (maj) {
      out.majN = groups[0].n;
      const run = postExits.findIndex(id => keyOf(id) === maj);
      out.run = run < 0 ? postExits.length : run;           // exits before the biggest group lost anyone
      out.minN = mergeDay.length - groups[0].n;
      out.finMaj = finalists.filter(id => keyOf(id) === maj).length;
      // did another single group ever outnumber it later?
      for (const g of sogs) {
        if (g <= mergeSog) continue;
        const now = countBy(at(g).filter(r => r.tribe_status === 'Merged').map(r => r.castaway_id), keyOf);
        const m = now.find(x => x.t === maj)?.n || 0;
        if (now.some(x => x.t !== maj && x.n > m)) { out.overtaken = at(g).filter(r => r.tribe_status === 'Merged').length; break; }
      }
    }
    // one group outlasting every other merged player untouched
    for (const { t } of groups) {
      const others = mergeDay.filter(id => keyOf(id) !== t).length;
      if (others > 0 && groups.length > 1 && postExits.slice(0, others).every(id => keyOf(id) !== t) && postExits.length >= others) { out.sweep = t; break; }
    }
    return out;
  };
  const mOrig = basis(orig), mLast = basis(id => lastTribe[id] ?? null);

  // --- starting tribes table ---
  const colourOf = t => (colours.find(c => c.version_season === vs && c.tribe === t && c.tribe_status === 'Original') || colours.find(c => c.version_season === vs && c.tribe === t))?.tribe_colour || null;
  const seasonTribes = startTribes.map(t => {
    const mem = cast.filter(c => orig(c.castaway_id) === t);
    const r = record[t];
    return {
      vs, n, t, color: colourOf(t), size: mem.length, w: r.w, l: r.l, seq: r.seq,
      pct: r.w + r.l ? round(r.w / (r.w + r.l), 3) : null,
      merge: mem.filter(c => everMerged.has(c.castaway_id)).length,
      jury: mem.filter(c => c.jury || c.finalist).length,
      final: mem.filter(c => c.finalist).length,
      win: mem.some(c => c.winner) ? winner.castaway_id : null,
      place: round(sum(mem, c => c.place) / mem.length, 1),
      atMerge: mOrig.groups.find(g => g.t === t)?.n || 0,
    };
  });
  // rank inside the season (needs 3+ counted challenges before any swap)
  const nCh = counted.length;
  if (nCh >= 3) {
    const pcts = seasonTribes.map(x => x.pct);
    const hi = Math.max(...pcts), lo = Math.min(...pcts);
    for (const x of seasonTribes) {
      if (hi === lo) x.rank = 'tied';
      else if (x.pct === hi) x.rank = pcts.filter(p => p === hi).length === 1 ? 'best' : 'tied';
      else if (x.pct === lo) x.rank = pcts.filter(p => p === lo).length === 1 ? 'worst' : 'tied';
      else x.rank = 'middle';
    }
  }
  tribesOut.push(...seasonTribes);

  // --- first loser: does the tribe that loses the first immunity challenge keep losing? ---
  if (counted.length >= 2) {
    const firstLosers = Object.keys(counted[0].res).filter(t => !counted[0].res[t]);
    if (firstLosers.length === 1) {
      const t = firstLosers[0];
      const later = counted.slice(1).filter(c => t in c.res);
      const lostAgain = later.filter(c => !c.res[t]).length;
      const chance = sum(later, c => Object.values(c.res).filter(v => !v).length / Object.keys(c.res).length);
      const st = seasonTribes.find(x => x.t === t), others = seasonTribes.filter(x => x.t !== t);
      firstLoserRows.push({
        vs, n, k: startTribes.length, t, later: later.length, lostAgain, chance: round(chance, 3),
        worst: st.rank === 'worst' ? 1 : 0, ranked: st.rank ? 1 : 0,
        merge: st.merge, size: st.size, oMerge: sum(others, x => x.merge), oSize: sum(others, x => x.size),
        win: st.win ? 1 : 0,
      });
    }
  }

  // --- tribal councils after a swap, and vote loyalty ---
  const sw = { vs, n, tribals: 0, joint: 0, even: 0, min: [0, 0], maj: [0, 0], expMin: 0, first: { tribals: 0, min: [0, 0], maj: [0, 0], expMin: 0 } };
  const loy = { vs, n, swap: [0, 0, 0], merge: [0, 0, 0] };   // [votes against own original tribe, votes, expected by headcount]
  const seenFirst = new Set();
  const vBySog = groupBy(votesBy[vs], v => v.sog_id);
  for (const g of Object.keys(vBySog).map(Number).sort((a, b) => a - b)) {
    const vrows = vBySog[g];
    const status = vrows[0].tribe_status;
    let attendees, phase;
    if (status === 'Merged') { phase = 'merge'; attendees = at(g).filter(r => r.tribe_status === 'Merged').map(r => r.castaway_id); }
    else if (PRE.includes(status) && g >= firstSwapSog && g < joinSog && swaps.length) {
      phase = 'swap';
      const labels = [...new Set(vrows.map(v => v.tribe))];
      if (labels.length > 1) { sw.joint++; continue; }       // two tribes at one tribal council: left out
      attendees = [...new Set([...preAt(g).filter(r => r.tribe === labels[0]).map(r => r.castaway_id), ...vrows.map(v => v.castaway_id)])];
    } else continue;
    attendees = attendees.filter(id => orig(id));
    const groups = countBy(attendees, orig);
    if (phase === 'swap') {
      if (groups.length < 2) continue;                       // everyone from one starting tribe: nothing to compare
      const maxRound = Math.max(...vrows.map(v => v.vote_order || 1));
      const out = vrows.filter(v => (v.vote_order || 1) === maxRound).map(v => v.voted_out_id).find(Boolean);
      if (!out || !attendees.includes(out)) continue;
      const big = uniqueMax(groups);
      const label = vrows[0].tribe + '|' + status;
      const isFirst = !seenFirst.has(label); seenFirst.add(label);
      if (!big) sw.even++;                                   // two starting tribes tied for biggest: no minority to speak of
      else {
        const cat = id => orig(id) === big ? 'maj' : 'min';
        const nMin = attendees.filter(id => cat(id) === 'min').length;
        sw.tribals++;
        sw.expMin += nMin / attendees.length;
        for (const id of attendees) sw[cat(id)][1]++;
        sw[cat(out)][0]++;
        if (isFirst) {
          sw.first.tribals++; sw.first.expMin += nMin / attendees.length;
          for (const id of attendees) sw.first[cat(id)][1]++;
          sw.first[cat(out)][0]++;
        }
      }
    }
    // loyalty: first-round votes only, one row per vote cast
    for (const v of vrows) {
      if ((v.vote_order || 1) !== 1 || !v.vote_id || !orig(v.castaway_id) || !orig(v.vote_id)) continue;
      if (!attendees.includes(v.castaway_id) || !attendees.includes(v.vote_id) || attendees.length < 2) continue;
      const own = groups.find(x => x.t === orig(v.castaway_id)).n - 1;
      loy[phase][0] += orig(v.castaway_id) === orig(v.vote_id) ? 1 : 0;
      loy[phase][1] += 1;
      loy[phase][2] += own / (attendees.length - 1);
    }
  }
  sw.expMin = round(sw.expMin, 3); sw.first.expMin = round(sw.first.expMin, 3);
  loy.swap[2] = round(loy.swap[2], 3); loy.merge[2] = round(loy.merge[2], 3);
  if (sw.tribals || sw.joint || sw.even) swapRows.push(sw);
  loyaltyRows.push(loy);

  seasonsOut.push({
    vs, n, k: startTribes.length, theme: themeOf(s.tribe_setup), cast: cast.length,
    swaps: swaps.map(c => ({ ep: c.ep, left: c.left, from: c.from, to: c.to })),
    other: changes.filter(c => !c.real).map(c => ({ ep: c.ep, left: c.left })),
    mergeEp: stages[mergeSog][0].episode, mergeN: mergeDay.length, mergatory: joinSog !== mergeSog,
    winner: winner.castaway_id, nCh,
    orig: mOrig, last: mLast,
    differ: JSON.stringify(mOrig.groups.map(g => g.n)) !== JSON.stringify(mLast.groups.map(g => g.n)) || swaps.length > 0,
  });
}

// ---------- summaries ----------
const S = seasonsOut;

// 2. does a winning tribe help
const ranked = tribesOut.filter(t => t.rank);
const bucket = key => {
  const ts = ranked.filter(t => t.rank === key);
  return { tribes: ts.length, members: sum(ts, t => t.size), merge: sum(ts, t => t.merge), jury: sum(ts, t => t.jury), final: sum(ts, t => t.final), win: ts.filter(t => t.win).length, place: round(sum(ts, t => t.place * t.size) / sum(ts, t => t.size), 1) };
};
const bySeasonRanked = Object.values(groupBy(ranked, t => t.vs));
const rateDiff = (key, f) => rows => {
  const a = rows.flat().filter(t => t.rank === 'best'), b = rows.flat().filter(t => t.rank === 'worst');
  if (!a.length || !b.length) return null;
  return sum(a, f) / sum(a, t => t.size) - sum(b, f) / sum(b, t => t.size);
};
// same comparison among only the members who reached the merge (takes out the pre-merge vote-outs)
const mergedDiff = f => rows => {
  const a = rows.flat().filter(t => t.rank === 'best'), b = rows.flat().filter(t => t.rank === 'worst');
  if (!sum(a, t => t.merge) || !sum(b, t => t.merge)) return null;
  return sum(a, f) / sum(a, t => t.merge) - sum(b, f) / sum(b, t => t.merge);
};
const winnerFrom = key => {
  const ss = bySeasonRanked.filter(ts => ts.some(t => t.rank === key));
  const share = ts => { const t = ts.find(x => x.rank === key); return t.size / sum(ts, x => x.size); };
  return {
    k: ss.filter(ts => ts.find(t => t.rank === key).win).length, n: ss.length, exp: round(sum(ss, share), 1),
    ci: bootCI(ss, rows => sum(rows, ts => ts.find(t => t.rank === key).win ? 1 : 0) / rows.length - sum(rows, share) / rows.length, key === 'best' ? 13 : 14),
  };
};
const winning = {
  seasons: bySeasonRanked.length,
  best: bucket('best'), middle: bucket('middle'), worst: bucket('worst'), tied: bucket('tied'),
  mergeDiffCI: bootCI(bySeasonRanked, rateDiff('merge', t => t.merge), 11),
  finalDiffCI: bootCI(bySeasonRanked, rateDiff('final', t => t.final), 12),
  mergedFinalDiffCI: bootCI(bySeasonRanked, mergedDiff(t => t.final), 15),
  mergedWinDiffCI: bootCI(bySeasonRanked, mergedDiff(t => t.win ? 1 : 0), 16),
  winnerFromBest: winnerFrom('best'), winnerFromWorst: winnerFrom('worst'),
};

// 3. merge numbers game, on both bases
const mergeStats = key => {
  const un = S.filter(s => s[key].maj), even = S.filter(s => !s[key].maj);
  const firstK = [1, 2, 3, 4].map(k => { const ok = un.filter(s => s[key].minN >= k); return { k, n: ok.length, hit: ok.filter(s => s[key].run >= k).length }; });
  const share = rows => sum(rows, s => s[key].win === s[key].maj ? 1 : 0) / rows.length - sum(rows, s => s[key].majN / s.mergeN) / rows.length;
  return {
    uneven: un.length, even: even.length,
    winMaj: un.filter(s => s[key].win === s[key].maj).length, winExp: round(sum(un, s => s[key].majN / s.mergeN), 1),
    winCI: bootCI(un, share, 21),
    firstMin: un.filter(s => s[key].run >= 1).length, firstExp: round(sum(un, s => s[key].minN / s.mergeN), 1),
    firstCI: bootCI(un, rows => sum(rows, s => s[key].run >= 1 ? 1 : 0) / rows.length - sum(rows, s => s[key].minN / s.mergeN) / rows.length, 22),
    firstK,
    finalists: sum(un, s => s[key].finMaj), finalistsAll: sum(un, s => castBy[s.vs].filter(c => c.finalist).length), finalistsExp: round(sum(un, s => castBy[s.vs].filter(c => c.finalist).length * s[key].majN / s.mergeN), 1),
    overtaken: un.filter(s => s[key].overtaken).length,
    sweeps: S.filter(s => s[key].sweep).length,
  };
};

// 4. swaps
const swapSeasons = S.filter(s => s.swaps.length);
const allSwaps = swapSeasons.flatMap(s => s.swaps.map(x => ({ ...x, n: s.n })));
const minMajDiff = sel => rows => {
  const a = sum(rows, r => sel(r).min[0]), b = sum(rows, r => sel(r).min[1]), c = sum(rows, r => sel(r).maj[0]), d = sum(rows, r => sel(r).maj[1]);
  return b && d ? a / b - c / d : null;
};
const mixed = swapRows.filter(r => r.tribals);
const swapSummary = {
  seasons: swapSeasons.length, events: allSwaps.length, twice: swapSeasons.filter(s => s.swaps.length > 1).length,
  byEra: ERAS.map((label, e) => ({ label, seasons: S.filter(s => eraOf(s.n) === e).length, withSwap: swapSeasons.filter(s => eraOf(s.n) === e).length })),
  medianLeft: [...allSwaps.map(x => x.left)].sort((a, b) => a - b)[Math.floor(allSwaps.length / 2)],
  medianEp: [...allSwaps.map(x => x.ep)].sort((a, b) => a - b)[Math.floor(allSwaps.length / 2)],
  tribals: sum(mixed, r => r.tribals), joint: sum(swapRows, r => r.joint), even: sum(swapRows, r => r.even), tribalSeasons: mixed.length,
  min: [sum(mixed, r => r.min[0]), sum(mixed, r => r.min[1])], maj: [sum(mixed, r => r.maj[0]), sum(mixed, r => r.maj[1])],
  expMin: round(sum(mixed, r => r.expMin), 1),
  diffCI: bootCI(mixed, minMajDiff(r => r), 31),
  first: {
    tribals: sum(mixed, r => r.first.tribals), min: [sum(mixed, r => r.first.min[0]), sum(mixed, r => r.first.min[1])], maj: [sum(mixed, r => r.first.maj[0]), sum(mixed, r => r.first.maj[1])],
    expMin: round(sum(mixed, r => r.first.expMin), 1), diffCI: bootCI(mixed, minMajDiff(r => r.first), 32),
  },
};

// 5. loyalty
const loyIndex = phase => rows => { const v = sum(rows, r => r[phase][1]); return v ? sum(rows, r => r[phase][0]) / v - sum(rows, r => r[phase][2]) / v : null; };
const loyAgg = (rows, phase) => ({ own: sum(rows, r => r[phase][0]), votes: sum(rows, r => r[phase][1]), exp: round(sum(rows, r => r[phase][2]), 1), seasons: rows.filter(r => r[phase][1]).length });
const halves = phase => {
  const old = loyaltyRows.filter(r => r.n <= 25 && r[phase][1]), neu = loyaltyRows.filter(r => r.n > 25 && r[phase][1]);
  // difference of the two halves' loyalty gaps (newer minus older), resampling seasons inside each half
  const rndA = mulberry32(41 + phase.length), diffs = [];
  for (let i = 0; i < BOOT_N; i++) {
    const a = old.map(() => old[Math.floor(rndA() * old.length)]), b = neu.map(() => neu[Math.floor(rndA() * neu.length)]);
    diffs.push(loyIndex(phase)(b) - loyIndex(phase)(a));
  }
  diffs.sort((x, y) => x - y);
  return { old: loyAgg(old, phase), neu: loyAgg(neu, phase), diff: round(loyIndex(phase)(neu) - loyIndex(phase)(old), 4), ci: [round(diffs[Math.floor(BOOT_N * 0.025)], 4), round(diffs[Math.floor(BOOT_N * 0.975)], 4)] };
};
const loyalty = {
  eras: ERAS.map((label, e) => ({ label, swap: loyAgg(loyaltyRows.filter(r => eraOf(r.n) === e), 'swap'), merge: loyAgg(loyaltyRows.filter(r => eraOf(r.n) === e), 'merge') })),
  all: { swap: loyAgg(loyaltyRows, 'swap'), merge: loyAgg(loyaltyRows, 'merge') },
  allCI: { swap: bootCI(loyaltyRows.filter(r => r.swap[1]), loyIndex('swap'), 51), merge: bootCI(loyaltyRows, loyIndex('merge'), 52) },
  halves: { swap: halves('swap'), merge: halves('merge') },
  seasons: loyaltyRows.map(r => ({ n: r.n, vs: r.vs, swap: r.swap, merge: r.merge })),
};

// 6. formats
const formats = [2, 3, 4].map(k => {
  const ss = S.filter(s => s.k === k), fl = firstLoserRows.filter(r => r.k === k), un = ss.filter(s => s.orig.maj);
  return {
    k, seasons: ss.length, withSwap: ss.filter(s => s.swaps.length).length,
    mergeN: round(sum(ss, s => s.mergeN) / ss.length, 1),
    uneven: un.length, winMaj: un.filter(s => s.orig.win === s.orig.maj).length,
    fl: { seasons: fl.length, later: sum(fl, r => r.later), lostAgain: sum(fl, r => r.lostAgain), chance: round(sum(fl, r => r.chance), 1), worst: sum(fl, r => r.worst), ranked: sum(fl, r => r.ranked), merge: sum(fl, r => r.merge), size: sum(fl, r => r.size), oMerge: sum(fl, r => r.oMerge), oSize: sum(fl, r => r.oSize), win: sum(fl, r => r.win) },
    flCI: fl.length >= 5 ? bootCI(fl, rows => sum(rows, r => r.lostAgain) / sum(rows, r => r.later) - sum(rows, r => r.chance) / sum(rows, r => r.later), 60 + k) : null,
  };
});

// every tribe colour the dataset has (starting, swapped and merged tribes), for the coloured dots
const colorMap = {};
for (const c of colours) (colorMap[c.version_season] ||= {})[c.tribe] ||= c.tribe_colour;

write('tribes.json', {
  seasons: S, tribes: tribesOut, colors: colorMap,
  winning, merge: { orig: mergeStats('orig'), last: mergeStats('last') },
  swaps: swapSummary, swapSeasons: swapRows.map(r => ({ vs: r.vs, n: r.n, tribals: r.tribals, joint: r.joint, even: r.even, min: r.min, maj: r.maj })),
  loyalty, formats, firstLosers: firstLoserRows, corrections,
});
