// Motion Arena – mantra list + voice check for "Dhanush: Astra Shakti".
// The player reads a short mantra aloud; we listen with the browser's speech recognition (Hindi) and fuzzy-match it.
// Where speech recognition is missing (Firefox, some TV browsers) we fall back to "speak loudly" (mic level) and
// finally to pose-only, so the game never gets stuck.
import { S } from './engine.js';

// pose = key in engine POSES. tier 1 = short (waves), tier 2 = longer (boss).
export const MANTRAS = [
  { id: 'surya', dev: 'ॐ सूर्याय नमः', rom: 'Om Sūryāya Namaḥ', mean: 'Salutations to the Sun', meanHi: 'सूर्य देव को नमस्कार', pose: 'prayer', astra: 'surya', tier: 1 },
  { id: 'agni', dev: 'ॐ अग्नये नमः', rom: 'Om Agnaye Namaḥ', mean: 'Salutations to Agni, the sacred fire', meanHi: 'अग्नि देव को नमस्कार', pose: 'armsUp', astra: 'agni', tier: 1 },
  { id: 'varuna', dev: 'ॐ वरुणाय नमः', rom: 'Om Varuṇāya Namaḥ', mean: 'Salutations to Varuna, lord of the waters', meanHi: 'वरुण देव को नमस्कार', pose: 'tpose', astra: 'varuna', tier: 1 },
  { id: 'vayu', dev: 'ॐ वायवे नमः', rom: 'Om Vāyave Namaḥ', mean: 'Salutations to Vayu, the wind', meanHi: 'वायु देव को नमस्कार', pose: 'star', astra: 'vayu', tier: 1 },
  { id: 'shiva', dev: 'ॐ नमः शिवाय', rom: 'Om Namaḥ Śivāya', mean: 'I bow to Shiva', meanHi: 'शिव को नमन', pose: 'mountain', astra: 'trishul', tier: 1 },
  { id: 'vasudeva', dev: 'ॐ नमो भगवते वासुदेवाय', rom: 'Om Namo Bhagavate Vāsudevāya', mean: 'I bow to Lord Vasudeva (Shri Krishna)', meanHi: 'भगवान वासुदेव को नमन', pose: 'warrior', astra: 'chakra', tier: 2 },
  { id: 'gita48', dev: 'परित्राणाय साधूनां विनाशाय च दुष्कृताम्', rom: 'Paritrāṇāya sādhūnāṁ vināśāya ca duṣkṛtām', mean: 'To protect the good and end the wicked (Gita 4.8)', meanHi: 'सज्जनों की रक्षा और दुष्टों के विनाश के लिए (गीता 4.8)', pose: 'warrior', astra: 'dharma', tier: 2 },
  { id: 'gita223', dev: 'नैनं छिन्दन्ति शस्त्राणि नैनं दहति पावकः', rom: 'Nainaṁ chindanti śastrāṇi nainaṁ dahati pāvakaḥ', mean: 'Weapons cannot cut the soul, fire cannot burn it (Gita 2.23)', meanHi: 'आत्मा को शस्त्र नहीं काटते, आग नहीं जलाती (गीता 2.23)', pose: 'mountain', astra: 'kavach', tier: 2 },
  { id: 'gita247', dev: 'कर्मण्येवाधिकारस्ते मा फलेषु कदाचन', rom: 'Karmaṇy-evādhikāras te mā phaleṣu kadācana', mean: 'Your right is to your work, never to its fruits (Gita 2.47)', meanHi: 'कर्म पर तुम्हारा अधिकार है, फल पर नहीं (गीता 2.47)', pose: 'prayer', astra: 'surya', tier: 2 },
];

