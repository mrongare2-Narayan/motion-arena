// Cricket Live Studio – optional self-hosted signaling server.
// Speaks the PeerJS protocol, so the app connects to it with ?peerhost=<host>&peerport=<port>
// (or by setting CONFIG.signaling.host in cricket/js/config.js). It only relays the WebRTC handshake;
// video and score data go directly between phones (or via your TURN server).
//
//   cd cricket/server && npm install && PORT=9000 npm start
//
// Put it behind HTTPS (e.g. a reverse proxy / Render / Railway / Fly.io) for phones on https:// pages.
const { PeerServer } = require('peer');

const port = +(process.env.PORT || 9000);
const path = process.env.PEER_PATH || '/';
const server = PeerServer({
  port, path,
  host: process.env.HOST || '0.0.0.0',
  allow_discovery: false,         // never list connected ids
  alive_timeout: 60000,
  expire_timeout: 5000,
  concurrent_limit: +(process.env.CONCURRENT_LIMIT || 5000),
  corsOptions: { origin: process.env.CORS_ORIGIN || true },
});
server.on('connection', (c) => console.log(new Date().toISOString(), 'connect', c.getId()));
server.on('disconnect', (c) => console.log(new Date().toISOString(), 'disconnect', c.getId()));
console.log(`Cricket Live signaling (PeerJS) listening on :${port}${path}`);
