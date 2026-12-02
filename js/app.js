// Router + shell. Each tab is js/pages/<page>.js exporting render(el, params).
// Routes: #/players  #/player/US0001  #/challenges  #/votes  #/seasons  #/season/US01
//         #/patterns  #/traits  #/tribes  #/cast   (the last four share the Patterns tab and its sub-nav)
import { loadJSON } from './ui.js';

export const VERSION = '2026-12-01.4';

// route key -> [page module, highlighted tab]
const ROUTES = {
  players: ['players', 'players'], player: ['player', 'players'],
  challenges: ['challenges', 'challenges'], votes: ['votes', 'votes'],
  seasons: ['seasons', 'seasons'], season: ['season', 'seasons'],
  patterns: ['patterns', 'patterns'], traits: ['traits', 'patterns'],
  tribes: ['tribes', 'patterns'], cast: ['cast', 'patterns'],
};
// Pages that sit under one tab get a small row of links above the page (owned by the shell).
const SUBNAV = {
  patterns: [['patterns', 'Winners'], ['traits', 'Traits'], ['tribes', 'Tribes'], ['cast', 'Cast']],
};

const view = document.getElementById('view');
document.getElementById('ver').textContent = 'v' + VERSION;

async function route() {
  const [, key = 'players', ...params] = (location.hash || '#/players').split('/');
  const k = ROUTES[key] ? key : 'players';
  const [page, tab] = ROUTES[k];
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  view.innerHTML = '<p class="muted">Loading…</p>';
  view.scrollTop = 0;
  try {
    const mod = await import(`./pages/${page}.js?v=${VERSION}`);
    await loadJSON('data/core.json');
    view.innerHTML = '';
    if (SUBNAV[tab]) {
      const nav = document.createElement('nav');
      nav.className = 'subnav';
      for (const [r, label] of SUBNAV[tab]) {
        const a = document.createElement('a');
        a.href = '#/' + r; a.textContent = label;
        if (r === k) a.className = 'on';
        nav.append(a);
      }
      view.append(nav);
    }
    const host = document.createElement('div'); // display: contents (css/style.css), so pages can fill #view
    view.append(host);
    await mod.render(host, params.map(decodeURIComponent));
  } catch (e) {
    console.error(e);
    view.innerHTML = `<p class="muted">Couldn't load this page (${e.message}).</p>`;
  }
}

// "?" help bubbles: tap toggles, tapping elsewhere closes.
document.addEventListener('click', e => {
  const q = e.target.closest('.q');
  document.querySelectorAll('.q.open').forEach(x => x !== q && x.classList.remove('open'));
  if (q) q.classList.toggle('open');
});

addEventListener('hashchange', route);
route();
