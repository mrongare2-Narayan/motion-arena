// Real signaling adapter: PeerJS (WebRTC). Uses lib/peerjs.min.js that Motion Arena already ships.
// The PeerJS server is only used for the handshake; video and score data then flow directly
// device-to-device over WebRTC (or through a TURN relay when the network needs one).
//
// Adapter interface (shared with LocalDemoAdapter):
//   open(id|null) → Promise<myId>       on('connection', ch)   connect(id, meta) → ch
//   on('call', mc)  call(id, stream, meta) → mc   on('status', 'online'|'offline'|'error', detail)
//   supportsMedia   destroy()
// ch: { peer, meta, open, send(obj), close(), on('open'|'data'|'close'|'error') }
// mc: { peer, meta, answer(stream?), close(), on('stream'|'close'|'error'), peerConnection }
import { Emitter } from '../util.js';

export class PeerJsAdapter extends Emitter {
  constructor(sig) { super(); this.sig = sig; this.peer = null; this.supportsMedia = true; this.label = sig.host ? `PeerJS server ${sig.host}:${sig.port}` : 'PeerJS cloud (0.peerjs.com)'; }
  options() {
    const s = this.sig, o = { debug: 1 };
    if (s.host) Object.assign(o, { host: s.host, port: +s.port || 9000, path: s.path || '/', secure: s.secure !== null ? !!s.secure : (location.protocol === 'https:' && s.host !== 'localhost') });
    if (s.iceServers) o.config = { iceServers: s.iceServers };
    return o;
  }
  open(id) {
    if (!window.Peer) return Promise.reject(Object.assign(new Error('PeerJS library failed to load'), { type: 'library' }));
    this.destroy();
    return new Promise((resolve, reject) => {
      const p = this.peer = id ? new window.Peer(id, this.options()) : new window.Peer(this.options());
      let opened = false;
      p.on('open', (myId) => { opened = true; this.emit('status', 'online'); resolve(myId); });
      p.on('connection', (c) => { c.meta = c.metadata || {}; this.emit('connection', c); });
      p.on('call', (mc) => { mc.meta = mc.metadata || {}; this.emit('call', mc); });
      p.on('disconnected', () => { this.emit('status', 'offline'); setTimeout(() => { try { if (p === this.peer && p.disconnected && !p.destroyed) p.reconnect(); } catch (e) { } }, 1500); });
      p.on('error', (e) => {
        console.warn('[cricket] peer error', e.type, e.message);
        if (!opened) { reject(e); return; }
        this.emit('status', 'error', e);
      });
    });
  }
  isOpen() { return !!(this.peer && !this.peer.destroyed && !this.peer.disconnected); }
  connect(id, meta) { const c = this.peer.connect(id, { serialization: 'json', reliable: true, metadata: meta }); c.meta = meta; return c; }
  call(id, stream, meta) { const mc = this.peer.call(id, stream, { metadata: meta }); if (mc) mc.meta = meta; return mc; }
  destroy() { if (this.peer) { try { this.peer.destroy(); } catch (e) { } this.peer = null; } }
}
