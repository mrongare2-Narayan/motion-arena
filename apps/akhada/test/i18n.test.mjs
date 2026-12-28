// Run: node apps/akhada/test/i18n.test.mjs [--list] — every Hindi line in the app has an English version, and no Hindi is left in English mode.
import { readFileSync, readdirSync } from 'node:fs';
const mem = new Map([['akhada_app', '{"lang":"en"}']]); globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
const { EN } = await import('../www/js/en.js'), { HI, pieces, localize, _t } = await import('../www/js/i18n.js');
let fails = 0; const missing = new Set(), used = new Set(), ok = (c, m) => { if (!c) { fails++; console.log('✗ FAIL', m); } }, need = (k) => { used.add(k); if (!(k in EN)) missing.add(k); };
// 1) lines in the code: _t('…') and _t`…`; a Hindi string without _t is an error
const DATA = ['moves.js', 'library2.js', 'plan.js', 'guru.js', 'body.js', 'marker.js'], dir = new URL('../www/js/', import.meta.url);
function scan(src, file) {
  let i = 0; const cook = (x) => x.replace(/\\(.)/gs, '$1'), tagged = () => src.slice(i - 2, i) === '_t', called = () => src.slice(i - 3, i) === '_t(';
  const code = (end) => {
    while (i < src.length) {
      const c = src[i];
      if (c === end) return; if (c === '{') { i++; code('}'); i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 2; continue; }
      if (c === '/' && /[(,=:&|!?{;]\s*$/.test(src.slice(Math.max(0, i - 6), i))) { let cls = false; i++; while (cls || src[i] !== '/') { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; } i++; continue; }
      if (c === "'" || c === '"') { const t = called(); let j = i + 1; while (src[j] !== c) j += src[j] === '\\' ? 2 : 1; const v = cook(src.slice(i + 1, j)); if (HI.test(v) && [...v].length > 1) { /* single letters: the letter table in speech.js */ if (t && v.includes('<')) pieces(v, k => (need(k), k)); else if (t) need(v); else ok(false, `${file}: not translated: ${v}`); } i = j + 1; continue; }
      if (c === '`') {
        const t = tagged(), q = []; let s = ''; i++;
        while (src[i] !== '`') { if (src[i] === '\\') { s += src.slice(i, i + 2); i += 2; } else if (src[i] === '$' && src[i + 1] === '{') { q.push(cook(s)); s = ''; i += 2; code('}'); i++; } else s += src[i++]; }
        q.push(cook(s)); i++;
        if (q.some(x => HI.test(x))) { if (!t) ok(false, `${file}: not translated: ${q.join('…').slice(0, 80)}`); else if (q.some(x => /[<>]/.test(x))) q.forEach(x => pieces(x, k => (need(k), k))); else need(q.reduce((a, x, k) => a + `{${k - 1}}` + x)); }
        continue;
      }
      i++;
    }
  };
  code(null);
}
for (const f of readdirSync(dir)) if (f.endsWith('.js') && !DATA.includes(f) && !['en.js', 'i18n.js'].includes(f)) scan(readFileSync(new URL(f, dir), 'utf8'), f);
// 2) data files
const P = await import('../www/js/plan.js'), M = await import('../www/js/moves.js'), G = await import('../www/js/guru.js'), B = await import('../www/js/body.js'), C = await import('../www/js/marker.js');
const roots = [M.MOVES, M.SECTIONS, M.LEVELS, P.PROGRAMS, P.PAIN_NAMES, G.EQUIP, B.MUSCLES, C.MARKER_COLORS];
const walk = (o, f, seen = new Set()) => { if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o); for (const k of Object.keys(o)) if (typeof o[k] === 'string') { if (HI.test(o[k])) f(o[k], o, k); } else walk(o[k], f, seen); };
roots.forEach(r => walk(r, (x, o, k) => { if (k === 'hi' && (o.en || o.name)) used.add(x); else need(x); }));
localize(...roots); roots.forEach(r => walk(r, (x) => { if (used.has(x) && !missing.has(x)) ok(false, 'left in Hindi: ' + x); }));
for (const [k, v] of Object.entries(EN)) { ok(!HI.test(v), 'Hindi in the English of: ' + k); ok(used.has(k), 'not used any more: ' + k); ok((k.match(/\{\d\}/g) || []).sort().join() === (v.match(/\{\d\}/g) || []).sort().join(), 'values differ: ' + k); }
if (process.argv[2] === '--list') { console.log(JSON.stringify([...missing], null, 0).replace(/","/g, '",\n"')); process.exit(); }
ok(!missing.size, `${missing.size} lines have no English, e.g. ${[...missing].slice(0, 5).join(' | ')}`);
console.log(fails ? `${fails} failed` : `✓ ${used.size} lines in Hindi and English`); process.exit(fails ? 1 : 0);
