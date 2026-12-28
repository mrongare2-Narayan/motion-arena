// Akhada – the Ustad's voice and coaching brain.
// Voice: Hindi text-to-speech, one line at a time (never talks over itself), most important line first,
// stale lines are dropped, safety lines cut in. Mute is saved.
// Coaching: counts reps out loud, pushes when you slow down ("चलो, आखिरी है!"), praises extra reps,
// and NEVER pushes for more when the form is poor.
import { _t, isEn, HI } from './i18n.js';
import { S } from './engine.js';
import { speak, cancelSpeech, canSpeak, latin } from './speech.js';
import { AK, saveAK } from './plan.js';

const NUM = [_t('शून्य'), _t('एक'), _t('दो'), _t('तीन'), _t('चार'), _t('पाँच'), _t('छह'), _t('सात'), _t('आठ'), _t('नौ'), _t('दस'), _t('ग्यारह'), _t('बारह'), _t('तेरह'), _t('चौदह'), _t('पंद्रह'), _t('सोलह'), _t('सत्रह'), _t('अठारह'), _t('उन्नीस'), _t('बीस'), _t('इक्कीस'), _t('बाईस'), _t('तेईस'), _t('चौबीस'), _t('पच्चीस'), _t('छब्बीस'), _t('सत्ताईस'), _t('अट्ठाईस'), _t('उनतीस'), _t('तीस')];
export const numHi = (n) => NUM[n] || String(n);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// pri: 5 safety · 4 setup/position · 3 not counted / form · 2 push · 1 count / praise
export class Voice {
  constructor() { this.q = []; this.speaking = false; this.cur = null; this.t = 0; this.lastSaid = new Map(); this.onLine = null; this.until = 0; this.named = -99; this.owned = -99; this.bag = []; }
  get muted() { return !!AK.mute || !S.voice; }
  toggleMute() { AK.mute = !AK.mute; saveAK(); if (AK.mute) this.stop(); return AK.mute; }
  stop() { this.q = []; cancelSpeech(); this.speaking = false; this.cur = null; }
  // call(text): the same line with the name of the person in front, "मोहित, एक और, चलो!". chance < 1: only now and then, and not twice in a row
  call(text, chance = 1) {
    if (!AK.name || !text || (chance < 1 && (this.t - this.named < 7 || Math.random() > chance))) return text;
    this.named = this.t; return `${isEn && HI.test(AK.name) && !HI.test(text) ? latin(AK.name) : AK.name}, ${text}`;
  }
  // own(): one of the lines the user wrote, in random order (every line once before any comes back); null when it is too soon for another
  own(gap = 14) {
    if (!AK.lines.length || this.t - this.owned < gap) return null;
    if (!this.bag.length) { this.bag = AK.lines.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]); if (this.bag.length > 1 && this.bag[0] === this.lastOwn) this.bag.push(this.bag.shift()); }
    this.owned = this.t; this.lastOwn = this.bag.shift(); return this.call(this.lastOwn, 0.6);
  }
  // say(text, pri, opt): opt.key de-duplicates (same key not repeated within opt.gap seconds), opt.ttl drops stale lines
  say(text, pri = 2, opt = {}) {
    if (!text) return;
    const key = opt.key || text, gap = opt.gap ?? 3;
    if (this.t - (this.lastSaid.get(key) ?? -99) < gap) return;
    this.lastSaid.set(key, this.t);
    if (this.onLine) this.onLine(text, pri);
    if (this.muted || !canSpeak()) { this.cur = { text, pri }; this.until = this.t + 1.6; return; }
    const item = { text, pri, born: this.t, ttl: opt.ttl ?? (pri >= 4 ? 6 : 2.5) };
    if (pri >= 5 && this.speaking && (!this.cur || this.cur.pri < 5)) { cancelSpeech(); this.speaking = false; this.q = []; }
    this.q = this.q.filter(x => x.pri >= pri || x.pri >= 4); // newer, more important lines push out older small talk
    this.q.push(item); this.q.sort((a, b) => b.pri - a.pri || a.born - b.born);
    if (this.q.length > 3) this.q.length = 3;
    this.pump();
  }
  pump() {
    if (this.speaking || !this.q.length) return;
    let it; do { it = this.q.shift(); } while (it && this.t - it.born > it.ttl && this.q.length);
    if (!it || this.t - it.born > it.ttl) return;
    this.speaking = true; this.cur = it; this.started = this.t;
    speak(it.text, () => { if (this.cur !== it) return; this.speaking = false; this.cur = null; setTimeout(() => this.pump(), 60); });
  }
  tick(dt) {
    this.t += dt;
    // safety net: some phones never fire onend
    if (this.speaking && this.t - this.started > Math.max(6, this.cur ? this.cur.text.length * 0.13 : 0)) { this.speaking = false; this.cur = null; }
    if (!this.speaking) this.pump();
  }
  busy() { return this.speaking || this.q.length > 0; }
}

