# Votes tab: definitions, checks and open questions

Written for the next Claude. Page: `js/pages/votes.js` + `css/votes.css`. Data: `node scripts/derive-votes.mjs`
writes `data/votes.json` (about 116 KB) and `data/votes-pairs.json` (about 27 KB, loaded only by the Together section).
Tests: `tests/votes.test.mjs` (in `run-all`), `tests/votes.browser.mjs` (by hand, needs the local server).
Covers US seasons 1–50 only (the shared `raw()` hides anything later).

## How survivoR's `vote_history` is read
- One Tribal Council = `(version_season, order)`. 757 of them. `sog_id` is not the same thing as `order` in a few seasons.
- One row = one person at one round of one tribal. `vote_order` 1 is the first vote; 2+ are revotes and tiebreakers.
- `voted_out_id` is always the person who finally left (the docs say "tie" appears there; it does not).
- `nullified` = the vote was cancelled by an idol or a safe Shot in the Dark.
- `vote_event` marks rows that are not a normal vote (fire challenge, rock draw, countback, lost vote, Shot in the Dark,
  "Removed from tribal" for exiled or kidnapped players). Extra or stolen votes are extra rows for the same voter.
- The script throws if a tribal's boot cannot be explained by its votes, or if the `tie` flag disagrees with the count.

## Definitions (chosen to match True Dork Times box scores where they define the same thing)
| Stat | Definition |
|---|---|
| Tribal attended | Has a row at that tribal that is not "Removed from tribal". Voting is not required. |
| Survived ("trials passed") | Attended and was not the person who left. |
| Votes against | First-round votes only. Revotes are not counted again. Idol-cancelled votes are shown separately ("Cancelled"). |
| Voted for the person who left ("Right") | Any first-round vote of theirs named the person who left. "Wrong" = voted, and did not. |
| Best voting rate | Right / tribals they voted at. Minimum 20 votes (career) or 8 (one season). |
| Unanimous | One round, no cancelled votes, and everyone except the person leaving voted for them (two or more such votes). |
| Tie | The first vote tied for the top name, or (5 times) idols cancelled every vote. |
| Winning margin | Top name's counted votes minus the next name's, on the first vote. |
| Tribal kinds | 723 with a written vote; 15 "final three" tribals with no vote; 16 final-four fire-making; 1 fire with no vote (Palau); 1 decision without a written vote (Game Changers, Varner); 1 quit at tribal (season 45). |
| Idol found | One per idol, credited to the first finder. Two-part idols and halves count once. Assembled idols are not new finds. |
| Idol played | Every "Played" event of an idol (or of an amulet that had become an idol). |
| Play "saved someone" | survivoR `success == Yes` and at least one vote cancelled: the protected player had the most votes without it. |
| Voted out holding something | The advantage's last event is "Voted out with advantage". One row per player on the page. |
| Votes not cast | A player sat at tribal with no vote. One per player per tribal, grouped by cause from `vote_event`. |
| Stage | Before the merge / merge to final 7 / final 6 to 4, by players left in the game. |
| The boot "voted alone" | Nobody else wrote the name they wrote on the first vote. |
| First boot | Person voted out at the season's first tribal. "Oldest in tribe" compares with their starting tribe. |
| Merge boot | Person voted out at the first tribal with a merged tribe status. |
| Voting together | Tribals where both cast a first-round vote; "same" = they wrote the same name. Season lists need 6 shared tribals, career pairs 10 across 2+ seasons, "never split" 9. |
| Jury share / margin | From `jury_votes`. Finalists listed winner first. |
| Least-targeted finalist | Compares counted votes against each finalist over the whole season. |
| Voted for who voted them out | For each juror–finalist pair: did the finalist vote for the juror at the tribal that sent them out (finalist must have voted that night), and did the juror then vote for that finalist. |

## Fixes applied to the raw data
- Heroes vs. Villains, tribal 7 (James voted out): Amanda's vote for James is missing in survivoR. Added, with ids looked
  up by name. Wikipedia's voting table has James out 5–1.
- Island of the Idols final five: the votes for Janet are flagged `nullified` because her idol was hit by the idol
  nullifier. They are treated as counted, and her idol play is recorded as 0 votes cancelled.
- Game Changers (Varner): recorded as votes, but it was a spoken decision. Treated as no written vote.
- Ghost Island jury: 5–5 tie, the third finalist cast the deciding vote. Shown as 6-5-0 with a `tiebreak` flag, so
  `jurors` is 11 there.
