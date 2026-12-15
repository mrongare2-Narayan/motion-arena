// Camera Manager
//  • LocalCamera – the camera on THIS device (camera phone, or the scorer's own phone). Uses the camera adapter.
//  • CameraRegistry – on the scorer (host): up to 3 remote camera slots (Main / Side / Boundary),
//    their connection state, their video streams and which one is the programme ("live") feed.
import { Emitter } from '../util.js';
import { CONFIG } from '../config.js';
import { WebCameraAdapter } from '../adapters/camera.js';

export class LocalCamera extends Emitter {
  constructor(adapter = new WebCameraAdapter()) { super(); this.a = adapter; this.stream = null; this.facing = 'environment'; this.deviceId = ''; }
  get supported() { return this.a.isSupported(); }
  get unsupportedReason() { return this.a.whyUnsupported(); }
  get running() { return !!(this.stream && this.stream.getVideoTracks().some((t) => t.readyState === 'live')); }
  async start(opts = {}) {
    this.stop(true);
    if (opts.facing) this.facing = opts.facing;
    if (opts.deviceId !== undefined) this.deviceId = opts.deviceId;
    const s = await this.a.open({ facing: this.facing, deviceId: this.deviceId });
    this.stream = s;
    s.getVideoTracks().forEach((t) => t.addEventListener('ended', () => { if (this.stream === s) { this.stream = null; this.emit('ended'); } }));
    this.emit('started', s);
    return s;
  }
  async flip() { this.deviceId = ''; return this.start({ facing: this.facing === 'user' ? 'environment' : 'user' }); }
  stop(quiet) { if (this.stream) { this.a.close(this.stream); this.stream = null; if (!quiet) this.emit('stopped'); } }
  devices() { return this.a.listDevices(); }
  settings() { const t = this.stream && this.stream.getVideoTracks()[0]; return t ? t.getSettings() : {}; }
}

export class CameraRegistry extends Emitter {
  constructor(max = CONFIG.cameras.max) {
    super();
    this.slots = Array.from({ length: max }, (_, i) => ({ slot: i + 1, label: CONFIG.cameras.slots[i] || `Camera ${i + 1}`, peerId: null, name: '', status: 'empty', stream: null, since: 0 }));
    this.program = null; // slot number on air
  }
  get(slot) { return this.slots[slot - 1]; }
  bySlotPeer(peerId) { return this.slots.find((s) => s.peerId === peerId); }
  // returns the slot assigned to a camera that says hello (keeps its old slot on reconnect)
  assign(peerId, name, want) {
    let s = this.bySlotPeer(peerId);
    if (!s && name) s = this.slots.find((x) => x.status === 'lost' && x.name === name);   // same phone rejoining with a new id
    // the requested position, if free or its previous phone is gone
    if (!s && want && this.get(want) && ['empty', 'lost'].includes(this.get(want).status)) s = this.get(want);
    if (!s) s = this.slots.find((x) => x.status === 'empty');
    if (!s) return null;
    Object.assign(s, { peerId, name: name || s.label, status: s.stream ? 'live' : 'waiting-video', since: Date.now() });
    this.emit('change'); return s.slot;
  }
  attachLocal(stream) { const s = this.slots.find((x) => x.peerId === 'local') || this.slots.find((x) => x.status === 'empty'); if (!s) return null; Object.assign(s, { peerId: 'local', name: 'This phone', status: 'live', stream, since: Date.now() }); if (!this.program) this.program = s.slot; this.emit('change'); this.emit('program', this.programStream()); return s.slot; }
  attachStream(peerId, stream) {
    const s = this.bySlotPeer(peerId); if (!s) return null;
    s.stream = stream; s.status = 'live';
    stream.getVideoTracks().forEach((t) => t.addEventListener('ended', () => { if (s.stream === stream) this.streamEnded(peerId); }));
    if (!this.programStream()) this.program = s.slot; // nothing on air → this camera goes live
    this.emit('change'); if (this.program === s.slot) this.emit('program', stream);
    return s.slot;
  }
  streamEnded(peerId) { const s = this.bySlotPeer(peerId); if (!s) return; s.stream = null; if (s.status === 'live') s.status = 'waiting-video'; this.emit('change'); if (this.program === s.slot) this.emit('program', null); }
  lost(peerId) { const s = this.bySlotPeer(peerId); if (!s) return; s.status = 'lost'; s.stream = null; this.emit('change'); if (this.program === s.slot) this.emit('program', null); }
  back(peerId) { const s = this.bySlotPeer(peerId); if (s && s.status === 'lost') { s.status = s.stream ? 'live' : 'waiting-video'; this.emit('change'); } }
  release(slot) { const s = this.get(slot); if (!s) return; Object.assign(s, { peerId: null, name: '', status: 'empty', stream: null }); if (this.program === slot) { this.program = (this.slots.find((x) => x.stream) || {}).slot || null; this.emit('program', this.programStream()); } this.emit('change'); }
  setProgram(slot) { const s = this.get(slot); if (!s || !s.stream) return false; this.program = slot; this.emit('change'); this.emit('program', s.stream); return true; }
  programStream() { const s = this.program && this.get(this.program); return (s && s.stream) || null; }
  connectedCount() { return this.slots.filter((s) => s.status === 'live' || s.status === 'waiting-video').length; }
}

// Keep the screen awake while a camera or the scorer is running (Screen Wake Lock API, Chrome Android).
export const wakeLock = {
  lock: null,
  async on() { try { if ('wakeLock' in navigator && !this.lock) { this.lock = await navigator.wakeLock.request('screen'); this.lock.addEventListener('release', () => { this.lock = null; }); } } catch (e) { } },
  off() { try { this.lock && this.lock.release(); } catch (e) { } this.lock = null; },
};
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && wakeLock.wanted) wakeLock.on(); });
