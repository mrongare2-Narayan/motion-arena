// Signaling Manager – the match "room" on top of a signaling adapter.
// The SCORER phone is the HOST (authoritative match state). Camera phones and viewers are CLIENTS that
// connect to the host's id `<prefix><matchCode>`. No central database: if the scorer phone goes offline,
// clients show "waiting for scorer" and reconnect automatically when it comes back.
import { Emitter } from '../util.js';
import { CONFIG } from '../config.js';
import { PeerJsAdapter } from '../adapters/signaling-peerjs.js';
import { LocalDemoAdapter } from '../adapters/signaling-local.js';

export function createAdapter() { return CONFIG.signaling.mode === 'local' ? new LocalDemoAdapter() : new PeerJsAdapter(CONFIG.signaling); }
export const hostId = (code) => CONFIG.signaling.idPrefix + code;
const now = () => Date.now();
const HEARTBEAT = 3000, LOST_AFTER = 10000;

// ------------------------------------------------------------------ host (scorer phone)
export class MatchHost extends Emitter {
  constructor(code, adapter = createAdapter()) { super(); this.code = code; this.a = adapter; this.peers = new Map(); this.status = 'idle'; this.stopped = false; }
  get demo() { return !this.a.supportsMedia; }
  setStatus(s, detail = '') { this.status = s; this.statusDetail = detail; this.emit('status', s, detail); }
  async start() {
    this.stopped = false;
    this.a.on('connection', (ch) => this._onConn(ch));
    this.a.on('call', (mc) => this._onCall(mc));
    this.a.on('status', (s, e) => { if (s === 'offline') this.setStatus('reconnecting', 'Lost the signaling server – reconnecting…'); else if (s === 'online' && this.status !== 'online') this.setStatus('online'); else if (s === 'error' && e && ['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) this._restart(4000); });
    await this._open(0);
    clearInterval(this._hb);
    this._hb = setInterval(() => this._heartbeat(), HEARTBEAT);
  }
  async _open(tries) {
    if (this.stopped) return;
    this.setStatus('connecting', `Registering match ${this.code} on ${this.a.label}…`);
    try { await this.a.open(hostId(this.code)); this.setStatus('online'); }
    catch (e) {
      if (e.type === 'unavailable-id' && tries < 6) { this.setStatus('connecting', 'Match code still held by the server from a previous session – retrying…'); await new Promise((r) => setTimeout(r, 3000)); return this._open(tries + 1); }
      if (e.type === 'unavailable-id') { this.setStatus('error', `Match code ${this.code} is in use on another device.`); return; }
      this.setStatus('offline', 'Cannot reach the signaling server (internet needed for pairing). Retrying…');
      this._restart(5000);
    }
  }
  _restart(ms) { clearTimeout(this._rt); this._rt = setTimeout(() => this._open(0), ms); }
  _onConn(ch) {
    ch.on('data', (m) => {
      if (!m || typeof m !== 'object') return;
      const p = this.peers.get(ch.peer);
      if (m.t === 'hello') {
        const info = { id: ch.peer, ch, role: m.role === 'camera' ? 'camera' : 'viewer', name: String(m.name || '').slice(0, 30), want: m.slot, lastSeen: now(), connected: true };
        const old = this.peers.get(ch.peer); if (old && old.ch !== ch) try { old.ch.close(); } catch (e) { }
        this.peers.set(ch.peer, info);
        this.emit('peer-join', info);  // the app replies with 'welcome' (and slot for cameras)
        return;
      }
      if (p) { p.lastSeen = now(); if (!p.connected) { p.connected = true; this.emit('peer-back', p); } }
      if (m.t === 'pong') return;
      this.emit('message', ch.peer, m);
    });
    ch.on('close', () => { const p = this.peers.get(ch.peer); if (p && p.ch === ch) { p.connected = false; this.emit('peer-leave', p); } });
    ch.on('error', () => { });
  }
  _onCall(mc) {
    mc.answer();
    mc.on('stream', (stream) => this.emit('stream', mc.peer, stream, mc));
    let ended = false; const end = () => { if (!ended) { ended = true; this.emit('stream-end', mc.peer, mc); } };
    mc.on('close', end); mc.on('error', end);
  }
  _heartbeat() {
    const t = now();
    for (const p of this.peers.values()) {
      if (p.connected && t - p.lastSeen > LOST_AFTER) { p.connected = false; this.emit('peer-leave', p); try { p.ch.close(); } catch (e) { } }
      if (p.connected) this.send(p.id, { t: 'ping' });
    }
  }
  send(id, m) { const p = this.peers.get(id); if (p && p.connected && p.ch.open) try { p.ch.send(m); } catch (e) { } }
  broadcast(m, role) { for (const p of this.peers.values()) if (!role || p.role === role) this.send(p.id, m); }
  forget(id) { const p = this.peers.get(id); if (p) { try { p.ch.close(); } catch (e) { } this.peers.delete(id); } }
  call(id, stream, meta) { return this.a.supportsMedia ? this.a.call(id, stream, meta) : null; }
  stop() { this.stopped = true; clearInterval(this._hb); clearTimeout(this._rt); this.a.destroy(); this.setStatus('idle'); }
}

// ------------------------------------------------------------------ client (camera phone / viewer)
export class MatchClient extends Emitter {
  constructor(code, hello, adapter = createAdapter()) { super(); this.code = code; this.hello = hello; this.a = adapter; this.ch = null; this.status = 'idle'; this.stopped = false; this.tries = 0; this.outStream = null; this.outCall = null; }
  get demo() { return !this.a.supportsMedia; }
  setStatus(s, detail = '') { this.status = s; this.statusDetail = detail; this.emit('status', s, detail); }
  async start() {
    this.stopped = false;
    if (!this._bound) {
      this._bound = true;
      this.a.on('call', (mc) => { mc.answer(); mc.on('stream', (s) => this.emit('stream', s, mc)); mc.on('close', () => this.emit('stream-end', mc)); });
      this.a.on('status', (s, e) => {
        if (s === 'offline' && this.status === 'connected') this.setStatus('connected', 'Signaling server lost – the match link stays up while WebRTC is connected.');
        // PeerJS reports an unknown host id on the peer, not on the connection
        if (s === 'error' && e && e.type === 'peer-unavailable') { this.setStatus('not-found', `No scorer found for match ${this.code}. Check the code and that the scorer phone has the match open. Retrying…`); try { this.ch && this.ch.close(); } catch (er) { } this._retry(); }
        else if (s === 'error' && e && ['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { this.setStatus('offline', 'Cannot reach the signaling server – retrying…'); this.myId = null; this._retry(); }
      });
    }
    try { this.myId = await this.a.open(null); }
    catch (e) { this.setStatus('offline', 'Cannot reach the signaling server (internet needed for pairing). Retrying…'); return this._retry(); }
    this._connect();
    clearInterval(this._hb);
    this._hb = setInterval(() => { if (this.status === 'connected' && Date.now() - this.lastSeen > LOST_AFTER) { this.setStatus('reconnecting', 'Lost contact with the scorer phone – reconnecting…'); try { this.ch.close(); } catch (e) { } this._retry(); } }, HEARTBEAT);
  }
  _connect() {
    if (this.stopped) return;
    this.setStatus('connecting', `Looking for match ${this.code}…`);
    const ch = this.ch = this.a.connect(hostId(this.code), { role: this.hello.role });
    ch.on('open', () => { this.lastSeen = Date.now(); ch.send({ t: 'hello', ...this.hello }); });
    ch.on('data', (m) => {
      if (ch !== this.ch || !m) return;
      this.lastSeen = Date.now();
      if (m.t === 'ping') { ch.send({ t: 'pong' }); return; }
      if (m.t === 'welcome') { this.tries = 0; this.slot = m.slot; this.setStatus('connected'); if (this.outStream) this._callHost(); }
      if (m.t === 'reject') { this.stopped = true; this.setStatus('rejected', m.reason || 'The scorer rejected this device.'); }
      this.emit('message', m);
    });
    ch.on('error', (e) => { if (e && e.type === 'peer-unavailable') this.setStatus('not-found', `No scorer found for match ${this.code}. Check the code and that the scorer phone has the match open.`); });
    ch.on('close', () => { if (ch !== this.ch || this.stopped) return; if (this.status !== 'not-found') this.setStatus('reconnecting', 'Connection to the scorer closed – reconnecting…'); this._retry(); });
    clearTimeout(this._ct); // a connection attempt that never opens counts as a failure
    this._ct = setTimeout(() => { if (ch === this.ch && !ch.open && !this.stopped) { try { ch.close(); } catch (e) { } if (this.status === 'connecting') this.setStatus('not-found', `No answer from match ${this.code} yet. Retrying…`); this._retry(); } }, 12000);
  }
  _retry() { if (this.stopped) return; clearTimeout(this._rt); const ms = Math.min(15000, 2000 * 2 ** Math.min(this.tries++, 3)); this._rt = setTimeout(() => (this.myId && this.a.isOpen() ? this._connect() : this.start()), ms); }
  send(m) { if (this.ch && this.ch.open) try { this.ch.send(m); } catch (e) { } }
  // camera phone → scorer phone video
  setOutgoingStream(stream) { this.outStream = stream; if (this.status === 'connected') this._callHost(); }
  _callHost() {
    if (!this.a.supportsMedia || !this.outStream) return;
    if (this.outCall) { try { this.outCall.close(); } catch (e) { } }
    this.outCall = this.a.call(hostId(this.code), this.outStream, { role: this.hello.role, slot: this.slot });
    if (this.outCall) this.outCall.on('close', () => { this.outCall = null; });
  }
  stopStream() { this.outStream = null; if (this.outCall) { try { this.outCall.close(); } catch (e) { } this.outCall = null; } }
  stop() { this.stopped = true; clearInterval(this._hb); clearTimeout(this._rt); this.stopStream(); try { this.ch && this.ch.close(); } catch (e) { } this.a.destroy(); this.setStatus('idle'); }
}
