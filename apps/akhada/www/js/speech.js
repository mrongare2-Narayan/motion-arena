// Akhada – text to speech. In the Android app the voice comes from the phone's own TTS engine through the
// `AkhadaNative` bridge (Android WebView has no speechSynthesis). In a normal browser it uses speechSynthesis.
import { lang, isEn, HI } from './i18n.js';
const N = typeof window !== 'undefined' ? window.AkhadaNative : null;
const RATE = 1.05, PITCH = 0.9;
let id = 0, pending = null;

if (N && N.setLanguage) N.setLanguage(lang);
if (N) window.__ttsDone = (k) => { if (pending && pending.id === k) { const p = pending; pending = null; p.done(); } };

// A name typed in Hindi letters, for the English voice: मोहित → Mohit
const LAT = { अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n', ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n', प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh', ष: 'sh', स: 's', ह: 'h', ळ: 'l' };
const SIGN = { 'ा': 'a', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e', '्': '' };
export function latin(w) {
  const c = [...w.normalize('NFC')]; let o = '';
  c.forEach((x, i) => { const n = c[i + 1]; if (x in SIGN) o += SIGN[x]; else if (x === 'ं' || x === 'ँ') o += 'n'; else if (x === '़' || x === 'ः') return; else if (x in LAT) { o += LAT[x]; if (x >= 'क' && n && HI.test(n) && !(n in SIGN) && n !== '़') o += 'a'; } else o += x; });
  return o.replace(/(^|\s)([a-z])/g, (_, a, b) => a + b.toUpperCase());
}

let voice = null, vlang = '', waiting = false, now = lang;
function findVoice(l) {
  vlang = l;
  const vs = speechSynthesis.getVoices() || [];
  if (!vs.length && !waiting) { waiting = true; speechSynthesis.onvoiceschanged = () => { voice = null; findVoice(vlang); }; }
  voice = l === 'en' ? vs.find(v => /^en[-_]IN/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null
    : vs.find(v => /^hi[-_]IN/i.test(v.lang)) || vs.find(v => /^hi/i.test(v.lang)) || vs.find(v => /hindi/i.test(v.name)) || null;
  return voice;
}
export const canSpeak = () => (N ? N.canSpeak() : typeof window !== 'undefined' && !!window.speechSynthesis);
export function cancelSpeech() {
  pending = null;
  try { if (N) N.stopSpeaking(); else if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { }
}
// done() is called once when the line has been spoken (or failed).
// The user's own lines may be in Hindi while the app is in English: the voice follows the letters.
export function speak(text, done = () => { }) {
  const l = isEn && !HI.test(text) ? 'en' : 'hi';
  const k = ++id; pending = { id: k, done };
  const end = () => { if (pending && pending.id === k) { pending = null; done(); } };
  try {
    if (N) { if (l !== now && N.setLanguage) { now = l; N.setLanguage(l); } N.speak(k, text, RATE, PITCH); return; }
    const u = new SpeechSynthesisUtterance(text), v = (vlang === l && voice) || findVoice(l);
    u.lang = l === 'en' ? 'en-IN' : 'hi-IN'; if (v) u.voice = v; u.rate = RATE; u.pitch = PITCH; u.onend = u.onerror = end;
    speechSynthesis.speak(u);
  } catch (e) { setTimeout(end, 0); }
}
