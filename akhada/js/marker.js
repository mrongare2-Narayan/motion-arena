// Akhada – optional colour-tape marker tracking. Pose tracking sees the body, not the wooden equipment.
// Stick bright tape (neon green / pink / orange / yellow / blue) on the TIP of each club / the gada head; the app
// learns that exact colour and draws the real swing path of the tip.
// Works only where this device has the camera picture (one-device / cable mode). Cost: one 160×90 scan per frame.
const PRESETS = {
  green: { name: 'Neon green', hi: 'हरा', h: 120, dh: 30, col: '#39ff6a' },
  pink: { name: 'Pink', hi: 'गुलाबी', h: 325, dh: 22, col: '#ff4fd8' },
  orange: { name: 'Orange', hi: 'नारंगी', h: 22, dh: 12, col: '#ff8a1f' },
  yellow: { name: 'Yellow', hi: 'पीला', h: 56, dh: 11, col: '#ffe81f' },
  blue: { name: 'Blue', hi: 'नीला', h: 210, dh: 20, col: '#2f9bff' },
};
export const MARKER_COLORS = PRESETS;
const SW = 160, SH = 90;

function hsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  return [h, mx ? d / mx : 0, mx / 255];
}
const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

export class MarkerTracker {
  constructor(preset) {
    this.set(preset);
    this.c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (this.c) { this.c.width = SW; this.c.height = SH; this.g = this.c.getContext('2d', { willReadFrequently: true }); }
    this.trails = { a: [], b: [] }; this.pts = []; this.t = 0; this.found = 0; this.learnN = 0;
  }
  set(preset) { const p = PRESETS[preset] || PRESETS.green; this.key = preset; this.h = p.h; this.dh = p.dh; this.col = p.col; this.learnN = 0; }
  // Scan the camera frame. hints = expected areas (wrists) in 0..1 screen coords (already mirrored). Returns markers [{x,y,n}] in 0..1 (mirrored).
  update(video, dt, hints = []) {
    this.t += dt;
    if (!this.g || !video || video.readyState < 2) return this.pts = [];
    this.g.drawImage(video, 0, 0, SW, SH);
    const px = this.g.getImageData(0, 0, SW, SH).data;
    const hits = [];
    let hs = 0, ss = 0;
    for (let y = 0; y < SH; y += 1) for (let x = 0; x < SW; x += 1) {
      const o = (y * SW + x) * 4, [h, s, v] = hsv(px[o], px[o + 1], px[o + 2]);
      if (s > 0.45 && v > 0.3 && hueDist(h, this.h) < this.dh) { hits.push([1 - x / SW, y / SH]); hs += h; ss++; }
    }
    // two clusters (left / right hand) seeded at the hints, else the whole image
    const seeds = hints.length ? hints.map(q => [q.x, q.y]) : [[0.35, 0.4], [0.65, 0.4]];
    const groups = seeds.map(() => []);
    for (const p of hits) {
      let bi = 0, bd = 9;
      seeds.forEach((s, i) => { const d = Math.hypot(p[0] - s[0], p[1] - s[1]); if (d < bd) { bd = d; bi = i; } });
      if (bd < 0.35) groups[bi].push(p);
    }
    this.pts = groups.map(gr => {
      if (gr.length < 4) return null;
      // robust centre: median
      const xs = gr.map(p => p[0]).sort((a, b) => a - b), ys = gr.map(p => p[1]).sort((a, b) => a - b);
      return { x: xs[xs.length >> 1], y: ys[ys.length >> 1], n: gr.length };
    });
    this.found = this.pts.filter(Boolean).length;
    // learn the exact tape colour slowly once it's found (lighting changes in the evening)
    if (ss > 8 && this.found) { const mh = hs / ss; this.h = this.h + (mh - this.h) * 0.02; this.learnN++; }
    const t = this.t;
    ['a', 'b'].forEach((k, i) => { const p = this.pts[i], tr = this.trails[k]; if (p) tr.push({ x: p.x, y: p.y, t }); while (tr.length && t - tr[0].t > 1.2) tr.shift(); });
    return this.pts;
  }
  // draw swing paths; map(x01, y01) → pixels
  draw(g, map) {
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const k of ['a', 'b']) {
      const tr = this.trails[k]; if (tr.length < 2) continue;
      for (let i = 1; i < tr.length; i++) {
        const a = map(tr[i - 1].x, tr[i - 1].y), b = map(tr[i].x, tr[i].y), age = (this.t - tr[i].t) / 1.2;
        g.strokeStyle = this.col; g.globalAlpha = Math.max(0, 1 - age); g.lineWidth = 10 * (1 - age) + 2;
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
      const p = tr[tr.length - 1];
      if (this.t - p.t < 0.15) { const q = map(p.x, p.y); g.globalAlpha = 1; g.fillStyle = '#fff'; g.beginPath(); g.arc(q.x, q.y, 9, 0, 7); g.fill(); g.fillStyle = this.col; g.beginPath(); g.arc(q.x, q.y, 6, 0, 7); g.fill(); }
    }
    g.restore();
  }
}