- One season-47 idol was played jointly by three people. It counts in the totals but on no player's own tally.

## Checked against outside sources (each is an assertion in `tests/votes.test.mjs`)
- True Dork Times career votes against: Ozzy 41, Andrea 36, Ciera 32, Aubry 27.
- True Dork Times single-season votes against: Laura Morett 19, Phillip 17, Ozzy 17.
- True Dork Times: Russell Hantz and Natalie White voted for the boot 14 of 14 in Samoa.
- True Dork Times: most career votes on the wrong side, Keith Nale 14 and Ozzy 14; Eddie Fox 9 of 11 in Caramoan.
- True Dork Times + Wikipedia: Kelley Wentworth cancelled 9 votes in Cambodia; Kaleb's Shot in the Dark cancelled 11;
  7 votes against Karishma cancelled in Island of the Idols.
- True Dork Times: Rick Devens found 4 idols in Edge of Extinction.
- Wikipedia: Parvati's idol for Jerri cancelled 5 votes in Heroes vs. Villains.
- Wikipedia: final votes Aubry 8-3-0 (season 50), Jeremy 10-0-0, Adam 10-0-0.
- Wikipedia: Jessica Lewis left on a rock draw after a 5-5 tie (Millennials vs. Gen X, day 30).
- Yahoo: Jem, Hunter, Tiffany and Venus were all voted out with idols in season 46.
- Screenrant: winners' total votes against, Ben 11, Aras 9, Chris Underwood 9, Boston Rob 7.

Each of the 48 expected values in those tests was broken in turn (2026-12-01) and the run failed every time.

## Where the dataset and a source disagree
- **Karishma, season 39:** True Dork Times has 14 counted votes against; this data gives 15 (plus 7 cancelled). Not resolved.
- **Malcolm, season 26:** True Dork Times credits him with 3 idol plays; here his career total is 2 (survivoR credits a
  play to whoever its `castaway_id` names, which is probably the person he handed an idol to). Not traced further.
- **Ozzy, times voted out:** True Dork Times says 5 in his career; this data counts 6. Not traced.
- **Winners never voted against:** Screenrant lists Ethan, Sandra, J.T., Cochran and Nick. This data also finds zero for
  Tina, Brian, Tom, Natalie Anderson, Tony and Gabler. Screenrant also has Natalie White at 8; this data has 5.
  Screenrant's list looks incomplete rather than differently defined, but it was not checked vote by vote.
- **Season 49, day 19 idol play:** `advantage_movement` says 1 vote cancelled; `vote_history` shows none. The page uses
  the `advantage_movement` figure. Printed every time the script runs.
- **Cambodia, Kimmi's exit:** shown as settled by "Revote". Wikipedia describes a tied revote and then an agreement.
- **Journeys:** the `journeys` table (89 trips, 23 flagged `lost_vote`) and `vote_history` (22 tribal seats without a vote
  because of a journey) do not line up player by player. The page shows only the `vote_history` count; the `journeys`
  numbers are still in `votes.json` but unused.

## NOT verified
- The full lists (ties, fire-making, final votes, idol finds per season) were spot-checked, not compared row by row.
- "Voted out holding something" beyond season 46.
- The jury questions ("voted for who voted them out", "least-targeted finalist") have no outside source to compare with.
- Tested in Safari's engine at iPhone 15 size and at 1280 px; not on a real iPhone.

## Page notes
- Route `#/votes/<section>/<arg>`: sections `tribal` (arg `season` for one-season leaderboards), `idols`, `shape`,
  `together` (arg = season, e.g. `US38`), `jury`.
- Back restores the scroll position from `history.state.votesY` (saved 150 ms after scrolling stops and on any link tap).
  A fresh visit starts at the top.
- The page has its own small line chart and bar rows (`chart`, `bars` in `votes.js`): the shared `barChart` scales its
  text down on a phone and has no room for a count plus a share; the shared `lineChart` has no legend or named ticks.
- Laptop grid is `minmax(360px, 1fr)` (two panels across at 1280 px, three at 1440) so four-column tables fit.
- Display names: the nickname viewers know plus the rest of the full name ("Ozzy Lusth", "Boston Rob Mariano").

## Ideas not built
- A per-tribal browser (every vote of every tribal council).
- Per-player "who voted for me most" and "who I voted with" on the player page.
- Idol outcome by who it was played for (self or ally), and by stage of the game.
- Jury vote by original tribe or by time spent together.
