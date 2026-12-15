// Match Manager – creates, loads, saves and lists matches. Owns the ScoringEngine of the active match.
// Persistence goes through a storage adapter (localStorage now, native storage later).
import { Emitter, uid, matchCode } from '../util.js';
import { ScoringEngine, normalizeConfig, summarize, replay } from '../core/scoring-engine.js';

export class MatchManager extends Emitter {
  constructor(storage) { super(); this.store = storage; this.match = null; this.engine = null; }

  async create(setup) {
    const config = normalizeConfig(setup);            // throws with a readable message on bad input
    const m = { id: uid(), code: matchCode(), title: setup.title || `${config.teams.A.name} vs ${config.teams.B.name}`, venue: setup.venue || '', createdAt: Date.now(), updatedAt: Date.now(), config, log: [] };
    this.match = m; this.engine = new ScoringEngine(config, []);
    await this.save(); await this.store.set('active', m.id);
    this.emit('change', this);
    return m;
  }
  async load(id) {
    const m = await this.store.get('match.' + id);
    if (!m) return null;
    this.match = m; this.engine = new ScoringEngine(m.config, m.log);
    await this.store.set('active', id);
    this.emit('change', this);
    return m;
  }
  async loadActive() { const id = await this.store.get('active'); return id ? this.load(id) : null; }
  async save() { if (!this.match) return; this.match.log = this.engine.log; this.match.updatedAt = Date.now(); await this.store.set('match.' + this.match.id, this.match); }
  async record(ev) { const e = this.engine.record(ev); await this.save(); this.emit('change', this, e); return e; }
  async undo() { const e = this.engine.undo(); await this.save(); this.emit('change', this, e); return e; }
  summary() { return this.engine ? this.engine.summary() : null; }
  snapshot() { const m = this.match; return m && { id: m.id, code: m.code, title: m.title, venue: m.venue, config: m.config, log: this.engine.log, updatedAt: m.updatedAt }; }

  async list() {
    const keys = await this.store.keys('match.');
    const out = [];
    for (const k of keys) {
      const m = await this.store.get(k); if (!m) continue;
      let s = null; try { s = summarize(replay(m.config, m.log)); } catch (e) { }
      out.push({ id: m.id, code: m.code, title: m.title, createdAt: m.createdAt, updatedAt: m.updatedAt, summary: s });
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  async remove(id) { await this.store.remove('match.' + id); if (this.match && this.match.id === id) { this.match = this.engine = null; await this.store.remove('active'); } }
  async saveDraft(d) { await this.store.set('draft', d); }
  async loadDraft() { return this.store.get('draft'); }
  async clearDraft() { await this.store.remove('draft'); }
}

// Viewers rebuild the match from the scorer's snapshot (config + event log) – same engine, same numbers.
export function engineFromSnapshot(snap) { return new ScoringEngine(snap.config, snap.log || []); }
