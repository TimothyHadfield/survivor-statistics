// Router + shell. Each tab is js/pages/<page>.js exporting render(el, params).
// Routes: #/players  #/player/US0001  #/challenges  #/votes  #/seasons  #/season/US01  #/patterns
import { loadJSON } from './ui.js';

export const VERSION = '2026-12-01.1';

const ROUTES = {
  players: ['players', 'players'], player: ['player', 'players'],
  challenges: ['challenges', 'challenges'], votes: ['votes', 'votes'],
  seasons: ['seasons', 'seasons'], season: ['season', 'seasons'],
  patterns: ['patterns', 'patterns'],
};

const view = document.getElementById('view');
document.getElementById('ver').textContent = 'v' + VERSION;

async function route() {
  const [, key = 'players', ...params] = (location.hash || '#/players').split('/');
  const [page, tab] = ROUTES[key] || ROUTES.players;
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  view.innerHTML = '<p class="muted">Loading…</p>';
  view.scrollTop = 0;
  try {
    const mod = await import(`./pages/${page}.js?v=${VERSION}`);
    await loadJSON('data/core.json');
    view.innerHTML = '';
    await mod.render(view, params.map(decodeURIComponent));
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
