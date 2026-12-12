// Akhada look: red-mud arena floor, wooden beams, saffron accents. Everything drawn in code (original art),
// the static background is rendered once into an offscreen canvas so it costs nothing per frame.
import { W, H, S, ptxt, txt, rrect } from '../engine.js';

export const SAFFRON = '#ff9933', MUD = '#7a2e1a', WOOD = '#6b3d1f', CREAM = '#fff1d6', GOOD = '#5dff7a', BAD = '#ff4a3a';
let BG = null;
function makeBg() {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  // sky-dusk wall
  let gr = g.createLinearGradient(0, 0, 0, H * 0.55); gr.addColorStop(0, '#2a0f08'); gr.addColorStop(1, '#4a1a0d');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // mud floor (akhada pit) with soft oval
  gr = g.createRadialGradient(W / 2, H * 0.95, 60, W / 2, H * 0.9, W * 0.75);
  gr.addColorStop(0, '#b4502c'); gr.addColorStop(0.55, '#8a3a1e'); gr.addColorStop(1, '#3d160b');
  g.fillStyle = gr; g.beginPath(); g.ellipse(W / 2, H * 0.98, W * 0.78, H * 0.5, 0, Math.PI, 0); g.lineTo(W, H); g.lineTo(0, H); g.fill();
  // speckles (mud texture) – deterministic
  let sd = 7; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let i = 0; i < 1600; i++) {
    const x = r() * W, y = H * 0.5 + r() * H * 0.5, a = r() * 0.18;
    g.fillStyle = r() > 0.5 ? `rgba(255,190,140,${a})` : `rgba(40,10,0,${a})`; g.fillRect(x, y, 1 + r() * 2.5, 1 + r() * 2);
  }
  // wooden top beam + pillars
  const wood = (x, y, w, h, hor) => {
    const wg = hor ? g.createLinearGradient(0, y, 0, y + h) : g.createLinearGradient(x, 0, x + w, 0);
    wg.addColorStop(0, '#8a5530'); wg.addColorStop(0.5, '#5e3518'); wg.addColorStop(1, '#3a1f0c');
    g.fillStyle = wg; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(255,220,180,0.08)'; g.lineWidth = 1;
    for (let k = 0; k < 6; k++) { g.beginPath(); if (hor) { g.moveTo(x, y + 4 + k * h / 6); g.bezierCurveTo(x + w * 0.3, y + k * h / 6, x + w * 0.6, y + 8 + k * h / 6, x + w, y + 3 + k * h / 6); } else { g.moveTo(x + 3 + k * w / 6, y); g.lineTo(x + 5 + k * w / 6, y + h); } g.stroke(); }
  };
  wood(0, 0, W, 20, true);
  // saffron bunting
  for (let i = 0; i < 32; i++) {
    const x = i * 41 + 4, y = 20; g.fillStyle = i % 3 === 0 ? SAFFRON : i % 3 === 1 ? '#fff3e0' : '#2e8b57';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 32, y); g.lineTo(x + 16, y + 22 + (i % 2) * 4); g.closePath(); g.fill();
  }
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 21); g.lineTo(W, 21); g.stroke();
  // faint chakra on the wall
  g.save(); g.globalAlpha = 0.06; g.strokeStyle = SAFFRON; g.lineWidth = 3; g.translate(W / 2, H * 0.36);
  for (let k = 0; k < 24; k++) { g.rotate(Math.PI / 12); g.beginPath(); g.moveTo(0, 40); g.lineTo(0, 170); g.stroke(); }
  g.beginPath(); g.arc(0, 0, 170, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 40, 0, 7); g.stroke(); g.restore();
  return c;
}
export function bgAkhada(g) { if (!BG) BG = makeBg(); g.drawImage(BG, 0, 0); }

