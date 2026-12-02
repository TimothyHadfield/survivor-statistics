# Survivor Statistics — direction (Tim's intent; overrules everything)

## His words (2026-12-01, verbatim)
"I want to make a new project called survivor statistics and have it explore each characters and specific patterns in the show. First do imperical evidence like number of challenges won, trials passed, etc. and then move to other patterns. Just do whatever you recommend now on the first pass and then let me know when you're done. Do it pretty extensively on the first pass. Feel free to deploy many agents."

## What that means (Claude's reading; Tim can correct)
- **Each character:** a page per castaway with their numbers across every season they played.
- **Empirical first:** counts that come straight from the record: challenges won (tribal / individual, immunity / reward), tribal councils survived ("trials passed" read as **tribal councils attended and survived**), votes received and cast, idols and advantages, confessionals, jury votes, days lasted, placement.
- **Then patterns:** what winners have in common, whether challenge strength helps or hurts, voting and blindside patterns, edit (confessional) patterns, how seasons and eras changed.

## Defaults taken without an interview (Tim said "just do whatever you recommend"), all (assumed)
- Users: public site, no accounts, nothing stored about visitors.
- Devices: iPhone and laptop, both real layouts.
- Money: $0. GitHub Pages, no backend.
- Data: the open **survivoR** dataset (MIT licence, Daniel Oehm), refreshed by `scripts/fetch-data.mjs`. **US seasons only** on the first pass; AU/NZ/SA/UK exist in the data for later.
- Season 51 is airing (fall 2026): shown as in progress, left out of winner patterns.

## Out / later (parking lot)
- Other countries' versions. Predictions for a live season. Photos of castaways (copyright).
