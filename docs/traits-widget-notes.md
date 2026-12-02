# Rated traits panels (player and season pages) — notes

Code: `js/traits-widget.js` (+ `css/traits-widget.css`), hooked into `js/pages/player.js` and `js/pages/season.js` with two lines each. Data: `data/traits.json` only (never `traits-raw.json`, so readers' notes never reach the site). Tests: `tests/traits-widget.test.mjs`.

## What it shows
- **Player page:** a "Rated traits" block at the bottom of the Career panel (after the measured tiles). One row per trait; one column per rated appearance (season links when there are 2+). Each cell: bar (score / 5), score, rank in that season's cast.
- **Season page:** a "Rated traits" panel at the end of the left column (last on a phone). Whole cast from `core.json` in finish order, twelve traits across, cell shade = score, cast average in the footer. Sortable by any column (shared `table()`).
- No rating for that person/season → the widget returns null and the page is exactly as before.

## Definitions
- **Cast rank:** among castmates with a score on that trait; 1 = highest; ties share a rank and show "T-" (same as the player page's career ranks). "3rd of 16" (1–2 appearances) or "3rd/16" (3+).
- **Percentile** (cell tooltip only): share of rated castmates scored lower, ties count half.
- **No score** (both readers didn't find evidence): dashed empty bar + "not enough shown" (grid: faint dot). Never 0 or 3.
- **Evidence flag 1** (one incident): faded bar and muted score. Flag 2: full colour. Not marked in the season grid.
- **Shift:** ▲/▼ after the score where both readers said the trait rose/fell after the merge.
- **Cast average:** mean of the scores that exist; tooltip gives "n of cast rated".

## Choices Tim didn't specify
- Placement inside the Career panel on the player page (the page's two columns each scroll on their own on a laptop; a third panel would break that grid).
- One-hue teal (`--accent2`) for bars and grid shading; darker = higher, so no good/bad reading.
- Rotated full trait names as grid headers instead of abbreviations.
- On a phone with 3+ appearances the bars are hidden (numbers only) so the seasons fit side by side.

## Verified
- Pilot data (US03, US28, US45): Tony (US0424) and a US45 player at 393 px and 1440 px; US28 and US45 grids; sort by a trait; Richard Hatch (US0016) and S1 Borneo render with no panel (`.tw` count 0).
- 3-appearance layout checked with TEMPORARY fake rows (Tony US34/US40, restored afterwards, never committed).

## NOT verified
- Real returning-player data and 20-person seasons with the full 50-season file (waiting for it on main).
- Real iPhone.
