// Branding Manager – platform logo, "Powered by", QR codes, share links and the result poster.
// All brand values come from CONFIG.brand, so the real logo/name can be dropped in later without code changes.
import { CONFIG, signalingQuery } from '../config.js';
import { esc } from '../util.js';

const B = () => CONFIG.brand;
export const initials = (name) => name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

export function logoHTML(size = 34) {
  const b = B();
  if (b.logoUrl) return `<img class="brand-logo" src="${esc(b.logoUrl)}" alt="${esc(b.name)}" style="height:${size}px">`;
  return `<span class="brand-badge" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px" aria-hidden="true">${esc(initials(b.name))}</span>`;
}
export function poweredByHTML() { return `<span class="powered">Powered by <b>${esc(B().name)}</b></span>`; }

export function appBase() { return (B().website || new URL('.', location.href).href).replace(/\/?$/, '/'); }
export function watchUrl(code) { return appBase() + 'index.html' + signalingQuery() + '#/watch/' + code; }
export function cameraUrl(code, slot) { return appBase() + 'index.html' + signalingQuery() + '#/camera/' + code + (slot ? '/' + slot : ''); }

export function qrCanvas(text, scale = 6) {
  if (!window.qrcode) return null;
  try {
    const q = window.qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(), c = document.createElement('canvas'); c.width = c.height = (n + 8) * scale;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect((k + 4) * scale, (r + 4) * scale, scale, scale);
    c.className = 'qr';
    return c;
  } catch (e) { return null; }
}

export async function share({ title, text, url, file }) {
  try {
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ title, text, files: [file] }); return 'shared'; }
    if (navigator.share) { await navigator.share({ title, text, url }); return 'shared'; }
  } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  try { await navigator.clipboard.writeText(url || text); return 'copied'; } catch (e) { }
  return 'failed';
}

// ---- Result poster (1080×1350, Instagram/WhatsApp friendly). Drawn on a canvas – no server needed.
export function drawPoster(sum, meta = {}) {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), b = B();
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b1a3a'); g.addColorStop(1, '#050913');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = b.accent; x.fillRect(0, 0, W, 14); x.fillRect(0, H - 14, W, 14);
  // pitch stripes
  x.globalAlpha = 0.06; x.fillStyle = '#7dff9a'; for (let i = 0; i < 8; i++) x.fillRect(0, 260 + i * 120, W, 60); x.globalAlpha = 1;
  const T = (s, X, Y, size, color = '#fff', weight = 800, align = 'center') => { x.font = `${weight} ${size}px system-ui, sans-serif`; x.fillStyle = color; x.textAlign = align; x.fillText(s, X, Y); };
  // logo badge
  x.fillStyle = b.accent; x.beginPath(); x.arc(110, 110, 56, 0, 7); x.fill();
  T(initials(b.name), 110, 130, 52, '#001');
  T(b.name.toUpperCase(), 190, 100, 40, '#fff', 900, 'left'); T(b.product, 190, 145, 30, b.accent, 600, 'left');
  T('MATCH RESULT', W / 2, 260, 44, b.accent2, 900);
  T(meta.title || `${sum.teams.A} vs ${sum.teams.B}`, W / 2, 320, 34, '#cfd8ff', 600);
  let y = 440;
  for (const i of sum.innings) {
    x.fillStyle = 'rgba(255,255,255,.06)'; roundRect(x, 80, y - 80, W - 160, 200, 28); x.fill();
    T(i.team, 120, y - 10, 52, '#fff', 900, 'left');
    T(`${i.runs}/${i.wickets}`, W - 120, y - 6, 78, b.accent, 900, 'right');
    T(`${i.overs} overs  •  RR ${i.crr}  •  Extras ${i.extras.total}`, 120, y + 50, 28, '#aab4dd', 500, 'left');
    const top = i.batters.slice().sort((a, b2) => b2.runs - a.runs)[0];
    if (top) T(`Top: ${top.name} ${top.runs}${top.out ? '' : '*'} (${top.balls})`, 120, y + 92, 28, '#ffd9a0', 600, 'left');
    y += 250;
  }
  const res = sum.result ? sum.result.text : sum.status === 'completed' ? 'Match complete' : 'Match in progress';
  x.fillStyle = b.accent2; roundRect(x, 80, y, W - 160, 110, 24); x.fill();
  T(res, W / 2, y + 70, fit(x, res, W - 220, 46), '#111', 900);
  if (meta.venue || meta.date) T([meta.venue, meta.date].filter(Boolean).join('  •  '), W / 2, y + 170, 28, '#aab4dd', 500);
  if (meta.qr) { x.drawImage(meta.qr, W - 260, H - 300, 180, 180); T('Scan to watch', W - 170, H - 95, 24, '#cfd8ff', 600); }
  T(`Powered by ${b.name}`, 80, H - 70, 32, '#fff', 800, 'left');
  if (meta.url) T(meta.url.replace(/^https?:\/\//, '').split('#')[0].slice(0, 48), 80, H - 120, 22, '#7f8ab8', 500, 'left');
  return c;
}
function roundRect(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
function fit(x, s, w, size) { x.font = `900 ${size}px system-ui`; while (size > 20 && x.measureText(s).width > w) { size -= 2; x.font = `900 ${size}px system-ui`; } return size; }
