// Akhada – text to speech. In the Android app the voice comes from the phone's own TTS engine through the
// `AkhadaNative` bridge (Android WebView has no speechSynthesis). In a normal browser it uses speechSynthesis.
const N = typeof window !== 'undefined' ? window.AkhadaNative : null;
const RATE = 1.05, PITCH = 0.9;
let id = 0, pending = null;

if (N) window.__ttsDone = (k) => { if (pending && pending.id === k) { const p = pending; pending = null; p.done(); } };

let hiVoice = null, waiting = false;
function findVoice() {
  const vs = speechSynthesis.getVoices() || [];
  if (!vs.length && !waiting) { waiting = true; speechSynthesis.onvoiceschanged = () => { hiVoice = null; findVoice(); }; }
  hiVoice = vs.find(v => /^hi[-_]IN/i.test(v.lang)) || vs.find(v => /^hi/i.test(v.lang)) || vs.find(v => /hindi/i.test(v.name)) || null;
  return hiVoice;
}
export const canSpeak = () => (N ? N.canSpeak() : typeof window !== 'undefined' && !!window.speechSynthesis);
export function cancelSpeech() {
  pending = null;
  try { if (N) N.stopSpeaking(); else if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { }
}
// done() is called once when the line has been spoken (or failed).
export function speak(text, done = () => { }) {
  const k = ++id; pending = { id: k, done };
  const end = () => { if (pending && pending.id === k) { pending = null; done(); } };
  try {
    if (N) { N.speak(k, text, RATE, PITCH); return; }
    const u = new SpeechSynthesisUtterance(text), v = hiVoice || findVoice();
    u.lang = 'hi-IN'; if (v) u.voice = v; u.rate = RATE; u.pitch = PITCH; u.onend = u.onerror = end;
    speechSynthesis.speak(u);
  } catch (e) { setTimeout(end, 0); }
}
