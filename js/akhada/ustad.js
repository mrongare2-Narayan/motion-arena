// Akhada – the Ustad's voice and coaching brain.
// Voice: Hindi text-to-speech, one line at a time (never talks over itself), most important line first,
// stale lines are dropped, safety lines cut in. Mute is saved.
// Coaching: counts reps out loud, pushes when you slow down ("अरे भाई कर, आखिरी है!"), praises extra reps,
// and NEVER pushes for more when the form is poor.
import { S } from '../engine.js';
import { AK, saveAK } from './plan.js';

const NUM = ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ', 'दस', 'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस', 'बीस', 'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस', 'उनतीस', 'तीस'];
export const numHi = (n) => NUM[n] || String(n);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

let hiVoice = null, voicesTried = false;
function findVoice() {
  if (!window.speechSynthesis) return null;
  const vs = speechSynthesis.getVoices() || [];
  if (!vs.length && !voicesTried) { voicesTried = true; try { speechSynthesis.onvoiceschanged = () => { hiVoice = null; findVoice(); }; } catch (e) { } }
  hiVoice = vs.find(v => /^hi[-_]IN/i.test(v.lang)) || vs.find(v => /^hi/i.test(v.lang)) || vs.find(v => /hindi/i.test(v.name)) || null;
  return hiVoice;
}

// pri: 5 safety · 4 setup/position · 3 not counted / form · 2 push · 1 count / praise
export class Voice {
  constructor() { this.q = []; this.speaking = false; this.cur = null; this.t = 0; this.lastSaid = new Map(); this.onLine = null; this.until = 0; }
  get muted() { return !!AK.mute || !S.voice; }
  toggleMute() { AK.mute = !AK.mute; saveAK(); if (AK.mute) this.stop(); return AK.mute; }
  stop() { this.q = []; try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { } this.speaking = false; this.cur = null; }
  // say(text, pri, opt): opt.key de-duplicates (same key not repeated within opt.gap seconds), opt.ttl drops stale lines
  say(text, pri = 2, opt = {}) {
    if (!text) return;
    const key = opt.key || text, gap = opt.gap ?? 3;
    if (this.t - (this.lastSaid.get(key) ?? -99) < gap) return;
    this.lastSaid.set(key, this.t);
    if (this.onLine) this.onLine(text, pri);
    if (this.muted || !window.speechSynthesis) { this.cur = { text, pri }; this.until = this.t + 1.6; return; }
    const item = { text, pri, born: this.t, ttl: opt.ttl ?? (pri >= 4 ? 6 : 2.5) };
    if (pri >= 5 && this.speaking && (!this.cur || this.cur.pri < 5)) { try { speechSynthesis.cancel(); } catch (e) { } this.speaking = false; this.q = []; }
    this.q = this.q.filter(x => x.pri >= pri || x.pri >= 4); // newer, more important lines push out older small talk
    this.q.push(item); this.q.sort((a, b) => b.pri - a.pri || a.born - b.born);
    if (this.q.length > 3) this.q.length = 3;
    this.pump();
  }
  pump() {
    if (this.speaking || !this.q.length) return;
    let it; do { it = this.q.shift(); } while (it && this.t - it.born > it.ttl && this.q.length);
    if (!it || this.t - it.born > it.ttl) return;
    try {
      const u = new SpeechSynthesisUtterance(it.text), v = hiVoice || findVoice();
      u.lang = 'hi-IN'; if (v) u.voice = v; u.rate = 1.05; u.pitch = 0.9;
      u.onend = u.onerror = () => { this.speaking = false; this.cur = null; setTimeout(() => this.pump(), 60); };
      this.speaking = true; this.cur = it; this.started = this.t;
      speechSynthesis.speak(u);
    } catch (e) { this.speaking = false; }
  }
  tick(dt) {
    this.t += dt;
    // safety net: some phones never fire onend
    if (this.speaking && this.t - this.started > 6) { this.speaking = false; this.cur = null; }
    if (!this.speaking) this.pump();
  }
  busy() { return this.speaking || this.q.length > 0; }
}

