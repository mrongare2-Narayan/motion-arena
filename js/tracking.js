// Motion Arena – who is who. Turns the raw list of detected bodies (every camera frame) into stable players:
//  • drops half-visible bodies (only an arm / a head at the edge) so they can't confuse a game
//  • drops duplicate skeletons of the same person (1 person counted as 2)
//  • keeps each player on the same slot frame after frame (position + size + clothing colour)
//  • "locks" the players when a game starts: anyone else who walks in (bringing tea…) is ignored,
//    and when a locked player steps out and comes back, they get their slot back.
import { W, H, now } from './engine.js';

const V = (a, k) => (a[k * 3 + 2] || 0) / 100;
const P = (a, k) => ({ x: a[k * 3] / 1000 * W, y: a[k * 3 + 1] / 1000 * H });
const mid = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
const hyp = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

// Describe one packed pose: centre, size, visibility, clothing colours, and whether it is a usable full body.
export function describe(a) {
  const ls = P(a, 11), rs = P(a, 12), lh = P(a, 23), rh = P(a, 24);
  const sm = mid(ls, rs), hm = mid(lh, rh);
  const T = Math.max(12, hyp(sm, hm));
  const sv = Math.min(V(a, 11), V(a, 12)), hv = Math.max(V(a, 23), V(a, 24)), nv = V(a, 0);
  const vis = [0, 11, 12, 13, 14, 23, 24].reduce((s, k) => s + V(a, k), 0) / 7;
  const cx = (sm.x + hm.x) / 2, cy = (sm.y + hm.y) / 2;
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (const k of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    if (V(a, k) < 0.3) continue;
    const p = P(a, k); x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
  }
  const col = a.length >= 106 ? a.slice(99, 106) : null;
  // loose: good enough to keep following someone we already track. strict: good enough to become a new player.
  let why = '';
  if (sv < 0.35 || (hv < 0.2 && nv < 0.5)) why = 'partial';
  else if (cx < 0.02 * W || cx > 0.98 * W || sm.y > H) why = 'edge';
  else if (T < 0.045 * H) why = 'tiny';
  const loose = !why;
  if (!why) {
    if (sv < 0.55 || hv < 0.35) why = 'partial';
    else if (cx < 0.05 * W || cx > 0.95 * W) why = 'edge';
    else if (T < 0.07 * H) why = 'far';
  }
  return { a, sm, hm, cx, cy, T, vis, col, loose, strict: !why, why, box: [x0, y0, x1, y1] };
}

// Clothing colour difference: ~0 same clothes, ≥1 clearly different. Uses colour tone more than brightness,
// so walking into a shadow doesn't change who you are.
function colDist(c1, c2) {
  if (!c1 || !c2) return null;
  const one = (o) => {
    const s1 = c1[o] + c1[o + 1] + c1[o + 2] + 30, s2 = c2[o] + c2[o + 1] + c2[o + 2] + 30;
    const ch = Math.hypot(c1[o] / s1 - c2[o] / s2, c1[o + 1] / s1 - c2[o + 1] / s2, c1[o + 2] / s1 - c2[o + 2] / s2);
    const lum = Math.abs(s1 - s2) / 3 / 255;
    return ch / 0.09 * 0.65 + lum / 0.3 * 0.35;
  };
  const top = one(0);
  return c1[6] && c2[6] ? top * 0.6 + one(3) * 0.4 : top;
}

let nextId = 1;
class Track {
  constructor(d, t) {
    this.id = nextId++; this.x = d.cx; this.y = d.cy; this.T = d.T; this.vx = 0; this.seen = t; this.born = t; this.hits = 1;
    this.col = d.col ? d.col.slice() : null; this.colN = d.col ? 1 : 0;
  }
  update(d, t, clean) {
    const dt = Math.max(0.005, t - this.seen);
    if (dt < 0.3) this.vx = this.vx * 0.7 + ((d.cx - this.x) / dt) * 0.3; else this.vx = 0;
    this.x = d.cx; this.y = d.cy; this.T = this.T * 0.8 + d.T * 0.2; this.seen = t; this.hits++;
    // learn the clothing colours only from clean views (nobody overlapping)
    if (d.col && clean) {
      if (!this.col) { this.col = d.col.slice(); this.colN = 1; }
      else { const k = Math.max(0.04, 1 / (this.colN + 1)); for (let i = 0; i < 6; i++) this.col[i] += (d.col[i] - this.col[i]) * k; this.col[6] = this.col[6] || d.col[6]; this.colN++; }
    }
  }
}

