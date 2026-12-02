# Subjective traits — plan

> **Tim asked (2026-12-01):** "once you're done with the objective measurements, start going for subjective measurements, like strength, cooperation, gossip, etc. Also track things like these measurements over time, chance of survival based on each of these things, track data on the winners, etc."
> Also: "don't include any data on season 51", "Adjust the model depending on the task, but feel generally free to use fabel 5.2", "go ahead and deploy a lot more agents, I think we can handel a lot more."
> **Instruction:** build (first message: "Just do whatever you recommend now on the first pass and then let me know when you're done").

**Status:** BUILT and live 2026-12-01 (ratings ffbcfc5, Traits page 8bbf0b5, panels 4e2c2bf) · rubric frozen at version 1 · the text below "BUILT" is the plan as written; where it says 1–10 or "confidence", the "Changed after review" list is what was built

## BUILT 2026-12-01
- Shipped: `data/traits*.json`, `scripts/derive-traits.mjs` → `data/traits-analysis.json`, `#/traits` (Survival, Winners, Over time, How it was rated), rated panels on player and season pages (`js/traits-widget.js`). Findings and choices: `docs/traits-notes.md`, `docs/traits-widget-notes.md`.
- **Packets have three text sources**, not one: each castaway's own wiki account (with `{{Main|Name/Season}}` sub-pages for famous players), Wikipedia's short summary of every episode, and the Survivor Wiki episode "Story" (confessional quotes kept as quotes). Recent seasons (43–50) have almost no castaway accounts, so they lean on episode text. Six seasons have no Wikipedia summaries (US03, US04, US14, US25, US36, US47). 917 castaway-seasons; 3 "thin"; Penny Ramsey (US0074) has no wiki page.
- **Pilot (US03, US28, US45; 52 castaway-seasons; reader A = Fable, reader B = Opus):** within-season agreement (Spearman) strategy 0.88, strength 0.87, likability 0.85, work ethic 0.84, deception 0.83, leadership 0.83, composure 0.83, conflict 0.76, cooperation 0.74, gossip 0.70, loyalty 0.69, boldness 0.59. Average gap 0.2–0.55 points. No castaway needed a third read. Largest reader offset on the anchors 0.2 points. Strongest trait overlap: cooperation~likability 0.63 (below the 0.8 merge line), so all twelve traits stay.
- **Both readers silent** (trait dropped for that castaway): work ethic 58%, gossip 46%, leadership 38%, boldness 29%; strategy 2%. Expected: the texts rarely describe camp work or gossip. The page must show how many castaways each trait covers.
- Where the plan was wrong: "9,000 characters per castaway" from one source was far too thin for seasons 43–50; a reader packet is now 100–240 KB.
- **Full run (2026-12-01 evening):** 105 rating files (50 seasons × A and B, plus 5 hindsight reads), 917 castaway-seasons, 0 disputed (no third reads needed), largest reader offset 0.33. Within-season agreement: work ethic 0.93, strength 0.88, likability 0.87, strategy 0.86, leadership 0.84, cooperation 0.83, conflict 0.82, loyalty 0.81, composure 0.81, deception 0.80, boldness 0.76, gossip 0.68. Hindsight: strategy from the first third tracks finish at 0.37 vs 0.54 from full text (part of the strategy link is hindsight); loyalty's early-vs-full agreement only 0.56.
- **Hand check (15 castaway-seasons, 180 judgements, Fable checker, report in the cache `handcheck.md`):** 174 supported, 5 off by one, 0 clearly wrong, 1 invented (Trish US07 loyalty, both readers defaulted to 3). No memory leak, no results-driven strategy scores, gossip only for leaks to outsiders. Evidence flag 2 is sometimes inflated (one incident told in both an episode's story and its summary).
- NOT verified: that readers really ignored what they remember of the show (the rule is in the prompt; agreement this high on famous seasons could partly be shared memory). The hindsight read (five seasons, first third only) and the obscure-castaway hand check are the planned tests.

## Changed after review (2026-12-01, plan-reviewer; these overrule the text below where they differ)
- **Pilot first:** three seasons (US03, US28, US45), both readers, measure nulls and agreement, fix the rubric, then freeze it and run the rest.
- **Scale is 1–5** with a written anchor at 1, 3 and 5 for each trait (`scripts/traits/rubric.mjs`), and a per-trait **evidence flag** (one incident / repeated) instead of one confidence number. No evidence → no score. A trait counts only if both readers found evidence.
- **Packet text only:** readers are told not to use what they remember, and to score behaviour, not results. Gossip = leaking or spreading beyond one's own alliance; strategy = planning activity whether or not it worked; likability = how others are described treating them, not jury votes.
- **Cast order shuffled** per reader (id order is boot order in early seasons). **Long accounts keep head + tail** (7,000 + 5,000 characters) so the endgame isn't cut.
- **Season 51 can't leak:** a returnee whose season section can't be isolated gets no text (not the whole page); hidden-season headers and sentences are dropped; the validator rejects notes that mention 51.
- **Same six anchor accounts in every packet** (Hatch, Sonja, Rupert, Cirie, Ozzy, Russell Hantz), so each reader's lean can be measured and removed. This is what makes across-season charts meaningful.
- **Hindsight is measured:** on five seasons a third reader scores only the first third of each account; the difference from the full-account scores, and how much less the early scores track the finish, is published.
- **Write-up length is a confounder** (early boots have short accounts): length is stored per castaway-season and every survival finding is shown with it controlled for.
- **Third read** (a 3-point gap, or three 2-point gaps): the whole castaway is re-read blind and the median used.
- **Statistics:** within-season percentile (terciles for display only); the null comes from shuffling scores within a season; one pre-chosen outcome per trait (finish percentile) with 10% false-discovery control, everything else labelled exploratory; winners vs the finalists they beat by a within-final rank test. Agreement = within-season Spearman, split by long/short accounts.
- **Proxies are a "sanity check"**, not a lie-detector (the write-ups mention challenge wins).
- **Cut for now:** the all-traits logistic model, winner clusters, "most similar players".
- **Within the game:** readers may flag traits that clearly changed after the merge (`shift`), kept only when both readers agree. No full early/late double rating.
- **Readers' one-line notes are NOT published** (AI-written remarks about named real people); numbers only. Ratings are worded as behaviour on the show.

## Decided by Tim
- 2026-12-01 · Subjective measurements come after the objective ones; examples "strength, cooperation, gossip".
- 2026-12-01 · Season 51 hidden completely. Many agents. Model per task, Fable where better.

## The answer (one sentence)
Have two independent AI readers score every castaway-season (US 1–50, about 944 of them) from 1 to 10 on twelve traits by reading that castaway's Survivor Wiki season write-up, publish how well the two readers agree, and build survival, over-time and winner analyses on the averaged scores, always labelled **rated** (opinion) next to the **measured** numbers.

## Blockers / deciding constraint
- **Nobody measures gossip.** No dataset has it; the only source at this scale is a reader's judgment of written accounts. So the method is a rating, and its honesty depends on (1) a fixed rubric, (2) two independent readers and a published agreement score, (3) a check against measured numbers where one exists.
- **Hindsight:** the write-ups (and the readers) know who won. A reader may score winners as more strategic because they won. This cannot be removed, only reduced (rubric: rate behaviour, not result) and disclosed behind the "?".

## What the evidence says
- The Survivor Wiki API returns each castaway's page as text by script (200 OK, Richard Hatch 36,755 chars, sections `==Profile==`, `==Survivor==` → `===Borneo===`, `===All-Stars===`) · *measured 2026-12-01*.
- survivoR has no personality or trait columns for castaways (`castaway_details`: gender, race flags, occupation, collar) · *measured*. Its `castaway_scores` are a model of measured outcomes (votes, challenges), not traits · *documented in its README*.
- Early boots have short write-ups, so their ratings will be thin · *reasoned; measured per season by the packet script ("thin" count)*.

## What exists today
Objective tabs (Players, Challenges, Votes, Seasons, Patterns) are being built by five builders. `scripts/traits/fetch-wiki.mjs` builds one reading packet per season (prose of each castaway's section for that season, tables and markup stripped, 9,000 characters per castaway at most, plus the pre-season profile for first-timers) into a cache outside the repo.

## The twelve traits (names are Tim's to change)
Score 1–10 against **all Survivor castaways ever** (5–6 = ordinary castaway; 1–2 and 9–10 are rare). `null` when the write-up gives no evidence.
| Key | Trait | What a high score means |
|---|---|---|
| strength | Strength | Physical power and athletic ability shown at camp and in challenges |
| cooperation | Cooperation | Works with the group: shares, compromises, goes along with tribe plans |
| gossip | Gossip | Talks about others behind their backs; passes on or leaks information |
| strategy | Strategy | Plans ahead, reads the game, shapes who goes home |
| loyalty | Loyalty | Keeps their word; sticks with allies even when it costs them |
| deception | Deception | Lies, misleads, fakes, betrays |
| likability | Likability | Tribemates enjoy and trust them as a person |
| conflict | Conflict | Argues, confronts, gets into fights |
| leadership | Leadership | Takes charge; others follow their direction |
| workEthic | Work ethic | Camp work: fire, food, shelter; provider |
| boldness | Boldness | Takes risks and makes big moves rather than playing safe |
| composure | Composure | Stays calm and steady under stress, hunger and paranoia |

Per castaway-season each reader also gives `confidence` 1–3 (how much evidence the write-up had) and one note of 20 words or fewer in their own words (no quotes from the wiki).

## Options
| Option | What it is | Cost | How it fails |
|---|---|---|---|
| A. Two AI readers per season + agreement score | 100 reading agents (reader A = Fable, reader B = Opus, so they are different "people"), a third read when they differ by 4+, average | Large token use, $0 | Hindsight; shared wiki bias; thin early boots |
| B. Proxies only | Call "strength" = strength-challenge results, "cooperation" = voting with the majority | Small | Not what he asked ("subjective"); no gossip at all |
| C. One AI reader from memory, no reading | Model's own knowledge of each castaway | Small | Invents ratings for the 500+ castaways it barely knows |

## Recommendation (ranked)
1. Build **A**, and use **B's proxies as the lie-detector**: where a trait has a measured cousin, show the correlation (strength ↔ individual challenge win rate; cooperation ↔ share of votes with the majority; strategy ↔ voted for the person who left; loyalty ↔ how consistently they voted with the same people; likability ↔ jury votes among finalists; conflict ↔ votes received). A trait whose two readers agree below r = 0.5 is shown greyed with "readers disagree" and left out of the headline findings.
2. Never C.

## What gets built on the ratings
- **Reliability** (first, it gates the rest): per trait, reader A vs reader B correlation and average gap; share needing a third read; proxy correlations.
- **Chance of survival by trait:** castaways split into low / middle / high **within their own season** (you're voted out relative to your castmates). For each trait: a survival curve over the game (share still in after each boot, game length scaled 0–100%), and the chance of making the merge, the jury, Final Tribal, and winning; then early game vs late game separately (does strength protect before the merge and hurt after?). Intervals by resampling whole seasons. One all-traits-together model (logistic, standardised) for "made the merge" and "won, given reached the final", shown as "per step up" odds with intervals; skipped if unstable.
- **Over time** (reading taken: across seasons, and across a returning player's appearances; not episode by episode, the write-ups can't support that): season average and winner's score per trait for seasons 1–50, era averages, spread within casts; how returnees' ratings change from first to later appearances.
- **Winners:** every winner's twelve-trait profile, winner minus their season's average, what separates winners from the finalists they beat, most typical and most unusual winner, groups of similar winners (described by their top traits, no invented nicknames).
- **Players and seasons:** trait bars on each player page (per appearance, with confidence), "most similar players", a cast trait grid on each season page, trait leaderboards.
- Where: a **Traits** section reached from the Patterns tab (route `#/traits`, Patterns stays highlighted); no sixth tab.

## Deliberately NOT planned
- ~~Episode-by-episode trait ratings~~ · write-ups don't carry that detail reliably.
- ~~Publishing wiki text~~ · only our own numbers and short notes are stored (wiki is CC BY-SA; we credit it as the reading source).
- ~~Fan polls / Reddit rankings as a source~~ · patchy coverage, popularity not behaviour.
- ~~Nicknamed archetypes~~ · wording is Tim's.

## How this could be wrong
- Readers just restate the outcome (hindsight) → look at whether traits with a measured cousin correlate with the cousin (not only with placement), and at reader agreement on pre-merge boots; say so on the page if the signal is only outcome.
- The two readers agree because both lean on the same wiki author → cannot be disproved with one text source; disclosed.
- Scores drift between seasons (different agents) → all analyses use within-season rank; raw scores only for display; era charts carry a "?" about drift.
- Thin write-ups → `confidence` 1 rows are shown but left out of survival and winner analyses when that changes the answer (both versions computed, difference reported).

## Phases (each ships on its own)
1. **Ratings:** packets → 100 reader agents → `scripts/traits/merge-ratings.mjs` → `data/traits.json` + reliability numbers. Done when every castaway-season has two valid ratings, the validator passes, and a hand check of ~15 famous castaways reads as sensible.
2. **Analysis:** `scripts/derive-traits.mjs` (+ tests seen failing first) → `data/traits-*.json`.
3. **Pages:** `#/traits`, player and season widgets; 393 px and laptop screenshots.

## Questions for Tim
a. Are these the twelve traits you want (add, drop, rename)? · recommended: start with these (assumed; Tim to confirm)
b. OK that the scores are an AI reader's opinion of wiki write-ups, shown as "rated"? · recommended: yes, there is no measured source (assumed; Tim to confirm)

## Sources
- https://survivor.fandom.com (castaway pages via `api.php`)
- https://github.com/doehm/survivoR
