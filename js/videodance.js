// Motion Arena – "Dance to your own video": learn a dancer's moves from a video file, store on this device.
// No training needed: the same pose AI that tracks the player is run once over the video, and the dancer's
// body position every ~0.07 s becomes the reference ("the right moves") that Dance Studio scores against.
import { W, H } from './engine.js';

// Same body points + format as dance.js rel(): [x, y, visible] per point, relative to hip centre, in torso units ×100.
const IDX = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
// The player's camera picture (4:3) is stretched to the 16:9 game screen. Stretch the dancer the same way,
// so arm/leg angles are compared like-for-like.
const CAM_ASPECT = 4 / 3;
const STEP = 0.066; // seconds of video between samples (~15 per second, same as recorded steps)

// ---------------- storage (IndexedDB: big files don't fit in localStorage) ----------------
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (!window.indexedDB) { rej(new Error('No storage on this browser')); return; }
    const r = indexedDB.open('motion-arena', 1);
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('videos')) d.createObjectStore('videos'); if (!d.objectStoreNames.contains('moves')) d.createObjectStore('moves'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error || new Error('Storage error'));
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode), s = t.objectStore(store), r = fn(s);
    t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error || new Error('Storage error')); t.onabort = () => rej(t.error || new Error('Storage full?'));
  });
}
export const store = {
  putVideo: (id, blob) => tx('videos', 'readwrite', s => s.put(blob, id)),
  getVideo: (id) => tx('videos', 'readonly', s => s.get(id)),
  putMoves: (id, rec) => tx('moves', 'readwrite', s => s.put(rec, id)),
  getMoves: (id) => tx('moves', 'readonly', s => s.get(id)),
  del: async (id) => { try { await tx('videos', 'readwrite', s => s.delete(id)); await tx('moves', 'readwrite', s => s.delete(id)); } catch (e) { } },
};

// ---------------- pose → reference frame ----------------
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
// The player sees themselves like a mirror and copies the dancer like a mirror: when the dancer lifts the arm on the
// screen's right side, the player lifts the arm on the screen's right side too (their own right arm, the dancer's left).
// So keep the dancer's screen positions but swap the left/right body labels.
const SWAP = Array.from({ length: 33 }, (_, k) => k);
[[11, 12], [13, 14], [15, 16], [23, 24], [25, 26], [27, 28]].forEach(([a, b]) => { SWAP[a] = b; SWAP[b] = a; });
function toPx(lm, aspect) {
  const kx = W * aspect / CAM_ASPECT;
  return SWAP.map(k => { const q = lm[k]; return { x: q.x * kx, y: q.y * H, v: q.visibility ?? 1 }; });
}
function frameOf(px, t) {
  const sm = mid(px[11], px[12]), hm = mid(px[23], px[24]);
  const T = Math.max(1, Math.hypot(sm.x - hm.x, sm.y - hm.y));
  const out = [Math.round(t * 100)];
  for (const k of IDX) { const q = px[k]; out.push(Math.round((q.x - hm.x) / T * 100), Math.round((q.y - hm.y) / T * 100), q.v > 0.4 ? 1 : 0); }
  return { f: out, T, cx: hm.x };
}
// Several people in the video? Follow the biggest one (the lead dancer), and stay with them.
function pickDancer(poses, aspect, t, prevCx) {
  let best = null, bs = -1e9;
  for (const lm of poses) {
    const r = frameOf(toPx(lm, aspect), t);
    const sc = r.T - (prevCx == null ? 0 : Math.abs(r.cx - prevCx) * 0.15);
    if (sc > bs) { bs = sc; best = r; }
  }
  return best;
}
// Light smoothing (3-sample average) so AI jitter in the video doesn't count as a move.
function smooth(rec) {
  if (rec.length < 3) return rec;
  return rec.map((f, i) => {
    if (i === 0 || i === rec.length - 1) return f;
    const a = rec[i - 1], b = rec[i + 1];
    if (b[0] - a[0] > 40) return f; // gap in the video (no dancer) – keep as is
    return f.map((v, k) => (k === 0 || (k % 3) === 0) ? v : Math.round((a[k] + v * 2 + b[k]) / 4));
  });
}

let trackerP = null;
async function getTracker(onStatus) {
  if (!trackerP) {
    const { createTracker } = await import('./pose.js');
    trackerP = createTracker(2, onStatus);
    trackerP.catch(() => { trackerP = null; });
  }
  return trackerP;
}

export function fmtSize(b) { return b > 1e6 ? (b / 1e6).toFixed(0) + ' MB' : Math.round(b / 1e3) + ' KB'; }

