# Survivor Statistics

Every US *Survivor* castaway, challenge, vote and season in numbers, plus the patterns behind who wins. Live: https://timothyhadfield.github.io/survivor-statistics/

Plain HTML/CSS/JS, no build step. Data comes from the open [survivoR](https://github.com/doehm/survivoR) dataset (MIT, Daniel Oehm).

- Refresh data: `node scripts/fetch-data.mjs` then `node scripts/derive-all.mjs`
- Tests: `node tests/run-all.mjs`
- Run locally: `npx http-server -p 8080` (or any static server) and open http://localhost:8080