// ---------- Devanagari → rough Latin, then a loose "sound key" so different spellings compare well ----------
const VOW = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ii', 'उ': 'u', 'ऊ': 'uu', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o', 'ऍ': 'e' };
const MAT = { 'ा': 'aa', 'ि': 'i', 'ी': 'ii', 'ु': 'u', 'ू': 'uu', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॅ': 'e', 'ॉ': 'o' };
const CON = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v',
  'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h', 'ळ': 'l',
};
export function toRoman(s) {
  let o = '';
  const a = [...String(s).normalize('NFC')];
  for (let i = 0; i < a.length; i++) {
    const c = a[i];
    if (c === 'ॐ') { o += 'om'; continue; }
    if (VOW[c]) { o += VOW[c]; continue; }
    if (CON[c]) {
      o += CON[c];
      let j = i + 1; while (a[j] === '़') j++;
      const nx = a[j];
      if (MAT[nx]) { o += MAT[nx]; i = j; }
      else if (nx === '्') i = j;
      else { o += 'a'; i = j - 1; }
      continue;
    }
    if (c === 'ं') { o += 'm'; continue; }
    if (c === 'ँ') { o += 'n'; continue; }
    if (c === 'ः') { o += 'h'; continue; }
    if (c === '़' || c === '्') continue;
    o += c;
  }
  return o;
}
// loose sound key: no spaces, no 'h', long/short vowels merged, schwa at word end dropped
export function soundKey(s) {
  const r = toRoman(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ');
  return r.split(' ').filter(Boolean).map(w => {
    w = w.replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/w/g, 'v').replace(/z/g, 'j').replace(/ph/g, 'f').replace(/sh/g, 's').replace(/ch/g, 'c').replace(/x/g, 'ks')
      .replace(/h/g, '').replace(/(.)\1+/g, '$1');
    if (w.length > 2 && w.endsWith('a')) w = w.slice(0, -1);
    if (w === 'aum' || w === 'um' || w === 'on') w = 'om';
    return w;
  }).join('');
}
// how much of the target is found inside what was heard (0..1). Extra words before/after don't hurt.
export function matchScore(heard, targetKey) {
  const h = soundKey(heard), t = targetKey, m = t.length, n = h.length;
  if (!m || !n) return 0;
  let prev = new Array(n + 1).fill(0), cur = new Array(n + 1);
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (t[i - 1] === h[j - 1] ? 0 : 1));
    [prev, cur] = [cur, prev];
  }
  return Math.max(0, 1 - Math.min(...prev) / m);
}
export const passMark = (key) => key.length <= 16 ? 0.72 : 0.58;

// ---------- speaking the mantra (so children can repeat it) ----------
export function recite(text, done) {
  let fired = false; const fin = () => { if (!fired) { fired = true; done && done(); } };
  if (!S.voice || !window.speechSynthesis) { setTimeout(fin, 300); return; }
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'hi-IN'; u.rate = 0.8;
    const v = speechSynthesis.getVoices().find(x => /^hi/i.test(x.lang)); if (v) u.voice = v;
    u.onend = fin; u.onerror = fin; speechSynthesis.speak(u);
    setTimeout(fin, 900 + text.length * 120); // some TV browsers never fire onend
  } catch (e) { fin(); }
}

const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;

