# Challenges tab: notes for the next Claude

Page: `js/pages/challenges.js` + `css/challenges.css`, route `#/challenges/<records|types|who|matter|tribes>`.
Data: `data/challenges.json` (about 150 KB), built by `node scripts/derive-challenges.mjs` from the survivoR tables
`challenge_results`, `challenge_description`, `castaways`, `boot_mapping` (US seasons 1–50 only; `lib.mjs` hides season 51).
Tests: `tests/challenges.test.mjs`. Run it with `BREAK_EXPECTED=1` to watch every test fail (each expected value is nudged).

## Definitions (all Claude's choices; Tim has not ruled on any)

- **Individual immunity win**: the `won_individual_immunity` flag. When several teammates on one `team` carry the flag for the
  same challenge, only the one with `order_of_finish` 1 is credited (nobody if none). The others count as team winners.
- **Individual immunity try**: the player competed in a challenge that had at least one credited individual immunity winner. Sitting out is not a try.
- **Individual reward win**: `won_individual_reward`, plus car wins (`result_notes` "Won a new car") inside team/individual challenges.
- **Individual challenge win**: an immunity or reward win; a combined challenge counts once.
- **Even odds** (`indX`): expected wins if every competitor were equally likely to win (1 / group size when each group has one winner, else winners / competitors).
  "vs chance" on the page is wins ÷ even-odds wins. Raw win rates rise late in the game because fewer players are left; this removes that.
- **Tribe wins** (`trW/trA`): tribal challenges the player took part in. A win means the tribe got the prize (second of three tribes counts for immunity).
- **Tribe immunity** (`tiW/tiA`): the tribe's immunity results while the player was a member, sat out or not. Used on "Does it matter".
- **Team wins** (`tmW/tmA`): post-merge team challenges the player took part in.
- **Sit-outs**: every non-duel row with `sit_out` (includes skipping an individual challenge for food).
- **Duels**: Redemption Island duels and Edge of Extinction return challenges. `duW` = finished first, `duS` = survived (`won_duel`), `duA` = entered.
- **Streak**: consecutive individual immunity wins inside one season; losing or sitting out breaks it. Only streaks of 3+ are stored.
- **Kinds**: the boolean flags in `challenge_description` (race, puzzle, balance, water, precision, endurance, strength, rounds, knowledge, fire, memory, mud, food).
  A challenge usually has several. "Best at a kind" uses individual challenges only, minimum 5 tries.
- **Reused challenges**: `recurring_name` used 5+ times. Only the name is shown; no free-text description is ever displayed.
- **Stage**: players competing in the challenge (13+, 10–12, 7–9, 4–6). **Age bands**: under 25, 25–29, 30–34, 35–39, 40–49, 50+ (three bands for kind × age).
- **Gender tables** show women and men only; the two non-binary players are too few to chart.
- **Final immunity**: the last individual immunity challenge of each season.
- **Leaders who lose**: the sole leader in individual immunity wins so far (2+) competes and loses; were they eliminated before the next stage. Even odds = 1 / players at risk.
- **Tribe losses, then what**: players who reached the merge, grouped by pre-merge tribal immunity losses of the tribes they were on.
- **Tribe records**: one row per season and tribe name across every pre-merge phase (a tribe keeps its name through swaps). Best/worst lists need 4+ immunity challenges.
- **Winners and the rest** groups are per season played: winners, other finalists, jury members, out before the merge. Rates from under 10 wins show a dash.

## Dataset errors fixed in the derive script (each printed as a "fix" when it runs)

| Where | Problem | Source for the fix |
|---|---|---|
| `US28` challenge 7 (Cagayan ep 4 immunity) | winner inverted | https://en.wikipedia.org/wiki/Survivor:_Cagayan |
| `US37` challenge 5 (David vs. Goliath ep 4) | stale tribe labels, partial winners | https://en.wikipedia.org/wiki/Survivor:_David_vs._Goliath |
| `US23` challenge 4 (South Pacific first duel) | duel winner inverted (Christine won) | https://en.wikipedia.org/wiki/Survivor:_South_Pacific and TDT duels list |
| `US07` challenges 1, 2, 3, 5, 6 | three Drake rows marked Lost when Drake won | https://en.wikipedia.org/wiki/Survivor:_Pearl_Islands |
| `US27` challenge 1 | Laura B. marked Lost against her tribe | tribe majority |
| `US49` challenge 17 | Steven's individual immunity flagged as team immunity | https://en.wikipedia.org/wiki/Survivor_49 |
| `US14` challenge 21, `US44` challenge 9 | several teammates flagged with individual immunity | handled by the shared-win rule above |
| `US09` 13, `US34` 10 | labelled tribal but tribes were split | treated as team challenges |

## Checked against outside sources

True Dork Times box scores (https://www.truedorktimes.com/survivor/boxscores/) and Wikipedia season pages, opened 2026-12-01.

- Individual immunity wins match TDT for every US-only player on its career list (53) and single-season list (47).
- Duel first-place wins match TDT (Matt Elrod 7, Ozzy 6, Laura Morett 5, Christine 5).
- Sit-outs match TDT for 10 of 12 career rows and 23 of 29 season rows.
- 12 facts are pinned in `tests/challenges.test.mjs`, each with its URL.

## Where the dataset or my rules disagree with a source (NOT resolved)

- TDT's index page says Boston Rob has 10 career individual immunities; TDT's own full list says 9. The site shows 9.
- Individual immunity **tries** differ from TDT by one for about 15 career rows (different rules on who was eligible).
- Individual **challenge** wins (immunity + reward) differ by one from TDT for Tyson Apostol, Michele Fitzgerald, Rick Devens,
  Kathy Vavrick-O'Brien, Natalie Anderson and Ian Rosenberger. TDT counts Edge of Extinction return wins as individual wins; here they are duels.
- Sit-outs differ by one for Courtney Yates, Corinne Kaplan, Daniel Strunk, Erika Casupanan, Todd Herzog, Denise Martin.
- TDT counts only first place as a tribal win; here second of three tribes also counts, so totals differ in three-tribe seasons.
- TDT counts San Juan del Sur reward duels as duels; survivoR does not.

## NOT verified

- Individual reward wins, tribe/team totals and the kind flags were not checked row by row against an outside source.
- "Who wins" and "Does it matter" numbers have no outside source; they rest on the definitions above.
- Tribe records for seasons 41–50 were not checked against Wikipedia (Ulong, Koror and Matsing were).

## Traps

- `table()` in `js/ui.js` redraws its header on every click, so a `help` "?" inside a column heading sorts the table and never opens.
  This page puts every "?" on the panel title instead.
- The router re-renders and scrolls to the top on every hash change. Section switches use `history.replaceState` so nothing reloads,
  and the page restores its scroll spot when you come Back from a player or season link.
