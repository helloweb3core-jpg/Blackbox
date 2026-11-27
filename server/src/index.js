/* Blackbox internet relay on Cloudflare Workers + Durable Objects (free plan).
 * One Durable Object per room. It stores and forwards encrypted bytes only: the room code never reaches this server. */
import { DurableObject } from 'cloudflare:workers';
import relay from '../../relay-room.js';

const { Room } = relay;
const CHUNK = 120 * 1024; // stored values must stay under 128 KiB

class Store {
  constructor(storage){ this.st = storage; this.meta = null; }
  async getChunks(prefix, n){
    const keys = Array.from({ length: n }, (_, i) => prefix + i), parts = [];
    for (let i = 0; i < keys.length; i += 128){
      const m = await this.st.get(keys.slice(i, i + 128));
      for (const k of keys.slice(i, i + 128)) parts.push(new Uint8Array(m.get(k) || new ArrayBuffer(0)));
    }
    const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
    let at = 0; for (const p of parts){ out.set(p, at); at += p.length; }
    return out;
  }
  async putChunks(prefix, data){
    const n = Math.max(1, Math.ceil(data.length / CHUNK)), entries = {};
    for (let i = 0; i < n; i++) entries[prefix + i] = data.slice(i * CHUNK, (i + 1) * CHUNK).buffer;
    const keys = Object.keys(entries);
    for (let i = 0; i < keys.length; i += 128){ const o = {}; for (const k of keys.slice(i, i + 128)) o[k] = entries[k]; await this.st.put(o); }
    return n;
  }
  async delChunks(prefix, n){ const keys = Array.from({ length: n }, (_, i) => prefix + i); for (let i = 0; i < keys.length; i += 128) await this.st.delete(keys.slice(i, i + 128)); }
  async load(){
    this.meta = (await this.st.get('meta')) || { seq: 0, snap: null, log: [] };
    const m = this.meta;
    const snap = m.snap ? { seq: m.snap.seq, data: await this.getChunks('s:' + m.snap.seq + ':', m.snap.n) } : null;
    const log = [];
    for (const e of m.log) log.push({ seq: e.seq, data: await this.getChunks('c:' + e.seq + ':', e.n) });
    return { seq: m.seq, snap, log };
  }
  async append(seq, data){
    const n = await this.putChunks('c:' + seq + ':', data);
    this.meta.seq = seq; this.meta.log.push({ seq, n });
    await this.st.put('meta', this.meta);
  }
  async snapshot(seq, data, drop){
    const m = this.meta, old = m.snap;
    const n = await this.putChunks('s:' + seq + ':', data);
    const dropSet = new Set(drop), gone = m.log.filter(e => dropSet.has(e.seq));
    m.log = m.log.filter(e => !dropSet.has(e.seq));
    m.snap = { seq, n };
    await this.st.put('meta', m);
    if (old && old.seq !== seq) await this.delChunks('s:' + old.seq + ':', old.n);
    for (const e of gone) await this.delChunks('c:' + e.seq + ':', e.n);
  }
}

export class RelayRoom extends DurableObject {
  constructor(ctx, env){ super(ctx, env); this.room = new Room(new Store(ctx.storage)); }
  async fetch(request){
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a websocket', { status: 426 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    const conn = { send: u8 => { try { server.send(u8); } catch (e){} }, close: () => { try { server.close(); } catch (e){} } };
    server.addEventListener('message', ev => { if (typeof ev.data !== 'string') this.room.message(conn, new Uint8Array(ev.data)); });
    server.addEventListener('close', () => this.room.leave(conn));
    server.addEventListener('error', () => this.room.leave(conn));
    this.room.join(conn);
    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  async fetch(request, env){
    const url = new URL(request.url);
    const m = /^\/room\/([a-f0-9]{16,64})\/?$/.exec(url.pathname);
    if (m) return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(request);
    return new Response('Blackbox relay is running', { headers: { 'Content-Type': 'text/plain' } });
  }
};