// ---------- the listener ----------
// mode: 'speech' (words checked) · 'loud' (just speak aloud – mic level) · 'none' (no mic: pose only)
// Note: on Android the speech recogniser needs the mic for itself, so the level meter is only opened when speech
// recognition is not used.
export class Voice {
  constructor(link = {}) {
    this.link = link;            // { phones(): number, send(msg) } – phones connected to the TV (TV + phone mode)
    this.active = false; this.heard = ''; this.score = 0; this.ok = false; this.level = 0; this.loudT = 0;
    this.where = ''; this.id = 0; this.rec = null; this.localBad = !SR(); this.remoteBad = false; this.remoteReady = false;
    this.an = null; this.forceLoud = false; this.t = 0;
  }
  get localOk() { return !this.localBad; }
  get remoteOk() { return this.link.phones && this.link.phones() > 0 && !this.remoteBad; }
  get mode() {
    if (!this.forceLoud && (this.localOk || this.remoteOk)) return 'speech';
    return this.an || this.micPossible ? 'loud' : 'none';
  }
  get micPossible() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && !this.micErr; }
  // ask for the microphone early (the permission prompt appears while the player is still near the device)
  async prep() {
    if (this.link.send) this.link.send({ t: 'micPrep' });
    if (!this.micPossible || this._prepped) return;
    this._prepped = true;
    if (this.localOk) {
      try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach(t => t.stop()); }
      catch (e) { this.micErr = e && e.name; this.localBad = true; }
    }
  }
  async openMic() {
    if (this.an || this._opening || !this.micPossible) return;
    this._opening = true;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const AC = new (window.AudioContext || window.webkitAudioContext)();
      const src = AC.createMediaStreamSource(this.stream), an = AC.createAnalyser(); an.fftSize = 1024; src.connect(an);
      this.ac = AC; this.an = an; this.buf = new Float32Array(an.fftSize);
    } catch (e) { this.micErr = (e && e.name) || 'mic'; }
    this._opening = false;
  }
  closeMic() { try { this.stream && this.stream.getTracks().forEach(t => t.stop()); this.ac && this.ac.close(); } catch (e) { } this.an = null; this.stream = null; this.ac = null; }
  // lowBar = just speak aloud (used after two misses, so nobody gets stuck)
  start(m, lowBar = false) {
    this.stop();
    this.m = m; this.key = soundKey(m.dev); this.bar = passMark(this.key);
    this.active = true; this.heard = ''; this.finals = ''; this.score = 0; this.ok = false; this.loudT = 0; this.id++; this.t = 0;
    this.forceLoud = lowBar; this.remoteReady = false; this.where = '';
    if (this.mode !== 'speech') return;
    if (this.an) this.closeMic();
    if (this.remoteOk) { this.link.send({ t: 'listen', id: this.id, lang: 'hi-IN' }); this.where = 'phone'; }
    if (this.localOk) this.startLocal();
  }
  startLocal() {
    const R = SR(); if (!R || !this.active) return;
    let r;
    try { r = new R(); } catch (e) { this.localBad = true; return; }
    this.rec = r; r.lang = 'hi-IN'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 5;
    const myId = this.id;
    r.onresult = (ev) => {
      if (myId !== this.id) return;
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i], alts = [...res].map(a => a.transcript);
        this.take(alts);
        if (res.isFinal) this.finals += ' ' + alts[0];
      }
      if (!this.remoteReady) this.where = 'here';
    };
    r.onerror = (e) => { if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network', 'language-not-supported'].includes(e.error)) { this.localBad = true; this.localErr = e.error; } };
    r.onend = () => { if (this.rec === r && this.active && !this.localBad && !this.ok) setTimeout(() => { if (this.rec === r && this.active) { try { r.start(); } catch (e) { } } }, 200); };
    try { r.start(); } catch (e) { this.localBad = true; }
  }
  // alts: alternative transcripts for the current phrase
  take(alts) {
    for (const a of alts) {
      const sc = Math.max(matchScore(a, this.key), matchScore(this.finals + ' ' + a, this.key));
      if (sc > this.score) this.score = sc;
    }
    if (alts[0]) this.heard = alts[0];
    if (this.score >= this.bar) this.ok = true;
  }
  // from a phone: {t:'heard', id, ready} · {t:'heard', id, alts:[...], fin} · {t:'heard', id, err}
  onRemote(d) {
    if (!this.active || d.id !== this.id) return;
    if (d.ready) { this.remoteReady = true; return; }
    if (d.err) { if (d.err !== 'no-speech' && d.err !== 'aborted') this.remoteBad = true; return; }
    this.remoteReady = true; this.where = 'phone';
    if (Array.isArray(d.alts)) this.take(d.alts.map(String).slice(0, 5));
    if (d.fin && d.alts && d.alts[0]) this.finals += ' ' + d.alts[0];
  }
  update(dt) {
    if (!this.active) return;
    this.t += dt;
    // a phone that never answers (old page cached) doesn't count
    if (this.where === 'phone' && !this.remoteReady && this.t > 5) { this.remoteBad = true; this.where = this.localOk ? 'here' : ''; }
    const mode = this.mode;
    if (mode === 'loud' && !this.an) this.openMic();
    if (this.an) {
      this.an.getFloatTimeDomainData(this.buf);
      let s = 0; for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i];
      this.level = Math.min(1, Math.sqrt(s / this.buf.length) * 12);
    } else this.level = 0;
    if (mode === 'loud') {
      if (this.level > 0.18) this.loudT += dt;
      this.score = Math.min(1, this.loudT / this.loudNeed());
      if (this.loudT >= this.loudNeed()) this.ok = true;
    }
  }
  loudNeed() { return this.key && this.key.length > 16 ? 2.2 : 1.3; }
  stop() {
    const was = this.active; this.active = false;
    if (this.rec) { const r = this.rec; this.rec = null; try { r.abort(); } catch (e) { } }
    if (was && this.link.send) this.link.send({ t: 'unlisten' });
  }
}
