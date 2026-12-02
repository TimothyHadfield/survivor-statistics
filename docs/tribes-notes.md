# Tribes page: definitions, checks and data problems

Page `#/tribes` (`js/pages/tribes.js`), data `data/tribes.json`, built by `node scripts/derive-tribes.mjs`.
Seasons 1–50 only. The airing season is hidden by `raw()` in `scripts/lib.mjs` and never reaches this file.

## Definitions (none of these came from Tim; each is a choice)

| Term | What the script does |
| --- | --- |
| Starting tribe | `original_tribe` in `castaways`. 120 tribes over 50 seasons. Palau's two players who were never picked have none. |
| Record | Tribal immunity challenges won–lost **before the first real swap** (or the merge). A tribe "won" if more than half of its rows have `won_tribal_immunity = 1`. A challenge counts only if someone lost. |
| Forfeit | A tribe that won immunity and gave it away still gets the win (Fiji ep 4 Moto, One World ep 4 Manono). |
| Real swap | A stage where 3+ players change tribe, or the number of tribes changes and 2+ players move. Not counted: Pearl Islands Outcasts, Blood vs Water's one-for-one switch, the Cook Islands mutiny. |
| Merge | First stage whose `tribe_status` is `Merged`. In seasons 41–50 the merge-episode ("Mergatory") vote is treated as pre-merge. |
| Made the merge | Was ever in the game on the merged tribe (so Edge of Extinction and Redemption returnees count). |
| Jury column | Jurors plus finalists. On Edge seasons that includes pre-merge boots. |
| Last tribe | The tribe a player was on at the last stage before the merge. |
| Biggest tribe / majority | The one group with the most players on merge day. A tie for biggest = "even merge", left out of majority stats. |
| Later outnumbered | Another single group later has more players left than the merge-day biggest group. |
| Clean sweep | One group loses nobody until every other merged player is gone. |
| Swap minority | At a pre-merge tribal council after a swap: everyone not in the biggest starting-tribe group there. Tied councils and two-tribe joint councils are left out. |
| Loyalty | First-round votes only. Share cast against the voter's own starting tribe, next to the share headcount alone gives: (own-tribe others) / (attendees − 1). |
| Chance / headcount alone | What you would see if every player still in were equally likely. |
| Holds up / About the same | Seasons resampled 2,000 times (seeded). "Holds up" only if the 95% range of the gap excludes zero. |
| Best / worst record tribe | The single best / worst record in a season with 3+ counted challenges. Shared records go in "Tied". |
| First loser | The tribe that lost the season's first counted tribal immunity challenge. |

## Checked against an outside source

All from the season pages on Wikipedia (raw wikitext, episode and contestant tables), read 2026-12-01. Each is a test in `tests/tribes.test.mjs`.

- Palau: Ulong 0–7, Koror 7–0, one Ulong member left. <https://en.wikipedia.org/wiki/Survivor:_Palau>
- Philippines: Matsing 0–4, Kalabaw and Tandang 4–0; swap in episode 5 with 14 left; Denise began on Matsing. <https://en.wikipedia.org/wiki/Survivor:_Philippines>
- Borneo: 3–3 records, 5–5 merge, five Pagong out in a row, Richard from Tagi. <https://en.wikipedia.org/wiki/Survivor:_Borneo>
- Africa: first swap in episode 5 with 12 left; Boran lost the first two challenges, Samburu the next two. <https://en.wikipedia.org/wiki/Survivor:_Africa>
- Cagayan: merge of 11 = Aparri 4 / Solana 4 / Luzon 3 by starting tribe, 6 / 5 by swapped tribe; Tony from Aparri. <https://en.wikipedia.org/wiki/Survivor:_Cagayan>
- Cook Islands: merge of 9 = Rarotonga 5 / Aitutaki 4; the Aitu four outlast all five; Yul began on Puka Puka. <https://en.wikipedia.org/wiki/Survivor:_Cook_Islands>
- Game Changers: swaps in episodes 2 (18 left, to three tribes) and 5 (15 left, to two); merge Mana 7 / Nuku 6. <https://en.wikipedia.org/wiki/Survivor:_Game_Changers>
- Fiji: Moto 5–0, Ravu 0–5, Earl from Ravu. <https://en.wikipedia.org/wiki/Survivor:_Fiji>
- Samoa: Galu 8 / Foa Foa 4 at the merge; all three finalists from Foa Foa. <https://en.wikipedia.org/wiki/Survivor:_Samoa>
- One World: Manono won and gave up immunity in episode 4. <https://en.wikipedia.org/wiki/Survivor:_One_World>
- Survivor 41: Luvu never lost before the merge. <https://en.wikipedia.org/wiki/Survivor_41>
- Pearl Islands: the Outcasts beat both tribes in episode 7, so both take a loss. <https://en.wikipedia.org/wiki/Survivor:_Pearl_Islands>
- Worlds Apart ep 2 (Nagarote lost) and Heroes vs. Healers vs. Hustlers ep 2 (Yawa lost), used for the second-place fix below.

How each test was seen failing: `data/tribes.json` was corrupted four ways (records flipped, merge groups changed, swap list shifted, winners removed) and every test failed under at least one of them; then the file was rebuilt.

## Where the dataset is wrong, and what the script does

1. **Second place marked "Lost".** In three-tribe immunity challenges the dataset marks the second-place tribe as a loser. The script treats a "lost" tribe as safe when it did not go to tribal council or lose a member before the next challenge while another loser did. That changes exactly six results, all confirmed on Wikipedia: Philippines ep 2 and ep 4 (Kalabaw), Cagayan ep 1 both challenges (Aparri, Solana), Worlds Apart ep 2 (Escameca), HvHvH ep 2 (Levu). The list is in `corrections` and pinned by a test.
2. **Game Changers second swap.** `boot_mapping` and `tribe_mapping` put players on the wrong tribes after the second swap. The script rebuilds the two tribes from who voted at the next tribal council (Nuku 8, Mana 7, matching Wikipedia). It throws if that council does not have 8 voters.
3. **Blood vs Water** is labelled "Swapped" from episode 3, but that was a one-for-one switch. Not counted as a swap.
4. **Pearl Islands** "Swapped" = the Outcasts returning; **Cook Islands** "Swapped_2" = the mutiny. Neither is counted as a swap.
5. **`challenge_id` does not link tribal councils to their challenge** reliably (season 48 points at reward challenges). The script joins on `sog_id` instead.
6. **David vs. Goliath challenge 5** is labelled as pre-swap with a mixed set of winners; no tribe has a majority, so it is skipped.
7. **Cagayan challenge 7** (after the swap) has the wrong winner in the dataset. Not used: records stop at the swap.

## Not verified

- Only the seasons listed above were checked by hand. The other seasons' records, swaps and merge splits come straight from the dataset through the rules above.
- The "Mergatory" boundary for seasons 41–50 follows the dataset's labels; not compared with an outside source.
- Themes ("Split by") are a keyword match on the dataset's `tribe_setup` text; a season with no match shows a dash.
- The scatter and the bar chart were looked at in screenshots, not compared number by number.

## Small samples

- Four starting tribes: 2 seasons. Shown, never compared.
- Clean sweeps: 3 (by starting tribe) or 5 (by last tribe). Listed, not a rate.
- "First 4 out, all smaller tribes": 0 of 33 and 2 of 30. Counts only.
