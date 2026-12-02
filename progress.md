# Survivor Statistics — progress (handoff for Claude)

## START HERE
_Last updated 2026-12-01 ~20:30 (checkpoint). For Claude only; Tim doesn't read this. Catch-up authorizes nothing: only "Authorized next steps" below is approved work._
1. Read this file. 2. Read `direction.md` (overrules everything). 3. Skim the last 3 entries of `chat.md`.
- Before touching a page: its `docs/<page>-notes.md` (definitions, what was checked against which source, dataset corrections). Before touching traits: `docs/traits-plan.md` (banner + BUILT) and `docs/traits-notes.md`.

## Goal right now
Both waves Tim asked for on 2026-12-01 are built and live at c531390: the measured numbers (every tab) and the rated traits (Traits page + panels on player and season pages). Nothing is running. Waiting for Tim's reactions to the final report and his answers to the questions below.

## Status (all on `main`, live; version stamp `2026-12-01.3`)
| Area | Commit | Notes |
|---|---|---|
| Shell (5 tabs, router, Patterns sub-nav, ui.js, core.json) | manager | `js/app.js`, `js/ui.js`, `css/style.css`, `scripts/derive-core.mjs` |
| Players + player page | fdbd1ec | 751 players, 5 stat groups; ranks of 751; episode strips |
| Challenges | 3fa3e3e | Records / Types / Who wins / Does it matter / Tribes; 6 survivoR errors corrected |
| Votes | 6c985ea | Tribal / Idols / Shape / Together / Jury; own small chart helpers |
| Seasons + season page | 0bd38f5 | List / Over time / Eras; boot order, tribe map, episodes |
| Patterns → Winners | bdafc00 | 36 findings; a finding is "real" only at p<0.01 |
| Patterns → Tribes | 07ba642 | 120 starting tribes, swaps, loyalty |
| Patterns → Cast | 2dd102a | who gets cast; groups incl. the dataset's race/LGBT flags |
| Trait ratings | ffbcfc5 | 50 seasons × readers A (Fable) and B (Opus) + 5 hindsight reads; 917 castaway-seasons; agreement 0.68 (gossip) to 0.93 (work ethic); 0 third reads needed |
| Patterns → Traits (`#/traits/<survival|winners|time|method>/<trait>`) | 8bbf0b5 | plain and text-volume-controlled links to finish, winners, over time, method |
| Trait panels on player and season pages | 4e2c2bf | `js/traits-widget.js`; 4+ seasons show numbers without bars |
| Small fixes (version `2026-12-01.4`) | 8ed2f6d | S48 merge size 12 (was 11; whole merge episode now counted); shell host div is `display: contents` (pages with `height: 100%` fill `#view`; players workaround removed); Seasons list fills the screen and scrolls in its panel |

Headline rated findings (page words): likability, cooperation, composure "Hold" with text volume controlled; strategy and strength "Shrink"; deception and boldness "Fade"; conflict and leadership go with leaving sooner only when controlled; 43 of 50 winners are in their cast's top third on rated strategy; strategy's early-text scores track finish 0.37 vs 0.54 full text (hindsight, said on the page).

