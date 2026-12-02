# Traits page: notes for the next Claude

Page `#/traits` (Patterns tab, sub-nav "Traits"): the analysis of the RATED (subjective) traits.
Files: `js/pages/traits.js`, `css/traits.css` (prefix `rt-`), `scripts/derive-traits.mjs`,
`scripts/traits-stats.mjs` (statistics helpers, kept apart so they can be tested; not named `derive-*` so
`derive-all.mjs` does not run it), `data/traits-analysis.json`, `tests/traits.test.mjs`, `tests/traits-stats.test.mjs`.

Inputs it does not own: `data/traits.json`, `data/traits-reliability.json` (from `scripts/traits/merge-ratings.mjs`),
`data/core.json`, `data/seasons.json` (eras), raw `castaways` and `boot_mapping`. The player and season pages show
the same ratings through `js/traits-widget.js` (another builder's); this page does not repeat those panels.

Rebuild: `node scripts/derive-traits.mjs` (about 16 seconds on 50 seasons; every shuffle is seeded from its label,
so the file is the same on every run), then `node tests/run-all.mjs`. The script works for any number of rated seasons.

Scope: US seasons 1–50. Season 51 is never read (Tim: no spoilers); a test fails if it shows up.

## State on 2026-12-01
**Built and live on the full data: all 50 seasons, 917 castaway-seasons, two readers each** (traits data from main
commit ffbcfc5). Base rates: 559 made the merge, 548 reached the jury phase, 135 finalists, 50 winners.
If fewer than 10 seasons were ever rated again, the page would say "N of 50 seasons rated so far" and
"an early look, not a finding" by itself.

## The four sections (kept in the hash: `#/traits/<survival|winners|time|method>/<trait key>`)
1. **Survival** (headline). Twelve rows: correlation inside casts between rated percentile and finish, plain (dot)
   and with text volume controlled (ring), a verdict word, n. Detail for the chosen trait: thirds table (merge / jury /
   final / won, with counts, plain or text controlled) and the before / after the merge split (marked Exploratory).
2. **Winners.** Grid of winners × twelve traits; winner minus cast average; winner vs the finalists they beat;
   most typical / most unusual winner (only from 10 rated winners).
3. **Over time.** Twelve small charts (cast average + winner per season), a big chart for the chosen trait with the
   era bands, era table (average, spread, winners), returning players first vs later, and the after-merge shifts.
4. **How it was rated.** Short method list, reader agreement per trait, hindsight test (when run), and the sortable
   table of every castaway-season's ratings (season order, links to player and season pages; no "bottom" lists).

## Definitions
- **Rated percentile:** inside one season, among castaways scored on that trait: `(mid-rank − 0.5) / n`. Ties share.
  A season is used for a trait only with at least 5 scored castaways (`MIN_GROUP`).
- **Finish:** share of the cast outlasted, `(cast − place) / (cast − 1)`.
- **Link (r):** Pearson correlation of percentile with finish after centring both inside each season, pooled.
  A trait is tested only with at least 20 scored castaways in at least 2 seasons, else "Too few".
- **Chance test:** ratings shuffled inside every season, 5,000 seeded shuffles, two-sided, `p = (hits + 1) / (N + 1)`.
- **Text volume:** the average of two within-cast percentiles: characters of account text and name mentions
  (`chars`, `mentions` in traits.json). **Controlled** = partial correlation with volume taken out of both sides
  inside each season, tested with the Freedman–Lane shuffle (residuals shuffled inside seasons).
  This control is strict: lasting longer itself produces more text, so it can hide a real link. The "?" says so.
- **False alarms:** Benjamini–Hochberg at 10% over the twelve traits, run separately for the plain and the
  controlled p-values. Verdict words: **Holds** (plain and controlled both pass, same sign, and the controlled link
  is at least half the size of the plain one), **Shrinks** (both pass, but the controlled link is under half the
  size: `SHRINK = 0.5`; added because with 880 castaways even +0.09 passes the test), **Fades** (plain passes,
  controlled does not), **Controlled only** (only the controlled one passes), **No link**, **Disagree** (reader
  agreement below 0.5: greyed, never in a headline), **Too few**.
- **Hindsight check:** a third reader saw only the first third of each account, in five seasons
  (`data/traits-reliability.json`). For each trait: the link with finish of those early scores against the link of the
  full-account scores, same castaways. Shown only from 15 castaways (`HIND_MIN`). Flag `drop` = the early link is
  smaller in size by 0.1 or more (`HIND_GAP`): the page then says "part of this link looks like hindsight".
  `rise` / `same` = "little sign of hindsight". The flag is a description, not a test (26 to 80 castaways per trait).
- **Coverage:** a castaway has a score on a trait only when both readers found evidence. Shown as
  "Rated for 362 of 917 (39%)" in the detail panels and as a column in the agreement panel; bold under half.
- **Range (bar behind the dot):** 95% bootstrap over seasons, drawn only when 10 or more seasons are rated.
- **Thirds:** percentile below 1/3, above 2/3, or between; ties stay together, so thirds are not equal in size.
  "Text controlled" thirds sort people by what is left of their percentile after volume is taken out.
  Colour of a rate is relative to the all-rated rate for that stage, and only for groups of 10 or more.
- **Made the merge:** on the merged tribe while in the game (or back in it) at ANY stage. So a player who returned
  from Redemption Island or the Edge of Extinction after the merge counts; one who stayed on the Edge does not.
- **Reached the jury phase:** finalist, or juror. In the two Edge of Extinction seasons (38, 40) everyone voted out
  became a juror, so a juror there counts only if they also made the merge. Jurors voted out before the merge in
  seasons 5, 13, 14, 17, 20 and 39 do count (they sat on the jury).
- **Before / after the merge:** before = does the percentile go with reaching the merge (1 / 0), whole cast.
  After = among merge players only, does it go with finish. Not part of the twelve headline tests.
- **Winner vs cast:** winner's score minus the average of everyone scored on that trait in the cast. Test: winner
  flag (1 / 0) against percentile, shuffled inside seasons. Shown as "Too few" under 10 rated winners.
- **Winner vs finalists:** only inside each final. Null: the winner is one of the finalists picked at random.
  Statistic: share of winner-vs-loser pairs where the winner is higher (ties half), two-sided around one half.
- **Typical / unusual winner:** root-mean-square distance from the average winner in units of the winners' spread,
  over the traits the winner was scored on (needs half of the twelve). Wording stays neutral.
- **Returning players:** one pair per player: average of later seasons minus the first season, only when the first
  season itself is rated. Sign-flip test.
- **Shift:** traits both readers flagged as clearly rising or falling after the merge (`shift` in traits.json).
- **Eras:** the Seasons page's: Classic 1–8, Golden age 9–20, Middle 21–40, New era 41+ (read from seasons.json).
- **Thresholds:** greyed below 0.5 agreement; nothing from fewer than 10 cases is called a finding; hindsight
  numbers shown only from 15 cases.

## Checked against outside sources (all opened 2026-12-01)
Stage counts `[cast, made the merge, jury phase, finalists, winners]` for eight seasons match Wikipedia, and the
winner's name matches. The test `traits: how far each cast got matches Wikipedia` holds the table with URLs.

| Season | cast | merge | jury | final | winner | source |
|---|---|---|---|---|---|---|
| 1 Borneo | 16 | 10 | 7 | 2 | Richard Hatch | en.wikipedia.org/wiki/Survivor:_Borneo |
| 3 Africa | 16 | 10 | 7 | 2 | Ethan Zohn | …/Survivor:_Africa |
| 13 Cook Islands | 20 | 9 | 9 (3 voted out before the merge) | 3 | Yul Kwon | …/Survivor:_Cook_Islands |
| 28 Cagayan | 18 | 11 | 9 | 2 | Tony Vlachos | …/Survivor:_Cagayan |
| 38 Edge of Extinction | 18 | 13 + Chris back later = 14 | 13 | 3 | Chris Underwood | …/Survivor:_Edge_of_Extinction |
| 40 Winners at War | 20 | 12 + Natalie back later = 13 | 16 | 3 | Tony Vlachos | …/Survivor:_Winners_at_War |
| 45 | 18 | 12 | 8 | 3 | Dee Valladares | …/Survivor_45 |
| 48 | 18 | 12 | 8 | 3 | Kyle Fraser | …/Survivor_48 |

**Where the dataset and a source differ:** season 48's merge. `boot_mapping` has no row for Shauhin at the first
merged stage, so "on the merged tribe at the first merged stage" gives 11; Wikipedia says 12. This page counts the
merged tribe at any stage and gets 12. The Patterns page uses the first stage (its number, not this page's).

## Tests
- `tests/traits-stats.test.mjs` (11): ranks and percentiles, thirds, text volume, the within-season correlation by
  hand, exact shuffle p-values, a real link found and null data left alone (calibration over 80 made-up data sets),
  partial correlation against the textbook formula, a volume-only link that vanishes when controlled,
  Benjamini–Hochberg worked examples, the within-final test, sign flip, bootstrap.
  Seen failing: all 11 fail against a copy with nine deliberate errors (`TRAITS_STATS=<broken copy>`).
- `tests/traits.test.mjs` (11): the Wikipedia table above; real winners; no season 51; every survival r recomputed
  in the test from traits.json + core.json; thirds recounted; FDR flags and verdict words (Shrinks included)
  re-derived; greyed traits kept out and the hindsight flag recomputed; nothing under 10 cases marked;
  winner-minus-cast, season averages, eras, base rates recomputed.
  Seen failing: one damaged copy per test (`TRAITS_ANALYSIS=<damaged json>`), each broke its own test.
- Whole suite on the full data: 155 pass, 0 fail (`node tests/run-all.mjs`, 2026-12-01).
- Browser (headless WebKit at iPhone 15 size, and 1440 px), on the full data: no console errors, no sideways
  overflow in any section; choosing a trait redraws only the detail panel; Back from a player page returns to the
  same section, trait and scroll position (checked on the full table: scrollTop restored to 999).

## Findings on the full data (50 seasons, 917 castaway-seasons)
All of it is about RATED scores: two AI readers' opinion of written accounts, not measurements.

**Survival (link with finish inside casts; plain r → with text volume controlled):**

| Trait | n | plain | controlled | verdict | hindsight check (early / full, n) |
|---|---|---|---|---|---|
| Strategy | 880 | +0.39 | +0.09 | Shrinks | 0.37 / 0.54, 80: drop |
| Likability | 672 | +0.30 | +0.21 | Holds | 0.37 / 0.32, 63 |
| Cooperation | 615 | +0.29 | +0.24 | Holds | 0.30 / 0.20, 58 |
| Composure | 526 | +0.23 | +0.18 | Holds | 0.34 / 0.41, 35 |
| Deception | 541 | +0.19 | +0.03 | Fades | 0.37 / 0.37, 40 |
| Strength | 556 | +0.18 | +0.09 | Shrinks | −0.02 / 0.18, 40: drop |
| Boldness | 543 | +0.10 | −0.05 | Fades | −0.14 / −0.09, 36 |
| Work ethic | 322 | +0.06 | 0.00 | No link | 0.33 / 0.26, 29 |
| Gossip | 311 | −0.02 | −0.10 | No link | −0.33 / −0.23, 26 |
| Leadership | 440 | −0.06 | −0.18 | Controlled only | 0.01 / 0.09, 27 |
| Loyalty | 655 | −0.06 | −0.03 | No link | 0.20 / 0.01, 45 |
| Conflict | 554 | −0.07 | −0.18 | Controlled only | −0.39 / −0.13, 40 |

- **What holds:** likability, cooperation and composure go with lasting longer, with or without the text control.
- **What shrinks or vanishes with text volume controlled:** strategy (+0.39 → +0.09) and strength (+0.18 → +0.09)
  shrink by over half; deception and boldness fade to nothing. People who last longer get more written about them,
  and more text means more strategy to rate.
- **Hindsight:** strategy's early-text scores track finish at 0.37 against 0.54 for full-account scores (80 castaways,
  five seasons); strength −0.02 against 0.18 (40). Part of both links looks like the readers knowing the ending.
  Conflict and gossip go the other way: early scores track finish MORE negatively (−0.39, −0.33) than full ones.
- **Controlled only:** higher rated conflict and leadership go with leaving sooner, but only once text volume is
  taken out (−0.18 each).
- **Thirds, strategy:** high third 244 of 295 made the merge (83%) and 43 of 295 won (15%); middle 174 of 282 (62%)
  and 4 of 282; low 138 of 303 (46%) and 3 of 303. So 43 of 50 winners sit in their cast's top third on rated
  strategy, which is also what hindsight would produce.
- **Winners vs their cast (points on the 1–5 scale):** strategy +1.0 (50 winners), likability +0.7 (49),
  composure +0.6 (39), cooperation +0.6 (38), leadership +0.4 (39); conflict −0.5 (39). Deception (+0.4) and
  boldness (+0.3) fade with the text control; strength, work ethic, gossip and loyalty show no link.
- **Winner vs the finalists they beat** (winner higher – level – finalist higher): strategy 61–8–16 over 50 finals,
  likability 47–11–13, boldness 44–13–18, leadership 36–8–8, composure 33–9–11, cooperation 30–9–13: all beyond
  chance. Deception, loyalty, strength, gossip, conflict, work ethic: chance.
- **Closest to the average winner:** Denise (25), Yam Yam (44), Erika (41). Furthest: Fabio (21), Tony (28), Ben (35).
- **Over time:** the cast average on rated strategy rises by era (3.2, 3.4, 3.6, 3.6); winners stay around
  4.3–4.6. No trait shows a dramatic trend.
- **Returning players (121 players, later seasons minus the first):** strategy −0.4 (116 pairs: 33 up, 69 down),
  conflict −0.3 (67), strength −0.2 (66), all beyond chance. People are asked back after standing out, so a drop
  is expected (regression to the mean); the "?" says so.
- **After-merge shifts are sparse:** the readers flagged only 21 shifts among 559 merge players (strategy 7 up,
  deception 5 up). Too thin for a finding; the panel shows the counts and nothing more.
- **Reader agreement:** 0.68 (gossip) to 0.93 (work ethic). Nothing falls below the 0.5 grey line, and no castaway
  needed a third read. Coverage is the weak spot: work ethic 39%, gossip 37%, leadership 49% of castaways scored.
- **Sense check:** Tony (28), Boston Rob (4, 8, 22), Richard (1), Kim (24), Yul (13, 40), Russell (19, 20) and
  Parvati (16) are all first in their cast on rated strategy. Russell in season 22 (17th of 18) is still second
  of 18, so the rating is not only hindsight.

## NOT verified
- A real iPhone. Screenshots are Playwright's WebKit at iPhone 15 size.
- The hindsight check covers five seasons and 26 to 80 castaways per trait. Its "drop" flag is a description
  (a 0.1 gap), not a significance test.
- Whether the text-volume control is too strict. Lasting longer itself produces more text, so "Shrinks" and "Fades"
  may be hiding real links; there is no way to separate the two with this data.
- The ratings themselves against a person's judgement. An AI checker went through 15 castaway-seasons
  (180 judgements: 174 supported, 5 off by one, 1 invented; see `docs/traits-plan.md`), but no person has scored a sample.

## Choices Tim did not specify (each one line; all easy to change)
- Four sections; the full table of every rating sits inside "How it was rated".
- Verdict words: Holds / Shrinks / Fades / Controlled only / No link / Disagree / Too few.
- "Shrinks" means the controlled link is under half the plain one.
- "Looks like hindsight" is said when the early-text link is smaller by 0.1 or more.
- Coverage is shown as a count and a percent, bold when under half.
- Score squares in one teal shade (darker = more), the same as the season page's cast grid; no red-to-green.
- Orange = winner, teal = cast, everywhere on the page.
- The trait shown first is the one with the strongest link that the readers agree on.
- Thirds table lists the high third first.
- "Text volume" = the average of two within-cast percentiles (characters and mentions).
- The merge and jury-phase definitions above.

## Ideas not built
- Link from the player page's "How it was rated" straight to `#/traits/method` (it goes to `#/traits`; the link is
  in `js/traits-widget.js`, another builder's file).
- A per-season view of the same analysis (which trait went with lasting in one season): too few people per season.
- Cut on purpose by the plan: an all-traits regression, winner clusters or nicknames, "most similar players".
