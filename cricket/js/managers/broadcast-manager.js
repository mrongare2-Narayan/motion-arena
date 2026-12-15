// Broadcast Manager (on the scorer/host phone)
// Sends the programme camera feed and the live score to connected viewers.
//  • Score: the full match snapshot (config + event log) goes to every viewer and camera on each change.
//  • Video: the scorer phone forwards the chosen camera stream to up to CONFIG.viewers.maxVideo viewers
//    over WebRTC. Every viewer costs one upload stream from the scorer phone – fine for a few family
//    viewers on Wi-Fi, NOT a public broadcast. Large audiences need a media server / YouTube (see docs).
import { Emitter } from '../util.js';
import { CONFIG } from '../config.js';

export class BroadcastManager extends Emitter {
  constructor(host, registry) {
    super(); this.host = host; this.reg = registry; this.calls = new Map(); // viewerId → MediaConnection
    registry.on('program', (stream) => this.switchProgram(stream));
  }
  viewers() { return [...this.host.peers.values()].filter((p) => p.role === 'viewer' && p.connected); }
  pushScore(snapshot, extra = {}) { this.host.broadcast({ t: 'match', snap: snapshot, program: this.reg.program, ...extra }); }
  sendScoreTo(id, snapshot) { this.host.send(id, { t: 'match', snap: snapshot, program: this.reg.program }); }
  onViewerJoin(id) {
    const stream = this.reg.programStream();
    if (!stream) { this.host.send(id, { t: 'video', state: 'none' }); return; }
    if (this.calls.size >= CONFIG.viewers.maxVideo) { this.host.send(id, { t: 'video', state: 'full', max: CONFIG.viewers.maxVideo }); return; }
    this._call(id, stream);
  }
  onViewerLeave(id) { const mc = this.calls.get(id); if (mc) { try { mc.close(); } catch (e) { } this.calls.delete(id); } }
  _call(id, stream) {
    const old = this.calls.get(id); if (old) try { old.close(); } catch (e) { }
    const mc = this.host.call(id, stream, { kind: 'program' });
    if (!mc) { this.host.send(id, { t: 'video', state: 'demo' }); return; }
    this.calls.set(id, mc);
    mc.on('close', () => { if (this.calls.get(id) === mc) this.calls.delete(id); });
    mc.on('error', () => { if (this.calls.get(id) === mc) this.calls.delete(id); });
  }
  // New programme feed: swap the video track in place (no renegotiation), or call viewers that have no video yet.
  switchProgram(stream) {
    if (!stream) { this.host.broadcast({ t: 'video', state: 'none' }, 'viewer'); return; }
    const track = stream.getVideoTracks()[0];
    for (const v of this.viewers()) {
      const mc = this.calls.get(v.id);
      const sender = mc && mc.peerConnection && mc.peerConnection.getSenders().find((s) => s.track && s.track.kind === 'video');
      if (sender && track) sender.replaceTrack(track).catch(() => this._call(v.id, stream));
      else if (this.calls.size < CONFIG.viewers.maxVideo || mc) this._call(v.id, stream);
    }
    this.host.broadcast({ t: 'video', state: 'live', program: this.reg.program }, 'viewer');
  }
  // Honest status of YouTube / RTMP: browsers cannot push RTMP. Needs a server-side relay (see docs).
  static youtube() { return { available: false, reason: 'YouTube Live needs a server that converts WebRTC to RTMPS (e.g. a small media server). Not part of this prototype.' }; }
}
