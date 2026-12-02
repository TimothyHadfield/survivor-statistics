# Survivor Statistics — progress (handoff for Claude)

## START HERE
_Last updated 2026-12-01 ~19:45. For Claude only; Tim doesn't read this. Catch-up authorizes nothing: only "Authorized next steps" below is approved work._
1. Read this file. 2. Read `direction.md` (overrules everything). 3. Skim the last 3 entries of `chat.md`. 4. For the traits work: `docs/traits-plan.md` (status banner + BUILT section).

## Goal right now
Wave 1 (measured numbers) is live on every tab. Wave 2 (rated traits: "strength, cooperation, gossip, etc.", over time, survival by trait, winners) is mid-build: ratings for all 50 seasons are being produced, then the Traits page and the trait panels on player and season pages.

## Status
| Area | State | Notes |
|---|---|---|
| Shell (tabs, router, sub-nav, ui.js, core.json) | live | manager's files |
| Players + player page | live (fdbd1ec) | `docs/players-notes.md` |
| Challenges | live (3fa3e3e) | 6 survivoR errors corrected in its derive script |
| Votes | live (629084f) | builder's report not yet read by the manager |
| Seasons + season page | live (0bd38f5) | |
| Patterns (Winners sub-tab) | live (bdafc00) | strict p<0.01 line |
| Tribes (Patterns sub-tab) | live (07ba642) | |
| Cast (Patterns sub-tab) | live (2dd102a) | uses the dataset's race/LGBT flags as groupings |
| Trait ratings | pilot done (3 seasons), rubric v1 frozen, **full run in progress** | see "Trait pipeline" below |
| Traits page (`#/traits`) | builder `traits` running | worktree `wt/survivor-traits`, port 8108 |
| Trait panels on player/season pages | builder `traitcards` running | worktree `wt/survivor-traitcards`, port 8109; new `js/traits-widget.js` |