// Plays the video (muted, as fast as this device can analyse it) and records the dancer's pose.
// opts: onStatus(text), onProgress(fraction, lastFrame), cancelled() → true to stop, show(videoEl) to display it.
export async function learnVideo(blob, opts = {}) {
  const { onStatus = () => { }, onProgress = () => { }, cancelled = () => false, show = null } = opts;
  const url = URL.createObjectURL(blob);
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = url;
  v.style.cssText = 'width:100%;height:100%;object-fit:contain;background:#000';
  if (show) show(v); else { v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none'; document.body.appendChild(v); }
  const cleanup = () => { try { v.pause(); } catch (e) { } v.removeAttribute('src'); try { v.load(); } catch (e) { } v.remove(); URL.revokeObjectURL(url); };
  try {
    onStatus('Opening video… वीडियो खुल रहा है');
    await new Promise((res, rej) => {
      if (v.readyState >= 1) return res();
      v.addEventListener('loadedmetadata', res, { once: true });
      v.addEventListener('error', () => rej(new Error('This video format does not play here. Try an MP4 file. ये वीडियो नहीं चला, MP4 फ़ाइल डालो।')), { once: true });
      setTimeout(() => rej(new Error('Video did not open (timeout).')), 20000);
    });
    const dur = v.duration, aspect = (v.videoWidth || 16) / (v.videoHeight || 9);
    if (!isFinite(dur) || dur < 3) throw new Error('Video is too short or broken.');
    const tr = await getTracker(onStatus);
    if (cancelled()) throw new Error('cancel');
    onStatus('Learning moves… स्टेप्स सीख रहे हैं');
    const rec = []; let lastT = -1, detMs = 40, prevCx = null, rateT = 0, stuck = 0, lastCT = -1;
    v.playbackRate = 1;
    await v.play();
    await new Promise((res, rej) => {
      const stop = (e) => { done = true; e ? rej(e) : res(); };
      let done = false;
      const tick = () => {
        if (done) return;
        if (cancelled()) return stop(new Error('cancel'));
        const t = v.currentTime;
        if (v.readyState >= 2 && t - lastT >= STEP) {
          lastT = t;
          const t0 = performance.now();
          let poses = null; try { poses = tr.detect(v); } catch (e) { console.warn(e); }
          detMs = detMs * 0.85 + (performance.now() - t0) * 0.15;
          if (poses && poses.length) { const r = pickDancer(poses, aspect, t, prevCx); prevCx = r.cx; rec.push(r.f); }
          onProgress(Math.min(1, t / dur), rec.length ? rec[rec.length - 1] : null);
          // Go as fast as the AI allows: ~1 sample per STEP of video. Slow phone → video plays slower.
          const want = Math.max(0.25, Math.min(3, STEP / (detMs * 1.4 / 1000)));
          if (performance.now() - rateT > 700 && Math.abs(want - v.playbackRate) > 0.15) { rateT = performance.now(); try { v.playbackRate = want; } catch (e) { } }
        }
        if (v.ended || t >= dur - 0.05) return stop();
        // Some browsers pause hidden videos – nudge it.
        if (t === lastCT) { if (++stuck > 120) { stuck = 0; v.play().catch(() => { }); } } else { stuck = 0; lastCT = t; }
        if (v.requestVideoFrameCallback && !v.paused) v.requestVideoFrameCallback(tick); else setTimeout(tick, 16);
      };
      v.addEventListener('ended', () => setTimeout(() => stop(), 50), { once: true });
      tick();
    });
    if (rec.length < 20) throw new Error('No dancer found in this video. Full body should be visible. वीडियो में डांसर पूरा नहीं दिखा।');
    onProgress(1, rec[rec.length - 1]);
    return { rec: smooth(rec), dur };
  } finally { cleanup(); }
}

// ---------------- sending a video file phone → TV over the existing connection ----------------
const CH = 48 * 1024;
function b64(blob) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); }); }
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export async function sendVideo(conn, file, title, rec, onProgress = () => { }) {
  const id = 'v' + Date.now().toString(36);
  const recStr = JSON.stringify(rec);
  const wait = async () => { while (conn.open && conn.dataChannel && conn.dataChannel.bufferedAmount > 512 * 1024) await sleep(30); if (!conn.open) throw new Error('TV disconnected'); };
  conn.send({ t: 'vmeta', id, title, type: file.type || 'video/mp4', size: file.size, name: file.name });
  for (let i = 0; i < recStr.length; i += 60000) { await wait(); conn.send({ t: 'vrec', id, s: recStr.slice(i, i + 60000) }); }
  for (let o = 0; o < file.size; o += CH) {
    await wait();
    conn.send({ t: 'vchunk', id, b: await b64(file.slice(o, o + CH)) });
    onProgress(Math.min(1, (o + CH) / file.size));
  }
  await wait(); conn.send({ t: 'vend', id });
  return id;
}
// TV side: collect the pieces, return {title, blob, rec} when complete.
export class VideoReceiver {
  constructor() { this.cur = null; }
  take(d) { // returns null, {progress}, or {done:{...}}
    if (d.t === 'vmeta') { this.cur = { id: d.id, title: d.title, type: d.type, size: d.size, rec: '', parts: [], got: 0 }; return { progress: 0, title: d.title }; }
    const c = this.cur; if (!c || d.id !== c.id) return null;
    if (d.t === 'vrec') { c.rec += d.s; return null; }
    if (d.t === 'vchunk') {
      const bin = atob(d.b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      c.parts.push(u); c.got += u.length; return { progress: c.size ? c.got / c.size : 0, title: c.title };
    }
    if (d.t === 'vend') {
      this.cur = null;
      let rec = null; try { rec = JSON.parse(c.rec); } catch (e) { }
      return { done: { title: c.title, blob: new Blob(c.parts, { type: c.type }), rec, size: c.got } };
    }
    return null;
  }
}