// ---------------- coaching for one set ----------------
const PUSH = [_t('चलो, रुको मत!'), _t('हिम्मत रखो, करो!'), _t('हो जाएगा, चलो!'), _t('एक और, चलो!'), _t('शाबाश, लगे रहो!')];
const PRAISE = [_t('शाबाश!'), _t('बहुत बढ़िया!'), _t('जय बजरंगबली!'), _t('वाह पहलवान!'), _t('एकदम सही!')];
const EXTRA = [_t('वाह! बढ़िया बढ़िया!'), _t('और एक हो सकता है!'), _t('कमाल कर दिया!'), _t('बढ़िया, एक और!')];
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
      this.v.say(this.v.call(e.hi || _t('ये गिनती में नहीं'), 0.4), 3, { key: 'nc' + (e.hi || ''), gap: 2 });
      return;
    }
    if (this.lastRep) this.times.push(this.t - this.lastRep);
    this.lastRep = this.t;
    if (this.full) return; // enough extra reps: the set is closing
    if (this.done) { // extra reps after the target
      this.extra++;
      this.v.say(this.extra >= this.maxExtra ? this.v.call(_t('शाबाश पहलवान! बस, अब आराम।')) : this.v.call(pick(EXTRA)), 2, { gap: 0 });
      this.extraUntil = this.t + (this.extra >= this.maxExtra ? 1.5 : 5);
      if (this.extra >= this.maxExtra) this.full = true;
      return;
    }
    const left = this.target - reps;
    if (left <= 0) {
      this.done = true;
      const good = this.form() >= 0.8;
      if (good && this.allowExtra) { this.v.say(this.v.call(_t('शाबाश! सेट पूरा। बढ़िया फ़ॉर्म, एक और हो सकता है?')), 2, { gap: 0 }); this.extraOpen = true; this.extraUntil = this.t + 6; }
      else { this.v.say(this.v.call(good ? _t('शाबाश! सेट पूरा।') : _t('सेट पूरा। अगली बार फ़ॉर्म और साफ़।')), 2, { gap: 0 }); this.extraUntil = this.t + 1.2; }
      return;
    }
    const n = (x) => `${numHi(reps)}${isEn ? '.' : '।'} ${x}`, half = reps === Math.ceil(this.target / 2) && this.target >= 6 && this.form() >= 0.6 ? this.v.own() : null;
    if (left === 1) this.v.say(n(this.v.call(_t('आखिरी है, चलो!'))), 2, { gap: 0 });
    else if (left === 2) this.v.say(n(this.v.call(_t('बस दो और!'))), 2, { gap: 0 });
    else if (half) this.v.say(n(half), 2, { gap: 0 });
    else if (e.q === 'ok' && e.hi) this.v.say(_t`${numHi(reps)}। ${e.hi}`, 2, { gap: 0 });
    else if (reps % 5 === 0) this.v.say(n(this.v.call(pick(PRAISE))), 1, { gap: 0 });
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
      if (this.form() < 0.55 && this.recent.length >= 2) { this.v.say(this.v.call(_t('आराम से। पहले फ़ॉर्म, फिर गिनती।')), 3, { key: 'formfirst', gap: 10 }); return; }
      const left = this.target - reps;
      this.v.say((Math.random() < 0.5 && this.v.own()) || this.v.call(left === 1 ? _t('चलो, आखिरी है!') : left === 2 ? _t('बस दो और!') : pick(PUSH)), 2, { key: 'push', gap: 3 });
    }
  }
  // set finished? (target reached and the extra window closed)
  finished() { return this.done && this.t > this.extraUntil; }
}