// ---------------- coaching for one set ----------------
const PUSH = ['अरे भाई कर!', 'चल चल, रुक मत!', 'हिम्मत रख, कर!', 'अरे भाई कर, कर!', 'उठा, उठा!'];
const PRAISE = ['शाबाश!', 'बहुत बढ़िया!', 'जय बजरंगबली!', 'वाह पहलवान!', 'एकदम सही!'];
const EXTRA = ['वाह! बढ़िया बढ़िया!', 'और एक हो सकता है!', 'शेर है तू!', 'बढ़िया, एक और!'];
export class SetCoach {
  constructor(voice, target, opt = {}) {
    this.v = voice; this.target = target; this.t = 0; this.lastRep = 0; this.times = []; this.recent = []; this.extra = 0;
    this.done = false; this.extraOpen = false; this.extraUntil = 0; this.allowExtra = opt.allowExtra !== false; this.pushT = -9; this.tempo = opt.tempo || 2.5;
    this.formHold = false; this.maxExtra = opt.maxExtra ?? 3;
  }
  // q: rep quality ('good','ok','partial','bad','unsafe','fast'); reps = counted so far
  onRep(e, reps) {
    const counted = e.q === 'good' || e.q === 'ok';
    this.recent.push(counted && e.q === 'good' ? 1 : counted ? 0.6 : 0); if (this.recent.length > 4) this.recent.shift();
    if (!counted) {
      this.v.say(e.hi || 'ये गिनती में नहीं', 3, { key: 'nc' + (e.hi || ''), gap: 2 });
      return;
    }
    if (this.lastRep) this.times.push(this.t - this.lastRep);
    this.lastRep = this.t;
    if (this.done) { // extra reps after the target
      this.extra++;
      this.v.say(this.extra >= this.maxExtra ? 'शाबाश पहलवान! बस, अब आराम।' : pick(EXTRA), 2, { gap: 0 });
      this.extraUntil = this.t + 5;
      return;
    }
    const left = this.target - reps;
    if (left <= 0) {
      this.done = true;
      const good = this.form() >= 0.8;
      if (good && this.allowExtra) { this.v.say('शाबाश! सेट पूरा। बढ़िया फ़ॉर्म, एक और हो सकता है?', 2, { gap: 0 }); this.extraOpen = true; this.extraUntil = this.t + 6; }
      else { this.v.say(good ? 'शाबाश! सेट पूरा।' : 'सेट पूरा। अगली बार फ़ॉर्म और साफ़।', 2, { gap: 0 }); this.extraUntil = this.t + 1.2; }
      return;
    }
    if (left === 1) this.v.say(`${numHi(reps)}। आखिरी है, कर!`, 2, { gap: 0 });
    else if (left === 2) this.v.say(`${numHi(reps)}। बस दो और!`, 2, { gap: 0 });
    else if (e.q === 'ok' && e.hi) this.v.say(`${numHi(reps)}। ${e.hi}`, 2, { gap: 0 });
    else if (reps % 5 === 0) this.v.say(`${numHi(reps)}। ${pick(PRAISE)}`, 1, { gap: 0 });
    else this.v.say(numHi(reps), 1, { gap: 0, ttl: 1.2 });
  }
  form() { return this.recent.length ? this.recent.reduce((a, b) => a + b, 0) / this.recent.length : 1; }
  // called every frame while the set runs; active = person visible and in position
  tick(dt, reps, active) {
    this.t += dt;
    if (!active || this.done) return;
    const avg = this.times.length ? this.times.reduce((a, b) => a + b, 0) / this.times.length : this.tempo * 1.3;
    const idle = this.t - (this.lastRep || 0), limit = Math.max(4, avg * 2.2);
    if (idle > limit && this.t - this.pushT > Math.max(4, avg * 1.5)) {
      this.pushT = this.t;
      if (this.form() < 0.55 && this.recent.length >= 2) { this.v.say('आराम से। पहले फ़ॉर्म, फिर गिनती।', 3, { key: 'formfirst', gap: 10 }); return; }
      const left = this.target - reps;
      this.v.say(left === 1 ? 'अरे भाई कर, आखिरी है!' : left === 2 ? 'बस दो और, कर!' : pick(PUSH), 2, { key: 'push', gap: 3 });
    }
  }
  // set finished? (target reached and the extra window closed)
  finished() { return this.done && this.t > this.extraUntil; }
}
