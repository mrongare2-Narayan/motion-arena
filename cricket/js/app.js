// Cricket Live Studio – app shell: services, hash router and the top bar.
// Hash routing keeps it a static site (GitHub Pages) and works unchanged inside a Capacitor WebView.
import { CONFIG } from './config.js';
import { $, esc } from './util.js';
import { LocalStorageAdapter } from './adapters/storage.js';
import { MatchManager } from './managers/match-manager.js';
import { ScorerSession } from './managers/scorer-session.js';
import { logoHTML, poweredByHTML } from './managers/branding.js';
import * as setup from './ui/setup.js';
import * as studio from './ui/studio.js';
import { cameraScreen } from './ui/camera.js';
import { viewerScreen } from './ui/viewer.js';
import { summaryScreen } from './ui/summary.js';

export const services = {
  storage: new LocalStorageAdapter(CONFIG.storagePrefix),
};
services.matches = new MatchManager(services.storage);
services.session = new ScorerSession(services.matches);

const routes = [
  [/^$/, setup.home],
  [/^create$/, setup.createMatch],
  [/^teams$/, setup.teamSelection],
  [/^setup$/, setup.matchSetup],
  [/^join(?:\/(\d+))?$/, setup.joinMatch],
  [/^history$/, setup.history],
  [/^pair$/, studio.pairing],
  [/^score$/, studio.scoring],
  [/^promo$/, studio.promo],
  [/^camera\/(\d+)(?:\/(\d))?$/, cameraScreen],
  [/^watch\/(\d+)$/, viewerScreen],
  [/^summary\/([\w-]+)$/, summaryScreen],
];

let cleanup = null;
export function go(path) { location.hash = '#/' + path; }

async function render() {
  const path = location.hash.replace(/^#\/?/, '');
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  const root = $('#app');
  root.innerHTML = '';
  window.scrollTo(0, 0);
  for (const [re, fn] of routes) {
    const m = path.match(re);
    if (m) {
      try { cleanup = (await fn(root, ...m.slice(1))) || null; }
      catch (e) { console.error(e); root.innerHTML = `<div class="wrap"><div class="card"><h2>Something went wrong</h2><p class="bad">${esc(e.message)}</p><button class="pri" onclick="location.hash='#/'">Home</button></div></div>`; }
      return;
    }
  }
  go('');
}

// Top bar used by every screen.
export function topbar(title, sub = '', back = '') {
  return `<header class="top">
    ${back !== null ? `<button class="back" aria-label="Back" data-back="${esc(back)}">‹</button>` : ''}
    ${logoHTML(30)}
    <div class="title"><b>${esc(title)}</b><span>${sub ? esc(sub) : poweredByHTML()}</span></div>
  </header>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-back]');
  if (b) { const t = b.getAttribute('data-back'); if (t === '..') history.back(); else go(t); }
});

if (CONFIG.ads.enabled) document.body.classList.add('ads-on');
// Future ad SDK hook: window.CricketLiveAds = { render(el, slotName) {…} } fills [data-ad-slot] elements.
export function fillAds(root) { if (CONFIG.ads.enabled && window.CricketLiveAds) root.querySelectorAll('[data-ad-slot]').forEach((el) => { try { window.CricketLiveAds.render(el, el.dataset.adSlot); } catch (e) { } }); }

window.addEventListener('hashchange', render);
render();
