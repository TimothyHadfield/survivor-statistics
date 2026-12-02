# Players pages: notes for the next Claude

Routes `#/players` (list) and `#/player/<castaway_id>` (one player). Built 2026-12-01 by builder `players`.

## Files
- `scripts/derive-players.mjs` → `data/players.json` (list, 209 KB) and `data/players-d0..7.json` (player pages, about 100 players each, 36–78 KB).
- `js/pages/players.js`: the list. Also exports what the player page shares (stat names, "?" texts, formatters, `tip()`).
- `js/pages/player.js`: the player page. It imports `players.js` with the same `?v=` the router used, so both share one copy.
- `css/players.css`: loaded by `ensureCss()` in `players.js` (the shared `index.html` is not ours to edit).
- `tests/players.test.mjs`: structure checks, page logic, and 11 ground-truth tests with source URLs.

## Data shape
- `players.json`: `{ total, cols, career: [[id, seasonsPlayed, ...cols]], seasons: [[id, seasonNumber, ...cols]] }`.
- `players-d<k>.json` (k = id number / 100, rounded down): `{ total, cols, ranked, players: { id: { c, r, s } } }`.
  - `c`: career array `[seasonsPlayed, ...cols]`. `r`: `{ statKey: [rank, howManyTied] }` (no rank for a zero).
  - `s`: one object per season: `{ vs, v: [...cols], result, tribes, exits: [[day, result]], eps }`.
  - `eps`: `[episode, tribal (0 none / 1 survived / 2 went home), votes against, votes cancelled, individual immunity wins, confessionals or null, out of game 0/1]`.

## Definitions (and why)
Chosen to match True Dork Times (TDT) box scores where possible, so numbers can be checked.
- **Days** (`day`): the `castaways.day` value per season, summed. Redemption Island and Edge of Extinction days count.
- **Individual immunity / reward** (`ii`, `ir`): the dataset's `won_individual_immunity` / `won_individual_reward` flags. Chances (`iiN`, `irN`) = individual challenges of that type they competed in.
- **Tribe immunity / reward** (`ti`, `tr`): `won_tribal_*` flags. In three-tribe challenges second place also has the immunity flag.
- **Team wins** (`tm`): post-merge team challenges (`won_team_reward` or `won_team_immunity`).
- **Duels** (`du`): `won_duel`. This is TDT's "wins + non-losses" (several people survive a multi-person duel), not outright wins.
- **Win rate** (`cwr`): `won` over every challenge competed in (sit-outs excluded). Shared tribe wins count, so it mostly reflects the tribe. Labelled "a rough guide only".
- **Tribals** (`tc`): distinct tribal councils (`sog_id`) where the player has a vote_history row not marked "Removed from tribal". Includes tribals where they could not vote. The final tribal council is not in vote_history.
- **Survived** (`ts`): tribals attended where they were not the one eliminated. This is our reading of Tim's "trials passed".
- **Votes cast** (`vc`): ballots at `vote_order` 1 only. Extra votes count; revotes do not.
- **Voted right** (`cv` of `cvN`): tribals (by boot `order`) where a first-vote ballot named the person who left. TDT calls this VFB.
- **Votes against** (`va`): first-vote ballots naming them, not nullified. Same rule as TDT's VAP. **Cancelled** (`vn`): the nullified ones (idol or Shot in the Dark).
- **Voted out** (`vo`): `boot_order` rows whose result contains "voted out". Quits, medevacs, fire-challenge losses and "Eliminated" are not counted.
- **Idols found** (`idf`): distinct idol-type advantages with a "Found" event (a beware idol has two Found rows; two idol halves make one). Includes idols bought on the Edge or given by a twist. Idols handed over by another player are not counted.
- **Idols played** (`idp`), **Votes blocked** (`nul`), **Idol saves** (`ids`): "Played" events for idol types (or any play with `votes_nullified` filled), the sum of `votes_nullified`, and plays with `success = Yes`.
- **Other adv.** (`adv`): distinct non-idol advantages found. **Out with idol** (`voi`): "Voted out with advantage" events for idols.
- **Confessionals** (`cf`), **Minutes** (`ct`/60), **Vs expected** (`co`/`cx` − 1 using the dataset's `exp_count`).
- **Modeled scores**: `castaway_scores` overall/outwit/outplay/outlast × 100, career = plain average of seasons. Always shown with a "?" saying it is the dataset author's model.
- **Rates need 10 cases** (`MIN_CASES`) to be coloured or ranked; smaller ones sort last and show muted, always with their count.
- **Names**: show nickname + surname when the nickname is not inside the full name ("Ozzy Lusth", "Boston Rob Mariano", "Coach Wade").

## Checked against outside sources (all opened 2026-12-01; URLs are in the test file)
Career and single-season individual immunity wins, votes against (career and season), days played, idols found, votes blocked, votes for the boot, Cagayan and Borneo box-score lines for Tony, Spencer, Hatch, Kelly and Rudy, J.T.'s perfect game and Earl's unanimous win, Redemption Island duels, times voted out, sit-outs.

## Where the dataset and TDT differ (not bugs; the page follows the dataset unless noted)
- TDT career totals for Cirie, Parvati, Sandra, Russell and Tony include Australian Survivor. This site is US only (Cirie 144 days here, 159 there; Parvati 4 individual immunities here, 6 there; Russell 5 idols found here, 6 there).
- TDT's "TCA" counts only tribals where a ballot was cast (our `cvN`). Our "Tribals" also counts tribals attended without a vote, so Tony S28 is 10 here and 9 there.
- Duels: Matt Elrod 10 here = TDT "wins + non-losses" 10 (TDT outright wins: 7).
- Idols found: Natalie Anderson 4 here, 3 on TDT (one was bought on the Edge). Rick Devens' season 50 idol was "given by Mr Beast" and counts here.
- Idols played: Rick Devens 4 here, 5 on TDT. Not resolved.
- Times voted out: Cirie 4 here; TDT says 6 (adds an Australian season and her season 34 exit, which the dataset calls "Eliminated").
- Boston Rob's All-Stars episode 15 immunity row has the note "Won a new car"; the total of 9 still matches TDT.

## Season 51
Hidden everywhere by Tim's rule. `raw()` in `scripts/lib.mjs` already drops it; nothing here special-cases it. The no-spoilers test in `tests/core.test.mjs` scans these data files too.

## Not built (ideas)
- Filters and sort in the URL, so a filtered list can be shared. Today they live in memory and survive Back.
- "Voted with the majority" and blindside counts (need a careful definition first).
- Per-player charts (confessionals by episode, votes over time). The episode strip covers the basics.
- Comparing two players side by side.
- Other countries' versions (the dataset has them; the site is US only).
