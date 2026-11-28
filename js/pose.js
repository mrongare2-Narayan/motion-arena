// Camera + MediaPipe pose tracking (runs on the phone, or on the TV/laptop in "this device" / cable mode).
import { FilesetResolver, PoseLandmarker } from '../lib/vision_bundle.mjs';

const base = new URL('../lib/', import.meta.url).href;

const wait = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));
// Ask for a sharp, fast picture (720p, up to 60 fps) – flagship phones give it, others fall back step by step.
export async function startCamera(video, facing = 'user') {
  if (video.srcObject) { video.srcObject.getTracks().forEach(t => t.stop()); video.srcObject = null; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Camera needs HTTPS (secure page). कैमरा के लिए https लिंक खोलें।');
  // Some phones (e.g. foldables) refuse exact sizes – try simpler requests one by one.
  const tries = [
    { audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } } },
    { audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } },
    { audio: false, video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } },
    { audio: false, video: { facingMode: facing } },
    { audio: false, video: true },
  ];
  let stream = null, err = null;
  for (const c of tries) {
    try { stream = await navigator.mediaDevices.getUserMedia(c); break; }
    catch (e) { err = e; if (e.name === 'NotAllowedError' || e.name === 'SecurityError') break; }
  }
  if (!stream) throw err || new Error('Camera not available');
  // Ask the camera to keep the frame rate up instead of slowing down for exposure (where supported).
  try {
    const tr = stream.getVideoTracks()[0], caps = tr.getCapabilities ? tr.getCapabilities() : {};
    if (caps.frameRate && caps.frameRate.max >= 50) await tr.applyConstraints({ frameRate: { ideal: Math.min(60, caps.frameRate.max) } }).catch(() => { });
  } catch (e) { }
  video.srcObject = stream; video.muted = true; video.playsInline = true;
  // play() can hang on some phones – don't wait forever.
  await Promise.race([video.play().catch(() => { }), wait(3000)]);
  if (video.readyState < 2) await Promise.race([new Promise(r => video.addEventListener('loadeddata', r, { once: true })), wait(4000)]);
  return stream;
}
export function camInfo(stream, video) {
  try { const s = stream.getVideoTracks()[0].getSettings(); return `${s.width || video.videoWidth}×${s.height || video.videoHeight}@${Math.round(s.frameRate || 0)}`; } catch (e) { return ''; }
}

// Model sizes: lite (fast) → full (accurate) → heavy (most accurate, slowest).
export const MODELS = ['lite', 'full', 'heavy'];
const OPTS = (model, delegate, numPoses) => ({
  baseOptions: { modelAssetPath: base + 'pose_landmarker_' + model + '.task', delegate },
  runningMode: 'VIDEO', numPoses,
  // a bit stricter than default: fewer "ghost" people, and re-detect sooner when tracking drifts (stops 2 people merging)
  minPoseDetectionConfidence: 0.55, minPosePresenceConfidence: 0.55, minTrackingConfidence: 0.6,
});

// pref: 'auto' | 'lite' | 'full' | 'heavy'. Auto = full model on GPU, lite on CPU, and steps down by itself if too slow.
export async function createTracker(numPoses = 3, onStatus = () => { }, pref = 'auto') {
  onStatus('Loading AI model… (पहली बार 10–20 सेकंड)');
  const fileset = await FilesetResolver.forVisionTasks(base + 'wasm');
  let lm = null, lastErr, delegate = null, model = null;
  const plan = [];
  if (pref === 'auto') plan.push(['GPU', 'full'], ['GPU', 'lite'], ['CPU', 'lite']);
  else plan.push(['GPU', pref], ['CPU', pref === 'heavy' ? 'full' : pref], ['CPU', 'lite']);
  for (const [d, m] of plan) {
    try {
      onStatus(`Loading AI (${m}, ${d})… पहली बार 10–20 सेकंड`);
      // GPU setup can hang on some phones: give it a time limit, then try the next option.
      lm = await Promise.race([PoseLandmarker.createFromOptions(fileset, OPTS(m, d, numPoses)),
        wait(d === 'GPU' ? (m === 'heavy' ? 30000 : 15000) : 40000).then(() => { throw new Error(d + ' AI load timeout'); })]);
      delegate = d; model = m;
      onStatus(`AI ready (${m}, ${d})`);
      break;
    } catch (e) { lastErr = e; console.warn('AI load failed', d, m, e); }
  }
  if (!lm) throw lastErr || new Error('Pose model failed');
  let lastTs = 0, ms = 0, n = 0, switching = false;
  const T = {
    get model() { return model; }, get delegate() { return delegate; }, get ms() { return ms; },
    detect(video) {
      if (video.readyState < 2 || !lm) return null;
      const t0 = performance.now();
      let ts = t0; if (ts <= lastTs) ts = lastTs + 1; lastTs = ts;
      const r = lm.detectForVideo(video, ts).landmarks || [];
      const d = performance.now() - t0; ms = n ? ms * 0.95 + d * 0.05 : d; n++;
      // Auto mode: if the phone can't keep up (>45 ms per frame ≈ under 22 fps), step down to a lighter model once.
      if (pref === 'auto' && n > 40 && ms > 45 && model !== 'lite' && !switching) T.use(MODELS[MODELS.indexOf(model) - 1]);
      return r;
    },
    async use(m) {
      if (switching || m === model) return;
      switching = true; onStatus(`Switching AI to ${m}…`);
      try {
        const nl = await PoseLandmarker.createFromOptions(fileset, OPTS(m, delegate, numPoses));
        const old = lm; lm = nl; model = m; n = 0; lastTs = 0; try { old.close(); } catch (e) { }
        onStatus(`AI ready (${m}, ${delegate})`);
      } catch (e) { console.warn('model switch failed', e); onStatus(`AI ready (${model}, ${delegate})`); }
      switching = false;
    },
    setNum(k) { numPoses = k; return lm.setOptions({ numPoses: k }); },
  };
  return T;
}

