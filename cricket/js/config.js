// Cricket Live Studio – configuration. Everything deployment-specific lives here (no secrets: this file is public).
// Override any value without editing code by defining window.CRICKET_LIVE_CONFIG before the app loads,
// or with URL parameters (?peerhost=…&peerport=…&peerpath=…&peersecure=1, ?demo=1).

const Q = new URLSearchParams(location.search);
const base = {
  // ---- Branding (placeholder – replace logoUrl with the real platform logo when one exists)
  brand: {
    name: 'Motion Arena',             // shown as "Powered by Motion Arena"
    product: 'Cricket Live Studio',
    logoUrl: '',                      // e.g. '../assets/logo.png'; empty = generated text badge
    accent: '#22e3ff',
    accent2: '#ffd23f',
    website: '',                      // empty = the site the app is served from
  },
  // ---- Signaling (WebRTC handshake). Default = PeerJS public cloud server, the same one Motion Arena uses.
  // For a private server run `npx peerjs --port 9000` (see cricket/server/README.md) and set host/port.
  signaling: {
    mode: 'peerjs',                   // 'peerjs' (real, cross-device) | 'local' (demo: tabs of one browser)
    host: '', port: 9000, path: '/', secure: null,
    idPrefix: 'ma-cricket-',
    iceServers: null,                 // null = PeerJS defaults (Google STUN + PeerJS TURN). Put your own TURN here.
  },
  cameras: { max: 3, slots: ['Main camera', 'Side camera', 'Boundary camera'] },
  viewers: { maxVideo: 3 },           // the scorer phone uploads one video copy per viewer – keep this small
  storagePrefix: 'cl.',
  // ---- Ads (future). Screens render empty <div data-ad-slot="…"> placeholders that stay hidden while
  // enabled=false. An ad SDK (e.g. AdMob through Capacitor) can later fill them via window.CricketLiveAds.render(el, slot).
  ads: { enabled: false, slots: ['home-banner', 'viewer-banner', 'summary-banner'] },
};

function merge(a, b) { for (const k in b || {}) a[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge({ ...(a[k] || {}) }, b[k]) : b[k]; return a; }
export const CONFIG = merge(base, (typeof window !== 'undefined' && window.CRICKET_LIVE_CONFIG) || {});
if (Q.get('peerhost')) Object.assign(CONFIG.signaling, { host: Q.get('peerhost'), port: +(Q.get('peerport') || 9000), path: Q.get('peerpath') || '/', secure: Q.has('peersecure') ? Q.get('peersecure') === '1' : null });
if (Q.get('demo') === '1') CONFIG.signaling.mode = 'local';

// Query string to carry the signaling choice into share links / QR codes.
export function signalingQuery() {
  const s = CONFIG.signaling, p = new URLSearchParams();
  if (s.mode === 'local') p.set('demo', '1');
  if (s.host) { p.set('peerhost', s.host); p.set('peerport', s.port); if (s.path !== '/') p.set('peerpath', s.path); if (s.secure !== null) p.set('peersecure', s.secure ? '1' : '0'); }
  const q = p.toString();
  return q ? '?' + q : '';
}
