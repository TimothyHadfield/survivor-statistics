# Survivor Statistics — progress (handoff for Claude)

## START HERE
_Last updated 2026-12-01 (kickoff). For Claude only; Tim doesn't read this. Catch-up authorizes nothing: only "Authorized next steps" below is approved work._
1. Read this file. 2. Read `direction.md` (overrules everything). 3. Skim the last 3 entries of `chat.md`.

## Goal right now
First pass, built "pretty extensively": per-castaway numbers first (challenges won, tribals survived, votes, idols, confessionals, jury votes), then patterns (winners, challenges, voting, seasons).

## Status
| Area | State | Notes |
|---|---|---|
| Shell (tabs, router, ui.js helpers, core.json) | built by manager | `js/app.js`, `js/ui.js`, `css/style.css`, `scripts/derive-core.mjs` |
| Players + player page | builder `players` | |
| Challenges | builder `challenges` | |
| Votes | builder `votes` | |
| Seasons + season page | builder `seasons` | |
| Patterns | builder `patterns` | |

## Authorized next steps
- 2026-12-01 · Tim: build the whole first pass "pretty extensively", with many agents, then report.

## Standing instructions (Tim's words)
- "Just do whatever you recommend now on the first pass and then let me know when you're done."

## Traps / rules that bite
- One page = one builder's files: `js/pages/<page>.js`, `css/<page>.css`, `scripts/derive-<page>.mjs`, `data/<page>*.json`, `tests/<page>*.mjs`. Shared files (`index.html`, `js/app.js`, `js/ui.js`, `css/style.css`, `scripts/lib.mjs`, `derive-core.mjs`) belong to the manager.
- survivoR quirks: `castaway_details` has no `version` column (ids like US0001 are unique); a player who returns keeps the same `castaway_id`; season 51 is airing and has no winner yet.
- Bump `VERSION` in `js/app.js` and `DATA_V` in `js/ui.js` and the `?v=` in index.html on each release (cache).

## Decisions
- D1 · 2026-12-01 · Plain HTML/JS on GitHub Pages, data precomputed into `data/*.json` by Node scripts from survivoR's JSON (raw copy committed in `data/raw/` for reproducibility; the site never loads raw).
- D2 · 2026-12-01 · US version only on the first pass.
- D3 · 2026-12-01 · "Trials passed" read as tribal councils attended and survived.

## NOT verified
- Real iPhone.

## Rejected / parked
- (none)

## Map
- `index.html`, `js/app.js` (routes), `js/ui.js` (helpers), `js/pages/*.js` (one per tab)
- `scripts/fetch-data.mjs` → `data/raw/`; `scripts/derive-all.mjs` → `data/*.json`
- Tests: `node tests/run-all.mjs`
- Live: https://timothyhadfield.github.io/survivor-statistics/ · hosting: GitHub Pages