export class PlayerTracker {
  constructor(nSlots = 2) {
    this.n = nSlots; this.slots = new Array(nSlots).fill(null);
    this.locked = false; this.want = nSlots;
    this.dbg = { raw: 0, used: 0, ignored: [], dup: 0, rate: 0 }; this._rc = 0; this._rt = now();
  }
  present(i, t = now()) { const s = this.slots[i]; return !!s && t - s.seen < 0.7; }
  // cost of giving detection d to track s (Infinity = not allowed)
  cost(s, d, t) {
    const age = t - s.seen, px = s.x + s.vx * Math.min(age, 0.25);
    const dpos = Math.hypot(d.cx - px, (d.cy - s.y) * 0.7) / s.T;
    const dsz = Math.abs(Math.log(d.T / s.T));
    const dc = colDist(s.col, d.col);
    if (age < 0.5) { // following someone frame to frame
      if (!d.loose || dpos > 1.6 || dsz > 0.6 || (dc != null && s.colN > 10 && dc > 1.6)) return Infinity;
      return dpos + dsz + 0.4 * (dc || 0);
    }
    if (!this.locked) return age < 1 && d.strict && dpos < 2.5 && dsz < 0.6 ? dpos + dsz + 0.5 * (dc || 0) : Infinity;
    // locked player came back: must look like them (same clothes, similar size)
    if (!d.strict) return Infinity;
    if (dc != null && s.colN > 5) {
      const lim = age > 6 ? 1.1 : 0.75;
      if (dc > lim || dsz > 0.8) return Infinity;
      return 2 * dc + dsz + 0.15 * dpos;
    }
    // no colour info (old phone page): fall back to place + size
    if (dpos > Math.min(5, 2.5 + age * 0.5) || dsz > 0.6) return Infinity;
    return dpos + dsz;
  }
  // poses: packed arrays from one camera. Returns [{slot, a}] – what each player slot should be fed this frame.
  update(poses, t = now()) {
    this._rc++; if (t - this._rt >= 1) { this.dbg.rate = this._rc / (t - this._rt); this._rc = 0; this._rt = t; }
    let ds = (poses || []).map(describe);
    const ignored = [], raw = ds.length;
    for (const d of ds) if (!d.loose) ignored.push({ d, why: d.why });
    ds = ds.filter(d => d.loose);
    // duplicates: two skeletons on the same body → keep the clearer one
    ds.sort((p, q) => q.vis - p.vis);
    const keep = [];
    let dup = 0;
    for (const d of ds) {
      const twin = keep.find(k => { const m = Math.min(k.T, d.T); return (hyp(k.sm, d.sm) < 0.4 * m && hyp(k.hm, d.hm) < 0.6 * m) || Math.hypot(k.cx - d.cx, k.cy - d.cy) < 0.3 * m; });
      if (twin) { dup++; ignored.push({ d, why: 'duplicate' }); } else keep.push(d);
    }
    ds = keep;
    // best assignment of detections to slots (tiny brute force – at most 2 slots × ~4 people)
    const act = [];
    for (let i = 0; i < this.n; i++) if (this.slots[i] && (!this.locked || i < this.want)) act.push(i);
    let best = { c: Infinity, m: act.map(() => -1) };
    const C = act.map(i => ds.map(d => this.cost(this.slots[i], d, t)));
    const MISS = 10; // any allowed match beats "nobody" – the gates in cost() decide what is allowed
    const rec = (k, used, m, c) => {
      if (c >= best.c) return;
      if (k === act.length) { best = { c, m: m.slice() }; return; }
      m[k] = -1; rec(k + 1, used, m, c + MISS);
      for (let j = 0; j < ds.length; j++) if (!used[j] && C[k][j] < Infinity) { used[j] = 1; m[k] = j; rec(k + 1, used, m, c + C[k][j]); used[j] = 0; }
    };
    rec(0, [], [], 0);
    const out = [], taken = new Set();
    act.forEach((i, k) => {
      const j = best.m[k]; if (j < 0) return;
      const d = ds[j], clean = !ds.some(o => o !== d && Math.abs(o.cx - d.cx) < 1.2 * Math.max(o.T, d.T));
      this.slots[i].update(d, t, clean); taken.add(j); out.push({ slot: i, a: d.a });
    });
    // free mode (menus): forget people gone for a second, let new people fill empty slots (left person first)
    if (!this.locked) {
      for (let i = 0; i < this.n; i++) if (this.slots[i] && t - this.slots[i].seen > 1) this.slots[i] = null;
      const fresh = ds.filter((d, j) => !taken.has(j) && d.strict).sort((p, q) => q.T - p.T).slice(0, this.n).sort((p, q) => p.cx - q.cx);
      for (const d of fresh) {
        const i = this.slots.indexOf(null); if (i < 0) break;
        this.slots[i] = new Track(d, t); taken.add(ds.indexOf(d)); out.push({ slot: i, a: d.a });
      }
    }
    ds.forEach((d, j) => { if (!taken.has(j)) ignored.push({ d, why: this.locked ? 'not a player' : 'extra' }); });
    this.dbg.raw = raw; this.dbg.used = out.length; this.dbg.dup = dup; this.dbg.ignored = ignored; this.dbg.t = t;
    return out;
  }
  // Fix the players for a game. k = 1 or 2. Returns false if not enough people are in view.
  // Slot changes are reported through onMove(slot) so the caller can reset that player's smoothing.
  lock(k, onMove = () => { }) {
    const t = now();
    const here = this.slots.filter(s => s && t - s.seen < 0.7);
    if (here.length < k) return false;
    let pick;
    if (k === 1) { // the main player: big (close) and near the middle
      pick = [here.reduce((b, s) => (s.T * (1.2 - Math.abs(s.x - W / 2) / W) > b.T * (1.2 - Math.abs(b.x - W / 2) / W) ? s : b))];
    } else pick = here.slice().sort((p, q) => p.x - q.x).slice(0, k);
    const old = this.slots.slice();
    this.slots = new Array(this.n).fill(null);
    pick.forEach((s, i) => { this.slots[i] = s; });
    for (let i = 0; i < this.n; i++) if (old[i] !== this.slots[i]) onMove(i);
    this.locked = true; this.want = k;
    return true;
  }
  unlock() { this.locked = false; this.want = this.n; }
}