// wooden framed panel
export function woodPanel(g, x, y, w, h, opt = {}) {
  g.save();
  g.fillStyle = opt.fill || 'rgba(25,8,3,0.72)'; rrect(g, x, y, w, h, 16); g.fill();
  const b = opt.border ?? 7;
  if (b) {
    const wg = g.createLinearGradient(x, y, x, y + h); wg.addColorStop(0, '#a8693a'); wg.addColorStop(1, '#4a2710');
    g.strokeStyle = wg; g.lineWidth = b; rrect(g, x, y, w, h, 16); g.stroke();
    g.strokeStyle = 'rgba(255,200,140,0.25)'; g.lineWidth = 1.5; rrect(g, x + b / 2 + 1, y + b / 2 + 1, w - b - 2, h - b - 2, 13); g.stroke();
  }
  if (opt.title) { ptxt(g, opt.title, x + 18, y + 22, 14, '#ffcf99', 'left', '800'); }
  g.restore();
}
// glowing curved arrow from a → b
export function glowArrow(g, a, b, col = SAFFRON, w = 8, t = 0) {
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy); if (L < 12) return;
  const nx = -dy / L, ny = dx / L, bend = Math.min(60, L * 0.22);
  const c = { x: (a.x + b.x) / 2 + nx * bend, y: (a.y + b.y) / 2 + ny * bend };
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  if (S.hiQ) { g.shadowColor = col; g.shadowBlur = 16; }
  g.strokeStyle = col; g.lineWidth = w; g.setLineDash([w * 1.6, w * 1.2]); g.lineDashOffset = -t * 60;
  g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(c.x, c.y, b.x, b.y); g.stroke(); g.setLineDash([]);
  // head
  const tx = b.x - c.x, ty = b.y - c.y, tl = Math.hypot(tx, ty) || 1, ux = tx / tl, uy = ty / tl, hs = w * 2.6;
  g.fillStyle = col; g.beginPath(); g.moveTo(b.x + ux * hs * 0.4, b.y + uy * hs * 0.4); g.lineTo(b.x - ux * hs - uy * hs * 0.7, b.y - uy * hs + ux * hs * 0.7); g.lineTo(b.x - ux * hs + uy * hs * 0.7, b.y - uy * hs - ux * hs * 0.7); g.closePath(); g.fill();
  g.restore();
}
// straight fix-arrow (body part correction)
export function fixArrow(g, x, y, dx, dy, col = BAD, len = 60) {
  const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
  const ex = x + dx * len, ey = y + dy * len;
  g.save(); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 7; g.lineCap = 'round';
  if (S.hiQ) { g.shadowColor = col; g.shadowBlur = 12; }
  g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
  g.beginPath(); g.moveTo(ex + dx * 14, ey + dy * 14); g.lineTo(ex - dy * 12, ey + dx * 12); g.lineTo(ex + dy * 12, ey - dx * 12); g.closePath(); g.fill();
  g.restore();
}
export function stars(g, n, x, y, size = 28) {
  for (let i = 0; i < 3; i++) txt(g, i < n ? '★' : '☆', x + (i - 1) * size * 1.1, y, size, i < n ? '#ffd23f' : 'rgba(255,255,255,0.35)');
}
export const starsOf = (form) => (form >= 0.85 ? 3 : form >= 0.65 ? 2 : form >= 0.35 ? 1 : 0);
// speech bubble
export function bubble(g, x, y, w, text, sub, col = CREAM) {
  const lines = wrapText(text, Math.floor(w / 13)), h = 20 + lines.length * 28 + (sub ? 22 : 0);
  g.save(); g.fillStyle = col; rrect(g, x, y, w, h, 16); g.fill();
  g.beginPath(); g.moveTo(x + 26, y + h); g.lineTo(x + 46, y + h); g.lineTo(x + 20, y + h + 18); g.closePath(); g.fill();
  lines.forEach((l, i) => ptxt(g, l, x + 14, y + 24 + i * 28, 23, '#3a1206', 'left', '800'));
  if (sub) ptxt(g, sub, x + 14, y + 24 + lines.length * 28, 14, '#8a4a20', 'left', '700');
  g.restore();
  return h;
}
export function wrapText(s, n) { const out = []; let cur = ''; for (const w of String(s).split(' ')) { if ((cur + ' ' + w).trim().length > n && cur) { out.push(cur.trim()); cur = w; } else cur += ' ' + w; } if (cur.trim()) out.push(cur.trim()); return out; }
