# Survivor Statistics — direction (Tim's intent; overrules everything)

## His words (2026-12-01, verbatim)
"I want to make a new project called survivor statistics and have it explore each characters and specific patterns in the show. First do imperical evidence like number of challenges won, trials passed, etc. and then move to other patterns. Just do whatever you recommend now on the first pass and then let me know when you're done. Do it pretty extensively on the first pass. Feel free to deploy many agents."

## His words, second message (2026-12-01, verbatim)
"once you're done with the objective measurements, start going for subjective measurements, like strength, cooperation, gossip, etc. Also track things like these measurements over time, chance of survival based on each of these things, track data on the winners, etc.

Also don't include any data on season 51, because it's currently going and we don't want spoilers.

Adjust the model depending on the task, but feel generally free to use fabel 5.2 if you think the result is better."

**NO SPOILERS RULE:** nothing from an airing season appears anywhere: not on the site, not in `data/` (raw included), not even as "in progress". Enforced by `HIDDEN_SEASONS` in `scripts/lib.mjs`, the strip in `scripts/fetch-data.mjs`, and the no-spoilers test in `tests/core.test.mjs`. A season comes out of hiding only after its finale and Tim's say-so. Claude also never tells Tim anything about season 51's events in chat.

## What that means (Claude's reading; Tim can correct)
- **Each character:** a page per castaway with their numbers across every season they played.
- **Empirical first:** counts that come straight from the record: challenges won (tribal / individual, immunity / reward), tribal councils survived ("trials passed" read as **tribal councils attended and survived**), votes received and cast, idols and advantages, confessionals, jury votes, days lasted, placement.
- **Then patterns:** what winners have in common, whether challenge strength helps or hurts, voting and blindside patterns, edit (confessional) patterns, how seasons and eras changed.

## Defaults taken without an interview (Tim said "just do whatever you recommend"), all (assumed)
- Users: public site, no accounts, nothing stored about visitors.
- Devices: iPhone and laptop, both real layouts.
- Money: $0. GitHub Pages, no backend.
- Data: the open **survivoR** dataset (MIT licence, Daniel Oehm), refreshed by `scripts/fetch-data.mjs`. **US seasons only** on the first pass; AU/NZ/SA/UK exist in the data for later.
- Season 51 is airing (fall 2026): hidden completely (Tim's no-spoilers rule above).
- **Subjective measurements** (strength, cooperation, gossip, …): second wave, after the objective tabs. Plan in `docs/traits-plan.md`.

## Out / later (parking lot)
- Other countries' versions. Predictions for a live season. Photos of castaways (copyright).
