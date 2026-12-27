// Akhada – Hindi or English. The source text is Hindi; en.js holds the English for every line (key = the Hindi line).
//   _t('शुरू!')                 one line
//   _t`सेट ${n}, ${r} बार।`      a line with values: its key is 'सेट {0}, {1} बार।'
//   _t`<p>होम</p>`              HTML: every piece of text between the tags is its own key
//   localize(MOVES, …)          data files keep their Hindi `hi` fields; in English mode they are replaced once at start
// Changing the language saves it and loads the page again. test/i18n.test.mjs checks that nothing is left untranslated.
import { EN } from './en.js';

const saved = (() => { try { return JSON.parse(localStorage.getItem('akhada_app') || '{}'); } catch (e) { return {}; } })();
// people who used the app before there was a choice keep Hindi; a new user starts in the phone's language and can change it on the first screen
export const lang = saved.lang || (saved.ok18 ? 'hi' : typeof navigator !== 'undefined' && /^(hi|mr|ne|bho|mai)/i.test(navigator.language || '') ? 'hi' : typeof document === 'undefined' ? 'hi' : 'en');
export const isEn = lang === 'en', locale = isEn ? 'en-IN' : 'hi-IN';
export const HI = /[\u0900-\u097F]/;
const word = (s) => EN[s] ?? s;
// text pieces of an HTML template, with the space around them kept outside the key
export const pieces = (html, f) => html.replace(/[^<>"=]*[\u0900-\u097F][^<>"=]*/g, (m) => { const a = /^\s*/.exec(m)[0], b = /\s*$/.exec(m)[0]; return a + f(m.slice(a.length, m.length - b.length)) + b; });
export function _t(s, ...v) {
  if (typeof s === 'string') return !isEn ? s : s.includes('<') ? pieces(s, word) : word(s);
  const fill = (k) => k.replace(/\{(\d+)\}/g, (_, i) => v[i]);
  if (!isEn) return s.reduce((a, x, i) => a + v[i - 1] + x);
  if (s.some(x => /[<>]/.test(x))) return s.map(x => pieces(x, word)).reduce((a, x, i) => a + v[i - 1] + x);
  return fill(word(s.reduce((a, x, i) => a + `{${i - 1}}` + x)));
}
export function localize(...roots) {
  if (!isEn) return; const seen = new Set();
  const walk = (o) => {
    if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o);
    for (const k of Object.keys(o)) { const x = o[k]; if (typeof x === 'string') { if (HI.test(x)) o[k] = (k === 'hi' && (o.en || o.name)) || EN[x] || x; } else walk(x); }
  };
  roots.forEach(walk);
}
