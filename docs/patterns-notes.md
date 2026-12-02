# Patterns page: notes for the next Claude

Page `#/patterns` (sub-nav label "Winners"). Files: `js/pages/patterns.js`, `css/patterns.css`,
`scripts/derive-patterns.mjs`, `scripts/patterns-stats.mjs` (statistics helpers, kept apart so they can be tested),
`data/patterns.json`, `tests/patterns.test.mjs`, `tests/patterns-stats.test.mjs`.

Rebuild: `node scripts/derive-patterns.mjs` (about 11 s, reads `data/raw` itself), then `node tests/run-all.mjs`.
Every random test is seeded from its label, so the file is identical on every run except the `updated` date.

Scope: US seasons 1–50 only (917 games, 751 people). Season 51 is never read (Tim: no spoilers).
Subjective traits, tribe dynamics and cast demographics belong to the Traits, Tribes and Cast pages, not here.

## How the page is built
`data/patterns.json` holds five sections (`profile`, `far`, `edit`, `returnees`, `eras`). Each finding is
`{id, kicker, head, verdict?, chart, list?, counts, help, stat?, span?}`. The page is a generic renderer:
chart types `tiles`, `bars`, `dots`, `cols`, `line` (dots on two axes) and `table` (kinds `edit`, `mixed`, `champs`, `pred`).
Names and seasons in text use `[[p:US0321|Fabio]]` and `[[s:US21|S21]]`, which the page turns into links.
All headline wording is made in the derive script, so the words and the test always agree.

## The honesty rule
- A headline says "more / less / higher / lower" only when its test gives **p < 0.01**. Otherwise it says
  "about the same", "no clear change" or "not clearly above chance". The p-value sits behind the "?".
- Why 1% and not 5%: 35 tests share the page. At 5% one or two would "hold up" by luck alone.
  A Benjamini–Hochberg check at 5% false-discovery (run 2026-12-01 on all 35 p-values) picks the same four
  findings as the flat 1% line: edit vs expected, the gender gap in confessionals, second try, vote unanimity by era.
- Findings that would flip at 5%: confessional share (p 0.018), idols found (0.04), first-tribal vote (0.03),
  idols per season by era (0.013), merge-day score (0.03). **Tim's call if he wants the looser line.**
- Tests: winners vs other finalists = winner label shuffled among each season's finalists (10,000 shuffles).
  Finish comparisons = shuffled inside each season. Eras = era labels shuffled across seasons.
  Paired (second try, gender gap) = random sign flips. Counts vs chance = exact binomial.
  Ranges on the dot charts are 95% bootstrap intervals (2,000 resamples).
- No finding charts a group smaller than 10. No causal words (a test bans "because", "helps", "leads to"…).

## Definitions
- **Groups:** winner; other finalists; jury (jury and not a finalist); pre-jury (everyone else).
- **Finish:** share of the cast outlasted, `(cast − place) / (cast − 1)`: 0 = first out, 100 = winner.
- **Votes against:** every vote cast against the player at any tribal, including idol-cancelled votes and revotes.
  This matches the outside lists of "winners with zero votes against" (see below).
- **Tribals attended:** tribal councils where the player has a row in `vote_history` (final tribal not counted).
- **Vote accuracy:** share of those tribals where their last-round vote named the person who left.
- **Idols:** types `Hidden Immunity Idol`, `Super Idol`, `Preventative Hidden Immunity Idol`, plus half idols that
  were made whole ("Activated"). Counted once per idol, for its first finder. Seasons 11–50 only (idols began in 11).
  One season-47 idol was found by three players together: each is credited, the season counts it once.
- **Confessional share:** the player's share of the season's confessionals. **Edit vs expected:** survivoR's
  `confessional_count ÷ exp_count − 1`; expected allows for tribals attended, idols and rewards.
