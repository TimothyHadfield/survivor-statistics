# Traits page: notes for the next Claude

Page `#/traits` (Patterns tab, sub-nav "Traits"): the analysis of the RATED (subjective) traits.
Files: `js/pages/traits.js`, `css/traits.css` (prefix `rt-`), `scripts/derive-traits.mjs`,
`scripts/traits-stats.mjs` (statistics helpers, kept apart so they can be tested; not named `derive-*` so
`derive-all.mjs` does not run it), `data/traits-analysis.json`, `tests/traits.test.mjs`, `tests/traits-stats.test.mjs`.

Inputs it does not own: `data/traits.json`, `data/traits-reliability.json` (from `scripts/traits/merge-ratings.mjs`),
`data/core.json`, `data/seasons.json` (eras), raw `castaways` and `boot_mapping`. The player and season pages show
the same ratings through `js/traits-widget.js` (another builder's); this page does not repeat those panels.

Rebuild: `node scripts/derive-traits.mjs` (a few seconds on 3 seasons; every shuffle is seeded from its label, so the
file is the same on every run), then `node tests/run-all.mjs`. The script works for any number of rated seasons.

Scope: US seasons 1–50. Season 51 is never read (Tim: no spoilers); a test fails if it shows up.

## State on 2026-12-01
**Built and live on the 3 pilot seasons (US03, US28, US45; 52 castaway-seasons).** The page says
"3 of 50 seasons rated so far" from the data and adds "an early look, not a finding" under the headline while
fewer than 10 seasons are rated. **Owed when the full 50 seasons land on main:** rebase, re-derive, re-test,
re-take the screenshots, read the numbers for sense, and fill in "Findings on the full data" below.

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
  controlled p-values. Verdict words: **Holds** (plain and controlled both pass, same sign), **Fades** (plain passes,
  controlled does not), **Controlled only** (only the controlled one passes), **No link**, **Disagree** (reader
  agreement below 0.5: greyed, never in a headline), **Too few**.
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
  in the test from traits.json + core.json; thirds recounted; FDR flags and verdict words re-derived; greyed traits
  kept out; nothing under 10 cases marked; winner-minus-cast, season averages, eras, base rates recomputed.
  Seen failing: one damaged copy per test (`TRAITS_ANALYSIS=<damaged json>`), each broke its own test.
- Browser (headless WebKit at iPhone 15 size, and 1440 px): no console errors, no sideways overflow in any section;
  choosing a trait redraws only the detail panel; Back from a player page returns to the same section, trait and
  scroll position (checked on the full table: scrollTop restored to 999).

## What the pilot numbers say (3 seasons, so only a smoke test)
- Plain links with finish: strategy r +0.46 (n 50), composure +0.45 (n 35), cooperation +0.40 (n 39).
- With text volume controlled: strategy drops to +0.09 and composure to +0.37 (both "Fades"); cooperation stays
  (+0.44, "Holds"); likability (+0.48) and leadership (−0.48) show only when controlled.
- All three pilot winners sit in the top third of their cast on rated strategy (3 of 16 there won; 0 of 34 below).
  That is exactly what hindsight would produce, so the hindsight test matters; it has not been run (`n: 0`).
- Reader agreement is 0.59 (boldness) to 0.88 (strategy); nothing is greyed on the pilot.

## Findings on the full data
NOT WRITTEN YET: the full 50-season ratings had not landed on main when this was pushed.

## NOT verified
- Anything on the full data (see above), including the returning-player panel, the after-merge shifts, the range
  bars and the typical / unusual winners list, which are all empty or hidden on the pilot seasons. Their code paths
  are covered by the statistics tests but nobody has looked at them with real numbers on screen.
- The hindsight panel with real numbers (the test has not been run; the page shows "Not run yet").
- A real iPhone. Screenshots are Playwright's WebKit at iPhone 15 size.

## Choices Tim did not specify (each one line; all easy to change)
- Four sections; the full table of every rating sits inside "How it was rated".
- Verdict words: Holds / Fades / Controlled only / No link / Disagree / Too few.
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
