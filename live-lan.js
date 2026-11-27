'use strict';
/* Office network sharing: a small relay inside the app, plus discovery so others on the same network find it. */
const http = require('http');
const dgram = require('dgram');
const os = require('os');
const { WebSocketServer } = require('ws');
const { Room, memoryStore } = require('./relay-room');

const DISCOVERY_PORT = 47811;

/* a relay server: /room/<id> websocket. Used by the app (office sharing) and by relay-server.js */
function createRelay({ port = 0, host = '0.0.0.0', allow } = {}){
  const rooms = new Map();
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' });
    res.end('Blackbox relay is running');
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 * 1024 });
  server.on('upgrade', (req, socket, head) => {
    const m = /^\/room\/([a-f0-9]{16,64})\/?(\?.*)?$/.exec(req.url || '');
    if (!m || (allow && !allow(m[1]))){ socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, ws => {
      const id = m[1];
      let room = rooms.get(id);
      if (!room){ room = new Room(memoryStore()); rooms.set(id, room); }
      const conn = { send: u8 => { if (ws.readyState === 1) ws.send(u8); }, close: () => ws.close() };
      ws.on('message', (data, isBinary) => { if (isBinary) room.message(conn, new Uint8Array(data.buffer, data.byteOffset, data.byteLength)); });
      ws.on('close', () => room.leave(conn));
      ws.on('error', () => {});
      room.join(conn);
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve({
      port: server.address().port, rooms,
      close: () => new Promise(r => { for (const c of wss.clients) try { c.terminate(); } catch (e){} server.close(() => r()); })
    }));
  });
}

/* ---------- hosting from the app ---------- */
let relay = null, udp = null;
const hosted = new Set();

async function host(roomId){
  hosted.add(roomId);
  if (!relay) relay = await createRelay({ allow: id => hosted.has(id) });
  if (!udp){
    udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    udp.on('message', (msg, rinfo) => {
      const s = msg.toString();
      if (!s.startsWith('BBX?')) return;
      const id = s.slice(4);
      if (hosted.has(id) && relay) udp.send(Buffer.from('BBX!' + id + ':' + relay.port), rinfo.port, rinfo.address);
    });
    udp.on('error', () => { try { udp.close(); } catch (e){} udp = null; });
    await new Promise(r => udp.bind(DISCOVERY_PORT, () => { try { udp.setBroadcast(true); } catch (e){} r(); }));
  }
  return { port: relay.port, addresses: lanAddresses() };
}
async function unhost(roomId){
  hosted.delete(roomId);
  if (relay && relay.rooms.has(roomId)){ const room = relay.rooms.get(roomId); for (const p of room.peers.values()) try { p.conn.close(); } catch (e){} relay.rooms.delete(roomId); }
  if (!hosted.size){
    if (udp){ try { udp.close(); } catch (e){} udp = null; }
    if (relay){ await relay.close(); relay = null; }
  }
}
const hostedPort = roomId => (relay && hosted.has(roomId) ? relay.port : 0);

function lanAddresses(){
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []){
    if (a.family !== 'IPv4' && a.family !== 4) continue;
    if (a.internal) continue;
    out.push({ address: a.address, netmask: a.netmask });
  }
  return out;
}
function broadcastOf(a){
  const ip = a.address.split('.').map(Number), m = (a.netmask || '255.255.255.0').split('.').map(Number);
  return ip.map((p, i) => (p & m[i]) | (~m[i] & 255)).join('.');
}

/* ---------- finding a host on the network ---------- */
function find(roomId, timeout = 1500){
  return new Promise(resolve => {
    const found = [], seen = new Set();
    if (hostedPort(roomId)){ resolve([{ address: '127.0.0.1', port: hostedPort(roomId) }]); return; }
    let sock;
    try { sock = dgram.createSocket('udp4'); } catch (e){ resolve([]); return; }
    const done = () => { try { sock.close(); } catch (e){} resolve(found); };
    sock.on('message', (msg, rinfo) => {
      const s = msg.toString(), pre = 'BBX!' + roomId + ':';
      if (!s.startsWith(pre)) return;
      const port = parseInt(s.slice(pre.length), 10), key = rinfo.address + ':' + port;
      if (port > 0 && !seen.has(key)){ seen.add(key); found.push({ address: rinfo.address, port }); }
    });
    sock.on('error', done);
    sock.bind(0, () => {
      try { sock.setBroadcast(true); } catch (e){}
      const msg = Buffer.from('BBX?' + roomId);
      const targets = new Set(['255.255.255.255', '127.0.0.1', ...lanAddresses().map(broadcastOf)]);
      const shout = () => { for (const t of targets) sock.send(msg, DISCOVERY_PORT, t, () => {}); };
      shout(); setTimeout(shout, 400);
      setTimeout(done, timeout);
    });
  });
}

module.exports = { createRelay, host, unhost, find, lanAddresses };