## Trait pipeline (how to redo or extend it)
Cache (outside the repo, not published; a reboot may clear it): `C:/Users/timha/AppData/Local/Temp/claude/survivor-wiki/` (`pages/`, `subpages/`, `episodes/`, `packets/`, `ratings/`, `tools/`, `RUBRIC.md`, `chars.json`, `handcheck.md`). The merged results are safe in `data/traits.json`, `traits-raw.json`, `traits-reliability.json`. If the cache is gone: `node scripts/traits/fetch-wiki.mjs`, `fetch-episodes.mjs`, `build-packets.mjs` rebuild the packets; the per-reader rating files would have to be redone (about 7.5M tokens for 60 reads).
1. Readers: one agent per season per reader writes `ratings/<vs>-<reader>.json`, self-checked with `tools/check-rating.mjs`. Run as a Workflow, 8 at a time (script kept in the originating chat's `workflows/scripts/survivor-trait-full-*.js`; prompt = read RUBRIC.md, read the whole `packets/<vs>-<reader>.md` in chunks, packet text only, write JSON, validate).
2. `node scripts/traits/merge-ratings.mjs --dry` (report) · `--make-third` (C packets for disputed castaways) · no flag (writes the three data files). Then `node scripts/derive-traits.mjs`.
- Never re-run `build-packets.mjs` while readers are working. Rubric is frozen at version 1; changing a definition means re-rating (bump `RUBRIC_VERSION`).

## Authorized next steps
- Nothing specific is authorized beyond what is built. (Tim's two build messages of 2026-12-01 are done.)

## Standing instructions (Tim's words)
- "Just do whatever you recommend now on the first pass and then let me know when you're done." · "Do it pretty extensively on the first pass. Feel free to deploy many agents."
- **NO SPOILERS:** "don't include any data on season 51, because it's currently going and we don't want spoilers." Season 51 appears nowhere (site, `data/`, raw copies, labels), and nothing about it is ever said to Tim in chat.
- "Adjust the model depending on the task, but feel generally free to use fabel 5.2 if you think the result is better." · "go ahead and deploy a lot more agents, I think we can handel a lot more."

## Traps / rules that bite
- One page = one builder's files: `js/pages/<page>.js`, `css/<page>.css`, `scripts/derive-<page>.mjs`, `data/<page>*.json`, `tests/<page>*.mjs`, `docs/<page>-notes.md`. Shared files (`index.html`, `js/app.js`, `js/ui.js`, `css/style.css`, `scripts/lib.mjs`, `derive-core.mjs`, `derive-all.mjs`, `tests/run-all.mjs`) belong to the manager. Builder briefs (reusable): `C:/Users/timha/AppData/Local/Temp/claude/wt/_survivor_brief.md` and `_survivor_traits_brief.md`.
- Season 51 is stripped by `scripts/lib.mjs` (`HIDDEN_SEASONS`, `LAST_VISIBLE_US_ID = 751`) and `fetch-data.mjs`; `tests/core.test.mjs` scans all of `data/`. When season 51 has finished and Tim says so: remove it from `HIDDEN_SEASONS`, raise the id limit, re-fetch, re-derive, and rate it (2 readers). The very first commit in git history still contains season-51 rows; history was not rewritten.
- survivoR quirks: `castaway_details` has no `version` column; a returning player keeps one `castaway_id`; `season_summary.ended` is a season off for seasons 1–41 (core uses episode air dates); second-place tribes marked "Lost" in three-tribe challenges; `challenge_id` doesn't link tribals to challenges (join on `sog_id`); the journeys table disagrees with vote history. Each page's notes list its corrections.
- The shell's host div (`#view > div`) is `display: contents`: a page's `el` draws no box, so put padding/height on the page's own root element; `height: 100%` on that root fills `#view`.
- Bump `VERSION` in `js/app.js`, `DATA_V` in `js/ui.js` and both `?v=` in `index.html` together on each release.
- PowerShell: a `node --check` chained after other commands reports exit 255 for no reason. Never rewrite text files with PS 5.1 Get/Set-Content. `git worktree remove` prints "Permission denied" for `.git/worktrees/<name>` (OneDrive); the worktree is gone anyway.
- A network drop kills workflow agents silently (2026-12-01: run stopped at 45 of 105 files). Recovery: TaskStop the workflow, list missing `ratings/*.json`, relaunch with only those jobs.

## Decisions
- 2026-12-01 · Plain HTML/JS on GitHub Pages; data precomputed into `data/*.json` by Node scripts from survivoR's JSON (raw copy in `data/raw/`; the site never loads raw).
- 2026-12-01 · US seasons 1–50 only.
- 2026-12-01 · "Trials passed" read as tribal councils attended and survived.
- 2026-12-01 · Traits: twelve traits, 1–5 with anchors, two independent AI readers reading wiki accounts + episode summaries, shown as **rated**; readers' notes not published; no bottom-ranked lists of real people; comparisons within a season's cast; every survival link shown plain and with text volume controlled. Reasoning: `docs/traits-plan.md`.
- 2026-12-01 · Traits, Tribes and Cast live under the Patterns tab's sub-nav (no sixth tab).

## Questions waiting for Tim (asked in the final report of 2026-12-01; recommended answer first)
- Trait list and names (the twelve) — keep?
- Patterns → Winners calls a finding real only at p<0.01 — keep strict, or 5%?
- Cast page groups by the dataset's race and LGBT flags — keep?
- Section, verdict and era names chosen by builders (wording is his): each page's notes list them.

## NOT verified
- Real iPhone (Playwright WebKit at 393 px only).
- Trait readers: a 15-castaway hand check found 174 of 180 judgements supported, 1 invented; no human has scored a sample. Evidence flag 2 is sometimes inflated (one incident told twice).
- Whether the text-volume control is too strict; the hindsight flag is a 0.1 gap on five seasons, not a significance test.
- The ▲/▼ after-merge marks on a real player page (only seen with test rows).
- Lists were spot-checked against outside sources (each page's ground-truth tests), not row by row.

## Rejected / parked
- ~~All-traits regression model, winner clusters/nicknames, "most similar players"~~ · 2026-12-01 · cut in plan review.
- Builders' unbuilt ideas (parked, not authorized): per-tribe pages; loyalty by player; per-tribal vote browser; "who voted for me" on player pages; jury vote by original tribe; a per-season traits view; personality type; hometown size.
- Open shared-file loose end: `phone-view` has no laptop width below 1440. (Host-div and Seasons-list loose ends fixed 2026-12-01 at 8ed2f6d.)

## Map
- `index.html`, `js/app.js` (routes, sub-nav), `js/ui.js` (helpers), `js/pages/*.js` (one per page), `js/traits-widget.js`
- `scripts/fetch-data.mjs` → `data/raw/`; `scripts/derive-all.mjs` → `data/*.json`; `scripts/traits/*` (rubric, packets, merge); `scripts/derive-traits.mjs` + `scripts/traits-stats.mjs`
- Tests: `node tests/run-all.mjs` → 156 pass, 0 fail (2026-12-01, at 8ed2f6d)
- Live: https://timothyhadfield.github.io/survivor-statistics/ (served c531390, checked with `live-check.py`) · GitHub Pages, a push redeploys · repo `TimothyHadfield/survivor-statistics`
- Path: `Code Projects/Sports & Predictions/Survivor_Statistics`