## Trait pipeline (how to finish or redo it)
Cache (outside the repo, not published): `C:/Users/timha/AppData/Local/Temp/claude/survivor-wiki/` (`pages/`, `subpages/`, `episodes/`, `packets/`, `ratings/`, `tools/`, `RUBRIC.md`, `chars.json`). If the cache is gone: `node scripts/traits/fetch-wiki.mjs`, `fetch-episodes.mjs`, `build-packets.mjs` rebuild packets (ratings would have to be redone; the merged results are safe in `data/traits*.json`).
1. Readers: one agent per season per reader (A = Fable, B = Opus; H = first-third-only read on US05/15/25/35/44) writes `ratings/<vs>-<reader>.json` and validates with `tools/check-rating.mjs`. Run as a Workflow (script saved under this chat's `workflows/scripts/survivor-trait-full-*.js`; it takes `args.jobs = [[vs, reader, packetLines], …]`).
2. `node scripts/traits/merge-ratings.mjs --dry` (report) → `--make-third` writes `packets/<vs>-C.json|.md` for disputed castaways (a 3-point gap or three 2-point gaps) → C readers → `node scripts/traits/merge-ratings.mjs` writes `data/traits.json`, `traits-raw.json`, `traits-reliability.json`.
3. Hand-check ~15 obscure castaways against their packets. Then tell the two builders the full data is on main.
- **Never re-run `build-packets.mjs` while readers are working** (it rewrites the packets).

## Authorized next steps
- 2026-12-01 · Tim: build the whole first pass "pretty extensively", with many agents, then report ("let me know when you're done").
- 2026-12-01 · Tim: then the subjective measurements, over time, chance of survival by each, data on winners. Many more agents allowed. Model per task, Fable where better.
- Still owed before the final report: finish ratings + third reads + merge; traits builders' full-data check; shared-file loose ends (below); version bump; 393 px and laptop screenshots of every tab; `/checkpoint`.

## Standing instructions (Tim's words)
- "Just do whatever you recommend now on the first pass and then let me know when you're done."
- **NO SPOILERS:** "don't include any data on season 51, because it's currently going and we don't want spoilers." Season 51 appears nowhere (site, `data/`, raw copies, labels), and nothing about it is ever said to Tim in chat.
- "Adjust the model depending on the task, but feel generally free to use fabel 5.2 if you think the result is better." · "go ahead and deploy a lot more agents, I think we can handel a lot more."

## Traps / rules that bite
- One page = one builder's files: `js/pages/<page>.js`, `css/<page>.css`, `scripts/derive-<page>.mjs`, `data/<page>*.json`, `tests/<page>*.mjs`, `docs/<page>-notes.md`. Shared files (`index.html`, `js/app.js`, `js/ui.js`, `css/style.css`, `scripts/lib.mjs`, `derive-core.mjs`, `derive-all.mjs`, `tests/run-all.mjs`) belong to the manager. Builder briefs: `wt/_survivor_brief.md` and `wt/_survivor_traits_brief.md` (in `C:/Users/timha/AppData/Local/Temp/claude/wt/`).
- Season 51 is stripped by `scripts/lib.mjs` (`HIDDEN_SEASONS`, `LAST_VISIBLE_US_ID = 751`) and `fetch-data.mjs`; `tests/core.test.mjs` scans all of `data/`. When season 51 has finished and Tim says so: remove it from `HIDDEN_SEASONS`, raise the id limit, re-fetch. (The very first commit in git history still contains season-51 rows; history was not rewritten.)
- survivoR quirks: `castaway_details` has no `version` column; a returning player keeps one `castaway_id`; `season_summary.ended` is a season off for seasons 1–41 (core uses episode air dates); second-place tribes marked "Lost" in three-tribe challenges; `challenge_id` doesn't link tribals to challenges (join on `sog_id`). Each page's `docs/<page>-notes.md` lists what it corrected.
- Bump `VERSION` in `js/app.js`, `DATA_V` in `js/ui.js` and the `?v=` in `index.html` together on each release (now `2026-12-01.2`; a bump is owed once the traits wave lands).
- PowerShell: a `node --check` chained after other commands reports exit 255 for no reason; run it alone. Never rewrite text files with PS 5.1 Get/Set-Content.
- Removing worktrees prints "Permission denied" for `.git/worktrees/<name>` (OneDrive lock); the worktree is gone anyway.

## Decisions
- 2026-12-01 · Plain HTML/JS on GitHub Pages; data precomputed into `data/*.json` by Node scripts from survivoR's JSON (raw copy in `data/raw/`; the site never loads raw).
- 2026-12-01 · US seasons 1–50 only.
- 2026-12-01 · "Trials passed" read as tribal councils attended and survived.
- 2026-12-01 · Traits: twelve traits, 1–5 with anchors, two independent AI readers, shown as **rated**; readers' notes not published; no bottom-ranked lists of real people; comparisons within a season's cast. Full reasoning in `docs/traits-plan.md`.
- 2026-12-01 · Traits, Tribes and Cast live under the Patterns tab's sub-nav (no sixth tab).

## Questions waiting for Tim (ask in the final report, recommended answer first)
- Trait list and names (twelve chosen) — keep?
- Patterns page calls a finding real only at p<0.01 — keep strict, or use 5%?
- Cast page groups by the dataset's race and LGBT flags — keep?
- Section and era names chosen by builders (wording is his).

## Shared-file loose ends (manager)
- Fixed 2026-12-01: "?" inside a table header sorted instead of opening; native dropdowns white in Safari (`color-scheme: dark`).
- Open: the shell's host-div container broke full-height pages (players page works around it); `phone-view` has no laptop width below 1440.

## NOT verified
- Real iPhone (Playwright WebKit only).
- That trait readers used only the packet text and not what they remember of the show.
- The manager has not yet looked at every tab's screenshots itself (builders did their own).

## Rejected / parked
- All-traits regression model, winner clusters/nicknames, "most similar players" (cut in plan review).
- Per-tribe detail pages, loyalty by individual player, personality type, hometown size (builders' unbuilt ideas).

## Map
- `index.html`, `js/app.js` (routes, sub-nav), `js/ui.js` (helpers), `js/pages/*.js` (one per page)
- `scripts/fetch-data.mjs` → `data/raw/`; `scripts/derive-all.mjs` → `data/*.json`; `scripts/traits/*` (rubric, packets, merge)
- Tests: `node tests/run-all.mjs` (125 passing at ae177ec)
- Live: https://timothyhadfield.github.io/survivor-statistics/ · hosting: GitHub Pages · repo `TimothyHadfield/survivor-statistics`
