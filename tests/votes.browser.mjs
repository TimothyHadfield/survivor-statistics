// Browser check for the Votes tab (Safari's engine, iPhone size and laptop size).
// Not run by tests/run-all.mjs: it needs a local server and Playwright, which lives outside this repo.
//   python -m http.server 8103      (from the repo root, in another terminal)
//   node tests/votes.browser.mjs [baseUrl] [screenshotDir]
// Checks every section for console errors, sideways overflow, tables wider than their panel, help bubbles that
// leave the screen, content that moves when tapped, and Back returning to the same scroll position.
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] || 'http://localhost:8103/';
const out = resolve(process.argv[3] || 'shots');
mkdirSync(out, { recursive: true });
const pw = await import(pathToFileURL(join(homedir(), '.claude/tools/node_modules/playwright/index.mjs')).href);
const SECTIONS = ['tribal', 'tribal/season', 'idols', 'shape', 'together', 'jury'];
const problems = [];
// The router redraws a moment after the address changes: wait until the section asked for is the one on screen.
const ready = (page, sec) => page.waitForFunction(s => {
  const [key, arg] = s.split('/');
  const i = ['tribal', 'idols', 'shape', 'together', 'jury'].indexOf(key) + 1;
  const v = document.querySelector('#view .votes');
  if (!v || location.hash !== '#/votes/' + s || !v.querySelector('.v-seg button:nth-child(' + i + ').on') || !v.querySelector('.grid .panel')) return false;
  return key !== 'tribal' || (arg === 'season') === !!v.querySelector('.seg:not(.v-seg) button:nth-child(2).on');
}, sec, { timeout: 20000 });
const bad = (where, what) => { problems.push(`${where}: ${what}`); console.log('  PROBLEM', where, what); };

