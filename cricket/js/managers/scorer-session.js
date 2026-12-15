// Scorer session – glues the match, signaling host, camera registry and broadcast together on the
// scorer phone. UI-independent: screens subscribe to its events ('status', 'cameras', 'viewers', 'program').
import { Emitter } from '../util.js';
import { MatchHost } from './signaling-manager.js';
import { CameraRegistry } from './camera-manager.js';
import { BroadcastManager } from './broadcast-manager.js';

export class ScorerSession extends Emitter {
  constructor(mm) { super(); this.mm = mm; this.host = null; this.code = null; }
  get running() { return !!this.host; }
  get demo() { return this.host ? this.host.demo : false; }
  async start() {
    const code = this.mm.match && this.mm.match.code;
    if (!code) throw new Error('No match');
    if (this.host && this.code === code) return;
    this.stop();
    this.code = code;
    const host = this.host = new MatchHost(code);
    const reg = this.registry = new CameraRegistry();
    const bc = this.broadcast = new BroadcastManager(host, reg);
    host.on('status', (s, d) => this.emit('status', s, d));
    host.on('peer-join', (p) => {
      if (p.role === 'camera') {
        const slot = reg.assign(p.id, p.name, p.want);
        if (!slot) { host.send(p.id, { t: 'reject', reason: 'All camera slots are in use. Remove a camera on the scorer phone first.' }); return; }
        host.send(p.id, { t: 'welcome', slot, label: reg.get(slot).label, title: this.mm.match.title });
        this._tellCameras();
      } else {
        host.send(p.id, { t: 'welcome' });
        bc.sendScoreTo(p.id, this.mm.snapshot());
        bc.onViewerJoin(p.id);
      }
      this.emit('viewers', bc.viewers().length);
    });
    host.on('peer-leave', (p) => { if (p.role === 'camera') reg.lost(p.id); else bc.onViewerLeave(p.id); this.emit('viewers', bc.viewers().length); });
    host.on('peer-back', (p) => { if (p.role === 'camera') reg.back(p.id); });
    host.on('stream', (peerId, stream, mc) => {
      const p = host.peers.get(peerId);
      if (!p || p.role !== 'camera') { try { mc.close(); } catch (e) { } return; }
      const s = reg.bySlotPeer(peerId);
      if (s && s._mc && s._mc !== mc) try { s._mc.close(); } catch (e) { }
      if (s) s._mc = mc;
      reg.attachStream(peerId, stream);
      this._tellCameras();
    });
    host.on('stream-end', (peerId, mc) => { const s = reg.bySlotPeer(peerId); if (s && s._mc === mc) { s._mc = null; reg.streamEnded(peerId); this._tellCameras(); } });
    host.on('message', (id, m) => { if (m.t === 'cam-stopped') reg.streamEnded(id); });
    reg.on('change', () => this.emit('cameras', reg.slots));
    reg.on('program', (s) => { this.emit('program', s); this._tellCameras(); });
    this._onChange = () => bc.pushScore(this.mm.snapshot());
    this.mm.on('change', this._onChange);
    await host.start();
  }
  _tellCameras() { for (const s of this.registry.slots) if (s.peerId && s.peerId !== 'local') this.host.send(s.peerId, { t: 'onair', onAir: this.registry.program === s.slot, receiving: !!s.stream, slot: s.slot, label: s.label }); }
  requestReconnect(slot) { const s = this.registry.get(slot); if (s && s.peerId && s.peerId !== 'local') this.host.send(s.peerId, { t: 'recall' }); }
  removeCamera(slot) { const s = this.registry.get(slot); if (!s) return; if (s.peerId && s.peerId !== 'local') { this.host.send(s.peerId, { t: 'reject', reason: 'The scorer removed this camera.' }); this.host.forget(s.peerId); } this.registry.release(slot); }
  useLocalCamera(stream) { return this.registry.attachLocal(stream); }
  stop() { if (!this.host) return; if (this._onChange) this.mm.off('change', this._onChange); this.host.stop(); this.host = null; this.code = null; this.emit('status', 'idle'); }
}
