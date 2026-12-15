// DEMO signaling adapter – NOT real networking.
// Connects tabs/windows of the SAME browser on the SAME device using BroadcastChannel, so the scoring
// console, viewer screen and score sync can be tried without internet or a second phone.
// It cannot carry video (MediaStreams can't cross tabs), so supportsMedia = false and the UI says so.
import { Emitter, uid } from '../util.js';

class LocalChannel extends Emitter {
  constructor(bus, me, peer, cid, meta) { super(); Object.assign(this, { bus, me, peer, cid, meta, open: false }); }
  send(d) { if (this.open) this.bus.post({ k: 'data', cid: this.cid, to: this.peer, from: this.me, d }); }
  close() { if (!this.open) return; this.open = false; this.bus.post({ k: 'close', cid: this.cid, to: this.peer, from: this.me }); this.emit('close'); }
}

export class LocalDemoAdapter extends Emitter {
  constructor() { super(); this.supportsMedia = false; this.label = 'DEMO – same browser only'; this.chans = new Map(); this.id = null; }
  open(id) {
    this.destroy();
    this.id = id || 'local-' + uid();
    this.bc = new BroadcastChannel('cricket-live-demo');
    this.bc.onmessage = (ev) => this._on(ev.data);
    this.post = (m) => this.bc.postMessage(m);
    setTimeout(() => this.emit('status', 'online'), 0);
    return Promise.resolve(this.id);
  }
  _on(m) {
    if (m.to !== this.id) return;
    if (m.k === 'conn') {
      const ch = new LocalChannel(this, this.id, m.from, m.cid, m.meta || {});
      this.chans.set(m.cid, ch); ch.open = true;
      this.post({ k: 'ack', cid: m.cid, to: m.from, from: this.id });
      this.emit('connection', ch); setTimeout(() => ch.emit('open'), 0);
    } else if (m.k === 'ack') { const ch = this.chans.get(m.cid); if (ch && !ch.open) { ch.open = true; clearTimeout(ch._t); ch.emit('open'); } }
    else if (m.k === 'data') { const ch = this.chans.get(m.cid); if (ch) ch.emit('data', m.d); }
    else if (m.k === 'close') { const ch = this.chans.get(m.cid); if (ch) { ch.open = false; this.chans.delete(m.cid); ch.emit('close'); } }
  }
  isOpen() { return !!this.bc; }
  connect(id, meta) {
    const cid = uid(), ch = new LocalChannel(this, this.id, id, cid, meta);
    this.chans.set(cid, ch);
    this.post({ k: 'conn', cid, to: id, from: this.id, meta });
    ch._t = setTimeout(() => { if (!ch.open) { this.chans.delete(cid); ch.emit('error', { type: 'peer-unavailable' }); ch.emit('close'); } }, 2500);
    return ch;
  }
  call() { throw new Error('Demo mode cannot send video between tabs'); }
  destroy() {
    for (const ch of this.chans.values()) ch.close();
    this.chans.clear();
    if (this.bc) { this.bc.close(); this.bc = null; }
  }
}
