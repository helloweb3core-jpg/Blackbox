'use strict';
/*
 * Blackbox live relay: one room = one shared board.
 * The relay never sees board contents. Every payload is encrypted by the apps
 * with a key made from the room code, so this file only stores and forwards bytes.
 * Used by the app itself for office network sharing and by the Cloudflare server.
 *
 * Frames (first byte is the type):
 *  app -> relay   1 update [payload]          2 snapshot [seq u32][payload]
 *                 3 presence [payload]        4 direct [to u32][payload]   5 ping
 *  relay -> app   1 update [from][seq][payload]   3 presence [from][payload]
 *                 4 direct [from][payload]        5 pong
 *                10 welcome [json]  12 snapshot [seq][payload]  13 left [peer]
 *                14 joined [peer]   15 please compact   16 ack [seq]   17 synced
 */
const T = { UPDATE: 1, SNAP: 2, AWARE: 3, DIRECT: 4, PING: 5, WELCOME: 10, SNAPDATA: 12, LEAVE: 13, JOIN: 14, COMPACT: 15, ACK: 16, SYNCED: 17 };
const COMPACT_AT = 300;

function frame(type, nums, payload){
  const head = 1 + nums.length * 4, out = new Uint8Array(head + (payload ? payload.length : 0));
  out[0] = type;
  const dv = new DataView(out.buffer);
  nums.forEach((n, i) => dv.setUint32(1 + i * 4, n >>> 0));
  if (payload) out.set(payload, head);
  return out;
}
const u32 = (u8, at) => new DataView(u8.buffer, u8.byteOffset, u8.byteLength).getUint32(at);

/* store: { load() -> {seq, snap:{seq,data}|null, log:[{seq,data}]}, append(seq, data), snapshot(seq, data, dropSeqs) } */
class Room {
  constructor(store){ this.store = store; this.peers = new Map(); this.next = 1; this.state = null; this.loading = null; this.queue = Promise.resolve(); }
  ready(){
    if (this.state) return Promise.resolve(this.state);
    if (!this.loading) this.loading = Promise.resolve(this.store.load()).then(s => (this.state = { seq: s.seq || 0, snap: s.snap || null, log: s.log || [] }));
    return this.loading;
  }
  /* every message is handled in arrival order */
  run(fn){ const p = this.queue.then(fn, fn); this.queue = p.catch(() => {}); return p; }
  join(conn){ return this.run(() => this._join(conn)); }
  message(conn, data){ return this.run(() => this._message(conn, data)); }
  leave(conn){ return this.run(() => this._leave(conn)); }

  async _join(conn){
    const st = await this.ready();
    const id = this.next++;
    conn.peer = id;
    const others = [...this.peers.keys()];
    this.peers.set(id, { conn, aware: null });
    conn.send(frame(T.WELCOME, [], new TextEncoder().encode(JSON.stringify({ peer: id, peers: others, entries: st.log.length + (st.snap ? 1 : 0) }))));
    if (st.snap) conn.send(frame(T.SNAPDATA, [st.snap.seq], st.snap.data));
    for (const e of st.log) conn.send(frame(T.UPDATE, [0, e.seq], e.data));
    for (const [pid, p] of this.peers) if (pid !== id && p.aware) conn.send(frame(T.AWARE, [pid], p.aware));
    conn.send(frame(T.SYNCED, []));
    this.broadcast(frame(T.JOIN, [id]), id);
  }
  async _message(conn, data){
    const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
    if (!u8.length || !conn.peer || !this.peers.has(conn.peer)) return;
    const st = await this.ready(), from = conn.peer, type = u8[0];
    if (type === T.UPDATE){
      const payload = u8.slice(1), seq = ++st.seq;
      st.log.push({ seq, data: payload });
      await this.store.append(seq, payload);
      this.broadcast(frame(T.UPDATE, [from, seq], payload), from);
      conn.send(frame(T.ACK, [seq]));
      if (st.log.length >= COMPACT_AT && st.log.length % 50 === 0) this.askCompact(from);
    } else if (type === T.SNAP && u8.length > 5){
      const seq = u32(u8, 1), payload = u8.slice(5);
      if (st.snap && seq < st.snap.seq) return;
      const drop = st.log.filter(e => e.seq <= seq).map(e => e.seq);
      st.log = st.log.filter(e => e.seq > seq);
      st.snap = { seq, data: payload };
      await this.store.snapshot(seq, payload, drop);
    } else if (type === T.AWARE){
      const payload = u8.slice(1);
      this.peers.get(from).aware = payload;
      this.broadcast(frame(T.AWARE, [from], payload), from);
    } else if (type === T.DIRECT && u8.length > 5){
      const to = u32(u8, 1), out = frame(T.DIRECT, [from], u8.slice(5));
      if (to === 0) this.broadcast(out, from);
      else { const p = this.peers.get(to); if (p) p.conn.send(out); }
    } else if (type === T.PING) conn.send(frame(T.PING, []));
  }
  async _leave(conn){
    if (!conn.peer || !this.peers.has(conn.peer)) return;
    this.peers.delete(conn.peer);
    this.broadcast(frame(T.LEAVE, [conn.peer]));
  }
  askCompact(prefer){
    const p = this.peers.get(prefer) || this.peers.values().next().value;
    if (p) p.conn.send(frame(T.COMPACT, []));
  }
  broadcast(u8, except){ for (const [pid, p] of this.peers) if (pid !== except){ try { p.conn.send(u8); } catch (e){} } }
}

const memoryStore = () => {
  const s = { seq: 0, snap: null, log: [] };
  return {
    load: () => ({ seq: 0, snap: null, log: [] }),
    append: () => {}, snapshot: () => {}, _s: s
  };
};

module.exports = { Room, memoryStore, frame, T };
