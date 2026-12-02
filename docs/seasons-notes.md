# Seasons pages: notes for the next Claude

Pages: `#/seasons` (`js/pages/seasons.js`: List / Over time / Eras) and `#/season/<vs>` (`js/pages/season.js`).
Data: `node scripts/derive-seasons.mjs` writes `data/seasons.json` (one row per season + era totals) and
`data/seasons/US01..US50.json` (one file per season, about 9 KB each). Styles: `css/seasons.css` (all `sz-` classes,
loaded by the page module). Tests: `tests/seasons.test.mjs` (10 tests).

Scope: US seasons 1-50. The derive script only publishes seasons that have a winner, on top of the shared
no-spoiler filter in `scripts/lib.mjs`. Season 50 has no "next" link; an unknown code shows "Season not found".

## Definitions (and where they come from)

Column meanings were checked against the survivoR documentation
(https://raw.githubusercontent.com/doehm/survivoR/master/R/datasets.R, read 2026-12-01).

| Shown | Definition | Source table |
|---|---|---|
| Final vote | Jury ballots per finalist, winner first, e.g. 9-4-0. Equals `season_summary.final_vote` for all 50 seasons (tested). | `jury_votes` |
| Days | Highest `day` any castaway reached. | `castaways` |
| Viewers (premiere, finale) | First episode and the episode flagged as finale, in millions. | `episodes` |
| Viewers (average) | Mean of all episodes except reunions and recaps. Equals `season_summary.viewers_mean` for all 50 seasons (tested). | `episodes` |
| IMDb | Mean of the episodes' `imdb_rating`. | `episodes` |
| Votes against | Ballots naming the castaway that counted, revotes included. "+n" = ballots cancelled (`nullified`, docs: "nullified by a hidden immunity idol"). Rows with no `vote_id` are events (fire, rock draw, lost vote) and are not ballots. | `vote_history` |
| Imm | Sum of `won_individual_immunity` (docs: "1 if the player won individual immunity"). | `challenge_results` |
| Conf | Sum of `confessional_count` over the season. | `confessionals` |
| Idols played | `advantage_movement.event == "Played"` where the advantage type contains "Idol" and is not an idol nullifier. Join on season + `advantage_id` (ids restart each season). | `advantage_movement`, `advantage_details` |
| Other advantages | Every other "Played" row. | same |
| Returning player | Same `castaway_id` appears in an earlier US season. The "↻n" marker is the number of earlier seasons. | `castaways` |
| Quits | Final `result` contains "Quit" or "Withdrew" (17 people; includes Jonny Fairplay S16 and Sean S45, who asked to be voted out). "Quit EoE" (Keith, Wendy, Sandra: left the Edge of Extinction after being voted out) is not counted. Dan's ejection (S39) is neither. | `castaways` |
| Medevacs | Final `result` is "Medically evacuated" (21 people). | `castaways` |
| Tribe map | One cell per castaway per episode from `tribe_mapping` (docs: `day` is "the day of the tribal council"). × = left that episode, ↩ = came back, hatched = Redemption Island, Edge of Extinction or the Outcasts. | `tribe_mapping`, `boot_order` |

Leaving and returning (seasons 7, 22, 23, 27, 38, 40): the boot table has one row per person at their final place. The
"Left" cell adds "out ep 3 → back ep 13" for every earlier exit, from the extra `boot_order` rows. Day is the day they
were voted out, because `castaways.day` for Edge of Extinction quitters is their vote-out day, not the day they left
the Edge. Return episodes are exact; return days are not shown, because `tribe_mapping.day` is the next tribal council.

Eras: Classic 1-8, Golden age 9-20, Middle 21-40, New era 41-50. Cut-offs follow TVLine's list
(https://www.tvline.com/2035397/survivor-eras-ranked/: Classic 1-8, Golden Age 9-20, Dark 21-26, Re-Renaissance 27-32,
Theme 33-40, New Era 41+). Its three 21-40 eras are merged so no era has fewer than 8 seasons and rates are not
drawn from 6 seasons. "Middle" is our name, not TVLine's. Inside Survivor has a nine-era split
(https://insidesurvivor.com/the-different-eras-of-survivor-42297); not used, the eras are too short to compare.

## Checked against outside sources (all in `tests/seasons.test.mjs`)

| Fact | Source |
|---|---|
| Borneo: Richard Hatch 4-3 over Kelly; 16 players; 39 days; finale 51.7M; full boot order; who voted for whom | https://en.wikipedia.org/wiki/Survivor:_Borneo |
| Australian Outback: 42 days; Tina 4-3; Colby 5 individual immunities; Skupin evacuated day 17; premiere 45.37M, finale 36.35M | https://en.wikipedia.org/wiki/Survivor:_The_Australian_Outback |
| Cagayan: Tony 8-1 over Woo, only Tasha voted Woo; 18 players; 3 starting tribes; Lindsey quit | https://en.wikipedia.org/wiki/Survivor:_Cagayan |
| Edge of Extinction: Chris 9-4-0; voted out day 8, back in the finale; Rick out day 11, back at the merge; 18 players, 4 returnees; 13 jurors | https://en.wikipedia.org/wiki/Survivor:_Edge_of_Extinction |
| Winners at War: Tony 12-4-0; 20 returnees; 39 days; Natalie out day 2, back for the finale; Tyson out day 11, back at the merge; Sarah lost fire-making; 16 jurors | https://en.wikipedia.org/wiki/Survivor:_Winners_at_War |
| Season 41 is the first 26-day season (1-40 are 39 days, season 2 is 42); Erika 7-1-0; 18 players | https://en.wikipedia.org/wiki/Survivor_41 |
| Season 50: Aubry Bracco 8-3-0 over Jonathan (3 votes) and Joe (0); 24 returnees; 26 days; sixth all-returnee season; Rizo lost fire-making; finale 2026-05-20 | https://en.wikipedia.org/wiki/Survivor_50:_In_the_Hands_of_the_Fans |
| Era cut-offs 8 / 20 / 40 | https://www.tvline.com/2035397/survivor-eras-ranked/ |

Each test was run once with an expected value broken (season count 51, finale 28.3M, 39 days, Woo's voter, Chris's
day, 10-6-0, cut at season 42, Jonathan third, Golden age to 21, cast size +1): 10 of 10 failed, then restored.

## Where the dataset and a source disagree

| What | Dataset | Source | What the page does |
|---|---|---|---|
| Borneo season average viewers | 26.4M (mean of 13 episodes) | 28.3M (Wikipedia infobox, a Nielsen season average) | Shows the episode mean, labelled "Average". Different definitions, not an error. |
| Season 50 finale viewers | 5.80M | 5.68M (Wikipedia) | Shows the dataset. Not resolved: probably live vs live+same-day. |
| Season 50, Dee's exit day | 14 | 15 (Wikipedia) | Shows the dataset. Not resolved. |
| Australian Outback premiere | 45.37M | 45.37M in Wikipedia's episode table, 43.5M in its lead | Shows 45.37M. |
| Edge of Extinction, Keith and Wendy | days 6 and 16 (voted out) | raised the sail on day 17 (Wikipedia) | Shows the vote-out day; the "?" on Left says so. Result text keeps "Quit EoE". |
| Viewers unit | stored as people (5800000) | survivoR docs say "millions" | The derive script divides by 1e6. |

## Dataset quirks handled in `derive-seasons.mjs`

- `season_summary.ended`, `filming_*`, `rank` and `country` are unreliable (Borneo "ended" 2001-05-03; countries
  like "Islands"). End date = last episode's air date; country = last part of `location`.
  **`data/core.json` still carries the bad `ended`** (shared file, not mine): the seasons pages do not use it.
- `boot_order` has season 50's runner-up labels swapped; `castaways` and `jury_votes` are right (Jonathan got 3 votes).
- Pearl Islands: `tribe_mapping` keeps Lillian and Burton on their old tribes for the episodes after they were voted
  out. The map skips in-game rows that repeat the tribe a person had when they left, until a different row appears.
- Season 49's finale has no viewer number (shown as a dash; no finale point on the chart).
- Season 50's episode 9 is labelled "Ep 8": the script uses the `episode` number, never the label.
- `episodes` and `viewers` are the same table; only `episodes` is read.

## NOT verified

- IMDb ratings, confessional counts, idol plays and ages were not compared with an outside source.
- Only seasons 1, 2, 28, 38, 40, 41 and 50 were checked by hand against Wikipedia; the other 43 rely on the
  internal consistency test.
- Hover "?" bubbles and a real iPhone: checked only in headless WebKit at 393 px and at 1440 / 1280 px.
- At about 1100 px wide the boot and episode tables scroll sideways inside their panels (measured 512 px of room
  for up to 616 px of table). On a phone the boot table also scrolls sideways for Votes, Imm, Conf and Jury.

## Ideas not built

- Era bands drawn behind the Over time charts; TVLine's six-era split as an option.
- A per-episode rating line on the season page.
- Idols found (not just played) per season.