- **Tribe record:** share of pre-merge tribal immunity challenges won by the tribe the player was on at the time.
- **Merge:** first episode where `boot_mapping.tribe_status` is merged; merge players = everyone on the merged
  tribe in that episode (all its stages, not only the first: survivoR leaves Shauhin off season 48's first merged
  stage, which made 11 instead of Wikipedia's 12; fixed 2026-12-01, test pins S48 12, S5 8, S13 9).
- **Mixed season:** has both first-timers and people who played before. **Eras:** 1–20, 21–40, 41–50 (26-day game).
- **Merge-day score:** a conditional-logit score from three pre-merge stats (confessionals, votes against, tribe
  immunity record), each z-scored inside the season; every season is scored by weights fitted on the other 49.
  It is descriptive only, and at 21 of 50 top-3 hits against 13.5 by chance (p 0.03) it does **not** pass the 1%
  line, so it has no section of its own: it closes "How far".

## Ground truth (all pages opened and read 2026-12-01; URLs are in `tests/patterns.test.mjs`)
| Fact | Source | Dataset |
|---|---|---|
| 22 women, 28 men won seasons 1–50 (13 men / 12 women through 25; men won 11 of 26–39) | Wikipedia winners table; EW/Yahoo (Dalton Ross) | matches |
| Two-time winners: Sandra (7, 20), Tony (28, 40) | Wikipedia | matches |
| Zero votes against: seasons 2, 3, 5, 7, 10, 18, 26, 29, 37, 40, 43 | cheatsheet.com (through 40); survivingtribal.com (Gabler) | matches |
| Never won individual immunity: seasons 2, 7, 13, 14, 15, 19, 20, 28, 34, 35, 39, 42; average 1.82 | survivingtribal.com | matches (91 wins / 50) |
| Kim 4, Mike 5, Tom 5, Boston Rob 4 immunity wins | screenrant.com | matches |
| Oldest winner Bob Crowley, 57; youngest Fabio, 21 | Wikipedia (Gabon, Nicaragua) | matches |
| Returnee winners in mixed seasons: Parvati 16, Rob 22, Cochran 26, Tyson 27; season 27 is the ninth with returnees | Wikipedia season pages | matches |
| 751 castaways through season 50 | survivingtribal.com "by the numbers" | matches |
| Winners table (Hatch, Fabio, Gabler, Bracco …) | Wikipedia | matches all 50 |

Every test was seen failing: the 17 data tests against a deliberately wrong copy of `patterns.json`
(`PATTERNS_JSON=<file>`), the 9 statistics tests against a broken copy of the stats module (`PATTERNS_STATS=<url>`).

## Where the dataset and outside sources disagree
- **Youngest winner.** Wikipedia calls Fabio the youngest ever (21 years 6 months). The dataset gives whole-year
  ages: Jenna Morasca (season 6) and Fabio are both 21, so the page lists both. Screenrant also lists Jenna at 21.
- **Idols found.** survivingtribal says 179 through season 50; ours is 180. Their counting rule isn't published
  (halves, super idols and the jointly found idol can each move it by one). The test allows ±3.
- **Players with more than one season.** survivingtribal: 89 two-timers, 20 three, 8 four. Dataset: 90, 20, 8, 3
  (121 people; Wikipedia's list implies 120). One person differs and was not traced. **Open question**; the page
  uses the dataset's 121 and no test depends on it.
- **Mixed seasons.** The dataset gives nine (11, 16, 22, 23, 25, 26, 27, 38, 45). Fan lists usually give eight:
  season 45 is here only because Bruce returned after his season-44 medical exit. Kept as the data says.
- **Fabio's immunity wins.** Some pages say 3; the dataset has 4 (it counts the episode-8 win). The 1.82 average
  from survivingtribal only works with the dataset's totals, so the dataset stands.
- **Season 38.** The winner was on the Edge of Extinction on merge day, so the merge-day table shows a dash.

## Not on this page, and why
- Finish by age, gender, job or home state: moved to the Cast page (coordinator, 2026-12-01).
- Tribe swaps, merge numbers, Pagonging: Tribes page. Subjective traits: Traits page.
- A stand-alone "Predictor" section: dropped because the score is not clearly better than chance.

## Ideas not built
- Jury votes: does the size of the final vote go with screen time or immunity wins?
- Alliances and voting blocs (who voted together before the merge) against finish.
- Advantage types other than idols; fire-making winners at final four.
- The same winner comparisons against *everyone who reached final five*, a bigger and fairer pool than finalists.