const browser = await pw.webkit.launch({ headless: true });
try {
  const layouts = [
    ['phone', { ...pw.devices['iPhone 15'] }, { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 1318 }, deviceScaleFactor: 1.5 }],
    ['laptop', { viewport: { width: 1280, height: 800 } }, { viewport: { width: 1280, height: 800 } }],
  ];
  for (const [name, real, long] of layouts) {
    // 1. Real device size: errors, overflow, tap behaviour.
    const ctx = await browser.newContext(real);
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 200)); });
    page.on('pageerror', e => errors.push(String(e.message).slice(0, 200)));
    page.on('response', r => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
    for (const sec of SECTIONS) {
      const where = `${name} ${sec}`;
      await page.goto(base + '#/votes/' + sec, { waitUntil: 'load' });
      await ready(page, sec);
      await page.waitForTimeout(400);
      if (sec === 'tribal') await page.screenshot({ path: join(out, `${name}-first-screen.png`) });
      const info = await page.evaluate(() => {
        const view = document.getElementById('view');
        const wide = [...document.querySelectorAll('.votes .scroll')].filter(s => s.scrollWidth > s.clientWidth + 1)
          .map(s => `${s.closest('.panel')?.querySelector('h2')?.firstChild?.textContent} (${s.scrollWidth} > ${s.clientWidth})`);
        const spill = [...document.querySelectorAll('.votes .panel, .votes .v-stat')].filter(p => p.scrollWidth > p.clientWidth + 1)
          .map(p => (p.querySelector('h2')?.firstChild?.textContent || p.textContent.slice(0, 30)) + ` (${p.scrollWidth} > ${p.clientWidth})`);
        const cols = new Set([...document.querySelectorAll('.votes .grid > .panel')].map(p => Math.round(p.getBoundingClientRect().left))).size;
        return { docOverflow: document.documentElement.scrollWidth > innerWidth, viewOverflow: view.scrollWidth > view.clientWidth + 1, wide, spill, cols,
          panels: document.querySelectorAll('.votes .panel').length, s51: /\bS51\b|season 51/i.test(view.innerText), height: view.scrollHeight };
      });
      console.log(where, JSON.stringify({ panels: info.panels, cols: info.cols, height: info.height }));
      if (info.docOverflow || info.viewOverflow) bad(where, 'page scrolls sideways');
      for (const w of info.wide) bad(where, 'table wider than its panel: ' + w);
      for (const w of info.spill) bad(where, 'content spills out of: ' + w);
      if (info.s51) bad(where, 'season 51 is mentioned');
      if (name === 'phone' && info.cols !== 1) bad(where, `phone should be one column, saw ${info.cols}`);
      if (name === 'laptop' && info.cols < 2) bad(where, `laptop should use the width, saw ${info.cols} column`);

      // Every help bubble opens on screen and moves nothing.
      const tips = await page.evaluate(async () => {
        const view = document.getElementById('view'), res = [];
        for (const q of document.querySelectorAll('.votes .q')) {
          q.scrollIntoView({ block: 'center' });
          const before = view.scrollHeight, top = q.getBoundingClientRect().top;
          q.click();
          await new Promise(r => requestAnimationFrame(r));
          const t = q.querySelector('.tip').getBoundingClientRect(), words = q.querySelector('.tip').textContent.trim().split(/\s+/).length;
          const vr = view.getBoundingClientRect();
          if (!q.classList.contains('open') || t.width < 50) res.push('did not open: ' + q.parentElement.textContent.slice(0, 30));
          if (t.left < vr.left - 1 || t.right > vr.right + 1) res.push(`off screen (${Math.round(t.left)}..${Math.round(t.right)}): ` + q.parentElement.textContent.slice(0, 30));
          if (view.scrollHeight !== before || Math.abs(q.getBoundingClientRect().top - top) > 1) res.push('moved the page: ' + q.parentElement.textContent.slice(0, 30));
          if (words >= 25) res.push(`${words} words: ` + q.querySelector('.tip').textContent.slice(0, 40));
          q.click();
        }
        return res;
      });
      for (const t of tips) bad(where, 'help ' + t);

      // Sorting a table keeps every panel the same size.
      const moved = await page.evaluate(() => {
        const res = [];
        for (const p of document.querySelectorAll('.votes .panel')) {
          const ths = p.querySelectorAll('th'); if (!ths.length) continue;
          const before = p.getBoundingClientRect().height;
          ths[ths.length - 1].click(); ths[ths.length - 1].click();
          if (Math.abs(p.getBoundingClientRect().height - before) > 1) res.push(p.querySelector('h2').firstChild.textContent);
        }
        return res;
      });
      for (const m of moved) bad(where, 'sorting resized ' + m);
    }

    // Switching section keeps the switch where it was.
    await page.goto(base + '#/votes/tribal', { waitUntil: 'load' });
    await ready(page, 'tribal');
    const segBefore = await page.locator('.votes .v-seg').boundingBox();
    await page.click('.votes .v-seg button:nth-child(5)');
    await ready(page, 'jury');
    const segAfter = await page.locator('.votes .v-seg').boundingBox();
    if (Math.abs(segBefore.y - segAfter.y) > 1 || Math.abs(segBefore.x - segAfter.x) > 1 || Math.abs(segBefore.width - segAfter.width) > 1) bad(name, 'section switch moved when tapped');

    // Back returns to the same place: scroll down, open a player, go back.
    await page.goto(base + '#/votes/idols', { waitUntil: 'load' });
    await ready(page, 'idols');
    await page.evaluate(() => { document.getElementById('view').scrollTop = 500; });
    await page.waitForTimeout(300);
    const y0 = await page.evaluate(() => document.getElementById('view').scrollTop);
    await page.evaluate(() => { const v = document.getElementById('view').getBoundingClientRect(); [...document.querySelectorAll('.votes a[href^="#/player/"]')].find(a => { const r = a.getBoundingClientRect(); return r.top > v.top + 20 && r.bottom < v.bottom - 20; }).click(); });
    await page.waitForFunction(() => location.hash.startsWith('#/player/'));
    await page.waitForTimeout(500);
    await page.goBack();
    await ready(page, 'idols');
    await page.waitForTimeout(400);
    const y1 = await page.evaluate(() => document.getElementById('view').scrollTop);
    console.log(name, 'back: scroll', y0, '->', y1);
    if (y0 < 100 || Math.abs(y1 - y0) > 2) bad(name, `Back did not return to the same place (${y0} -> ${y1})`);
    for (const e of errors) bad(name, 'console: ' + e);
    await ctx.close();

    // 2. Screenshots of every section, top to bottom.
    const ctx2 = await browser.newContext(long);
    const p2 = await ctx2.newPage();
    for (const sec of SECTIONS) {
      await p2.goto(base + '#/votes/' + sec, { waitUntil: 'load' });
      await ready(p2, sec);
      await p2.waitForTimeout(400);
      const { total, step } = await p2.evaluate(() => { const v = document.getElementById('view'); return { total: v.scrollHeight, step: v.clientHeight - 30 }; });
      for (let y = 0, i = 1; y < total - 40 && i <= 6; y += step, i++) {
        await p2.evaluate(top => { document.getElementById('view').scrollTop = top; }, y);
        await p2.waitForTimeout(150);
        await p2.screenshot({ path: join(out, `${name}-${sec.replace('/', '-')}-${i}.png`) });
      }
    }
    await ctx2.close();
  }
} finally {
  await browser.close();
}
console.log(problems.length ? `\n${problems.length} problem(s)` : '\nAll browser checks passed');
process.exit(problems.length ? 1 : 0);
