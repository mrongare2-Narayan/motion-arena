// Small shared helpers (no framework).
export class Emitter {
  constructor() { this._h = {}; }
  on(e, f) { (this._h[e] = this._h[e] || []).push(f); return () => this.off(e, f); }
  off(e, f) { this._h[e] = (this._h[e] || []).filter((x) => x !== f); }
  emit(e, ...a) { for (const f of (this._h[e] || []).slice()) { try { f(...a); } catch (err) { console.error('[cricket]', e, err); } } }
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const matchCode = () => String(Math.floor(100000 + Math.random() * 900000));
export function toast(msg, kind = '') {
  const t = h(`<div class="toast ${kind}">${esc(msg)}</div>`);
  document.body.appendChild(t); setTimeout(() => t.remove(), 3200);
}
