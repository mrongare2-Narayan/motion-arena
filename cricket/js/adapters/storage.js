// Persistent storage adapter. The app only talks to this interface:
//   get(key) → Promise<value|null>, set(key, value), remove(key), keys(prefix) → Promise<string[]>
// LocalStorageAdapter works in every browser and inside a Capacitor WebView; a native app can swap in
// a Capacitor Preferences / SQLite adapter with the same four methods.
export class LocalStorageAdapter {
  constructor(prefix = 'cl.') { this.p = prefix; }
  async get(k) { try { const v = localStorage.getItem(this.p + k); return v == null ? null : JSON.parse(v); } catch (e) { return null; } }
  async set(k, v) { try { localStorage.setItem(this.p + k, JSON.stringify(v)); } catch (e) { console.warn('[cricket] storage full?', e); throw e; } }
  async remove(k) { try { localStorage.removeItem(this.p + k); } catch (e) { } }
  async keys(prefix = '') { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(this.p + prefix)) out.push(k.slice(this.p.length)); } } catch (e) { } return out; }
}
export class MemoryStorageAdapter {
  constructor() { this.m = new Map(); }
  async get(k) { return this.m.has(k) ? JSON.parse(this.m.get(k)) : null; }
  async set(k, v) { this.m.set(k, JSON.stringify(v)); }
  async remove(k) { this.m.delete(k); }
  async keys(prefix = '') { return [...this.m.keys()].filter((k) => k.startsWith(prefix)); }
}