// Clothing colours (shirt + pants) of each person: lets the TV tell people apart, so a person walking past
// does not "become" the player. Reads a tiny 64×36 copy of the frame – about 1 ms.
let sc = null, sg = null;
export function sampleColors(video, landmarks) {
  if (!landmarks.length || video.readyState < 2) return [];
  try {
    if (!sc) { sc = document.createElement('canvas'); sc.width = 64; sc.height = 36; sg = sc.getContext('2d', { willReadFrequently: true }); }
    sg.drawImage(video, 0, 0, 64, 36);
    const px = sg.getImageData(0, 0, 64, 36).data;
    const avg = (x, y, r) => {
      let R = 0, G = 0, B = 0, c = 0;
      const cx = Math.round(x * 64), cy = Math.round(y * 36);
      for (let j = cy - r; j <= cy + r; j++) for (let i = cx - r; i <= cx + r; i++) {
        if (i < 0 || j < 0 || i >= 64 || j >= 36) continue;
        const o = (j * 64 + i) * 4; R += px[o]; G += px[o + 1]; B += px[o + 2]; c++;
      }
      return c ? [R / c, G / c, B / c] : null;
    };
    return landmarks.map(p => {
      const sh = { x: (p[11].x + p[12].x) / 2, y: (p[11].y + p[12].y) / 2 }, hp = { x: (p[23].x + p[24].x) / 2, y: (p[23].y + p[24].y) / 2 };
      const kn = { x: (p[25].x + p[26].x) / 2, y: (p[25].y + p[26].y) / 2 };
      const top = avg(sh.x + (hp.x - sh.x) * 0.4, sh.y + (hp.y - sh.y) * 0.4, 1);
      const bot = hp.y < 0.97 ? avg(hp.x + (kn.x - hp.x) * 0.45, hp.y + (kn.y - hp.y) * 0.45, 1) : null;
      if (!top) return null;
      return [...top, ...(bot || top)].map(Math.round).concat(bot ? 1 : 0);
    });
  } catch (e) { return []; }
}

// Mirror x so the screen acts like a mirror; pack to small ints for sending.
// Layout: [x,y,vis]*33 (x/y 0..1000, vis 0..100), then optional 7 colour values (shirt RGB, pants RGB, pants-seen flag).
export function pack(landmarks, colors) {
  return landmarks.map((p, i) => {
    const a = new Array(99);
    for (let k = 0; k < 33; k++) {
      const q = p[k];
      a[k * 3] = Math.round((1 - q.x) * 1000); a[k * 3 + 1] = Math.round(q.y * 1000); a[k * 3 + 2] = Math.round((q.visibility ?? 1) * 100);
    }
    if (colors && colors[i]) a.push(...colors[i]);
    return a;
  });
}

const BONES = [[11, 13], [13, 15], [12, 14], [14, 16], [11, 12], [23, 24], [11, 23], [12, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
// Draw mirrored preview with skeleton onto a canvas.
export function drawPreview(cv, video, packed, colors = ['#22e3ff', '#ff4fa3', '#ffe066']) {
  const g = cv.getContext('2d');
  const w = cv.width, h = cv.height;
  g.save(); g.translate(w, 0); g.scale(-1, 1);
  if (video.readyState >= 2) g.drawImage(video, 0, 0, w, h); else { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); }
  g.restore();
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, w, h);
  packed.forEach((a, i) => {
    g.strokeStyle = colors[i % colors.length]; g.lineWidth = Math.max(3, w / 120); g.lineCap = 'round';
    for (const [p, q] of BONES) {
      if (a[p * 3 + 2] < 30 || a[q * 3 + 2] < 30) continue;
      g.beginPath(); g.moveTo(a[p * 3] / 1000 * w, a[p * 3 + 1] / 1000 * h); g.lineTo(a[q * 3] / 1000 * w, a[q * 3 + 1] / 1000 * h); g.stroke();
    }
    g.fillStyle = colors[i % colors.length]; g.beginPath(); g.arc(a[0] / 1000 * w, a[1] / 1000 * h, w / 40, 0, 7); g.fill();
  });
}
