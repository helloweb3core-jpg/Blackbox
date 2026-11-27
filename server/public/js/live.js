/* Live collaboration: Yjs sync over an encrypted relay (office network or internet), presence, cursors, file transfer */
(() => {
'use strict';
const S = B.S, api = window.api;
const LIVE = B.live = {};
const T = { UPDATE: 1, SNAP: 2, AWARE: 3, DIRECT: 4, PING: 5, WELCOME: 10, SNAPDATA: 12, LEAVE: 13, JOIN: 14, COMPACT: 15, ACK: 16, SYNCED: 17 };
const ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const COLORS = ['#e5484d', '#f08c1b', '#30a46c', '#3e7bfa', '#8e4ec6', '#d6409f', '#12a594', '#b8860b'];
const LOCAL = 'local', CHUNK = 512 * 1024;
const te = new TextEncoder(), td = new TextDecoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/* ---------- codes and crypto ---------- */
LIVE.newCode = () => { const r = crypto.getRandomValues(new Uint8Array(16)); let s = ''; for (let i = 0; i < 16; i++){ s += ALPHA[r[i] & 31]; if (i % 4 === 3 && i < 15) s += '-'; } return s; };
LIVE.cleanCode = c => {
  const s = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/I/g, '1');
  const fixed = s.replace(/0/g, 'Q').replace(/1/g, 'J'); // 0, O, 1, I are never used in codes (L is, see ALPHA)
  if (fixed.length !== 16 || [...fixed].some(ch => !ALPHA.includes(ch))) return null;
  return fixed.match(/.{4}/g).join('-');
};
const roomOf = async code => hex(await crypto.subtle.digest('SHA-256', te.encode('blackbox-room:' + code))).slice(0, 32);
const keyOf = async code => {
  const base = await crypto.subtle.importKey('raw', te.encode(code), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: te.encode('blackbox-live-v1'), info: te.encode('payload') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
};
const seal = async (key, u8) => { const iv = crypto.getRandomValues(new Uint8Array(12)); const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, u8)); const o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; };
const unseal = async (key, u8) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.subarray(0, 12) }, key, u8.subarray(12)));
const frame = (type, nums, payload) => {
  const head = 1 + nums.length * 4, o = new Uint8Array(head + (payload ? payload.length : 0)), dv = new DataView(o.buffer);
  o[0] = type; nums.forEach((n, i) => dv.setUint32(1 + i * 4, n >>> 0)); if (payload) o.set(payload, head); return o;
};
const u32 = (u8, at) => new DataView(u8.buffer, u8.byteOffset, u8.byteLength).getUint32(at);
const packMsg = (head, bytes) => { const h = te.encode(JSON.stringify(head)), o = new Uint8Array(4 + h.length + (bytes ? bytes.length : 0)); new DataView(o.buffer).setUint32(0, h.length); o.set(h, 4); if (bytes) o.set(bytes, 4 + h.length); return o; };
const unpackMsg = u8 => { const n = u32(u8, 0); return { head: JSON.parse(td.decode(u8.subarray(4, 4 + n))), bytes: u8.subarray(4 + n) }; };

/* a board that was joined from an invite keeps the server named in that invite; everything else uses the one in Preferences */
LIVE.relayUrl = live => String((live && live.role === 'guest' && live.relay) || S.relay || '').trim();
const httpBase = u => { u = String(u || '').trim(); if (!u) return ''; if (!/^[a-z]+:\/\//i.test(u)) u = 'https://' + u; return u.replace(/^ws/i, 'http').replace(/\/+$/, ''); };
LIVE.inviteLink = live => { const b = httpBase(LIVE.relayUrl(live)); return b && live ? b + '/#join=' + live.code : ''; };
LIVE.parseInvite = t => {
  t = String(t || '').trim();
  const m = /^(.*?)\/?[#?&]join=([A-Za-z0-9-]+)/.exec(t);
  const code = LIVE.cleanCode(m ? m[2] : t);
  return code ? { code, relay: m ? httpBase(m[1]) : '' } : null;
};
const netUrl = (room, live) => {
  let u = LIVE.relayUrl(live); if (!u) return null;
  if (!/^[a-z]+:\/\//i.test(u)) u = 'https://' + u;
  u = u.replace(/^http/i, 'ws').replace(/\/+$/, '');
  return u + '/room/' + room;
};

/* ---------- one connection to a relay ---------- */
class Link {
  constructor(sess, kind, url){
    Object.assign(this, { sess, kind, url, ws: null, peer: 0, lastSeq: 0, synced: false, closed: false, fails: 0, peers: new Map(), seen: null });
    this.out = Promise.resolve(); this.inq = Promise.resolve();
    this.connect();
  }
  connect(){
    if (this.closed) return;
    let ws;
    try { ws = this.ws = new WebSocket(this.url); } catch (e){ this.lost(); return; }
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => { this.fails = 0; this.sess.status(); };
    ws.onmessage = e => { const u8 = new Uint8Array(e.data); this.inq = this.inq.then(() => this.onFrame(u8)).catch(err => console.warn('live', err)); };
    ws.onclose = () => { if (this.ws === ws) this.lost(); };
    ws.onerror = () => {};
    clearInterval(this.ping);
    this.ping = setInterval(() => this.raw(frame(T.PING, [])), 25000);
  }
  lost(){
    this.synced = false; this.seen = null;
    for (const cids of this.peers.values()) for (const cid of cids) this.sess.dropAware(cid, this);
    this.peers.clear();
    this.sess.status();
    if (this.closed) return;
    this.fails++;
    if (this.sess.linkLost(this)) return;
    setTimeout(() => this.connect(), Math.min(15000, 600 * Math.pow(1.7, this.fails)));
  }
  close(){ this.closed = true; clearInterval(this.ping); try { this.ws && this.ws.close(); } catch (e){} this.lost(); }
  open(){ return this.ws && this.ws.readyState === 1; }
  raw(u8){ if (this.open()) this.ws.send(u8); }
  sealed(type, nums, plain){
    const key = this.sess.key;
    this.out = this.out.then(async () => { const c = await seal(key, plain); this.raw(frame(type, nums, c)); }).catch(() => {});
    return this.out;
  }
  async onFrame(u8){
    const type = u8[0], s = this.sess, doc = s.doc;
    if (type === T.WELCOME){
      const w = JSON.parse(td.decode(u8.subarray(1)));
      this.peer = w.peer; this.seen = new Y.Doc(); this.synced = false;
      for (const p of w.peers || []) this.peers.set(p, new Set());
    } else if (type === T.SNAPDATA || type === T.UPDATE){
      const isSnap = type === T.SNAPDATA, seq = isSnap ? u32(u8, 1) : u32(u8, 5), payload = u8.subarray(isSnap ? 5 : 9);
      let upd; try { upd = await unseal(s.key, payload); } catch (e){ s.badKey(); return; }
      Y.applyUpdate(doc, upd, this);
      if (this.seen) Y.applyUpdate(this.seen, upd);
      this.lastSeq = Math.max(this.lastSeq, seq);
    } else if (type === T.ACK){ this.lastSeq = Math.max(this.lastSeq, u32(u8, 1)); }
    else if (type === T.SYNCED){
      if (this.seen){
        const diff = Y.encodeStateAsUpdate(doc, Y.encodeStateVector(this.seen));
        this.seen = null;
        if (diff.length > 2) this.sealed(T.UPDATE, [], diff);
      }
      this.synced = true; s.onSynced(this); s.status();
    } else if (type === T.AWARE){
      const from = u32(u8, 1);
      let st; try { st = JSON.parse(td.decode(await unseal(s.key, u8.subarray(5)))); } catch (e){ return; }
      if (!st || typeof st.cid !== 'number') return;
      if (!this.peers.has(from)) this.peers.set(from, new Set());
      this.peers.get(from).add(st.cid);
      s.setAware(st, this);
    } else if (type === T.DIRECT){
      const from = u32(u8, 1);
      let plain; try { plain = await unseal(s.key, u8.subarray(5)); } catch (e){ return; }
      s.onDirect(this, from, unpackMsg(plain));
    } else if (type === T.LEAVE){
      const p = u32(u8, 1), cids = this.peers.get(p);
      this.peers.delete(p);
      if (cids) for (const cid of cids) s.dropAware(cid, this);
    } else if (type === T.JOIN){
      this.peers.set(u32(u8, 1), new Set());
      s.sendAware(this, true); s.askMissing();
    } else if (type === T.COMPACT){ s.compact(this); }
  }
}

/* ---------- a live session for the open board ---------- */
let sess = null;
LIVE.active = () => !!sess;
LIVE.session = () => sess;

class Session {
  constructor(board, info){
    Object.assign(this, { boardId: board.id, live: info, code: info.code, role: info.role, links: [], aware: new Map(), wanted: new Map(), incoming: new Map(), sending: new Set(), cache: new Map(), stopped: false });
    this.color = S.liveColor || COLORS[Math.floor(Math.random() * COLORS.length)];
  }
  async start(stateB64){
    this.key = await keyOf(this.code);
    this.room = await roomOf(this.code);
    const doc = this.doc = new Y.Doc();
    this.items = doc.getMap('items'); this.meta = doc.getMap('meta');
    if (stateB64){ try { Y.applyUpdate(doc, unb64(stateB64), 'restore'); } catch (e){} }
    /* what we already have in the doc counts as known; local changes made while offline are pushed as edits */
    this.items.forEach((m, id) => this.cache.set(id, JSON.stringify(m.toJSON())));
    if (!stateB64 && this.role === 'guest') S.items.forEach(it => this.cache.set(it.id, JSON.stringify(it))); // nothing to push for a fresh guest board
    this.push(true);
    this.um = new Y.UndoManager(this.items, { trackedOrigins: new Set([LOCAL]), captureTimeout: 400 });
    this.um.on('stack-item-added', () => B.refreshUI());
    this.um.on('stack-item-popped', () => B.refreshUI());
    this.items.observeDeep((events, txn) => { if (txn.origin !== LOCAL) this.applyRemote(events); });
    this.meta.observe((ev, txn) => { if (txn.origin !== LOCAL) this.applyMeta(); });
    doc.on('update', (u, origin) => { for (const l of this.links) if (l !== origin && l.synced) l.sealed(T.UPDATE, [], u); B.scheduleSave(); });
    this.beat = setInterval(() => { this.sendAware(null, true); this.expire(); }, 10000);
    this.retry = setInterval(() => this.askMissing(), 5000);
    await this.connect();
    this.status();
  }
  async connect(){
    if (this.stopped) return;
    if (this.role === 'host'){
      if (!S.web){
        try { const r = await api.live.host(this.room); this.addLink('lan', 'ws://127.0.0.1:' + r.port + '/room/' + this.room); }
        catch (e){ B.toast('Office network sharing could not start: ' + e.message, 6000); }
      }
      const n = netUrl(this.room, this.live); if (n) this.addLink('net', n);
      return;
    }
    this.searching = true; this.status();
    let found = [];
    try { found = S.web ? [] : await api.live.find(this.room); } catch (e){}
    this.searching = false;
    if (this.stopped) return;
    found.sort((x, y) => (x.address === '127.0.0.1' ? -1 : 0) - (y.address === '127.0.0.1' ? -1 : 0));
    if (found.length){ try { await api.live.direct(found[0].address); } catch (e){} this.addLink('lan', 'ws://' + found[0].address + ':' + found[0].port + '/room/' + this.room); }
    else {
      const n = netUrl(this.room, this.live);
      if (n) this.addLink('net', n);
      else { this.waiting = true; this.status(); clearTimeout(this.again); this.again = setTimeout(() => { this.waiting = false; this.connect(); }, 5000); }
    }
    this.status();
  }
  addLink(kind, url){ const l = new Link(this, kind, url); this.links.push(l); return l; }
  linkLost(l){
    /* a guest whose office host went away looks again, and falls back to the internet server */
    if (this.stopped || this.role !== 'guest' || l.fails < 3) return false;
    l.closed = true; clearInterval(l.ping);
    this.links = this.links.filter(x => x !== l);
    if (!this.links.length) setTimeout(() => this.connect(), 500);
    return true;
  }
  stop(){
    this.stopped = true;
    clearInterval(this.beat); clearInterval(this.retry); clearTimeout(this.again); clearTimeout(this.pushT); clearTimeout(this.awareT);
    for (const l of this.links){ try { l.sealed(T.AWARE, [], te.encode(JSON.stringify({ cid: this.doc.clientID, gone: true }))); } catch (e){} }
    const links = this.links; this.links = [];
    setTimeout(() => links.forEach(l => l.close()), 150);
    this.aware.clear();
    try { this.um && this.um.destroy(); } catch (e){}
  }
  state(){ return b64(Y.encodeStateAsUpdate(this.doc)); }

  /* ---------- board -> doc ---------- */
  plain(it){ return JSON.parse(JSON.stringify(it)); }
  order(){
    /* keep each item's z where the order allows it (longest increasing run), give new values to the rest */
    const arr = S.items, n = arr.length, zs = arr.map(it => (typeof it.z === 'number' && isFinite(it.z) ? it.z : null));
    const tails = [], prev = new Array(n).fill(-1), tailIdx = [];
    for (let i = 0; i < n; i++){
      if (zs[i] === null) continue;
      let lo = 0, hi = tails.length;
      while (lo < hi){ const mid = (lo + hi) >> 1; if (tails[mid] < zs[i]) lo = mid + 1; else hi = mid; }
      tails[lo] = zs[i]; tailIdx[lo] = i; prev[i] = lo > 0 ? tailIdx[lo - 1] : -1;
    }
    const keep = new Set();
    for (let i = tailIdx[tails.length - 1] ?? -1; i >= 0; i = prev[i]) keep.add(i);
    let i = 0;
    while (i < n){
      if (keep.has(i)){ i++; continue; }
      let j = i; while (j < n && !keep.has(j)) j++;
      const lo = i > 0 ? arr[i - 1].z : (j < n ? zs[j] - (j - i + 1) : 0), hi = j < n ? zs[j] : lo + (j - i + 1);
      for (let k = i; k < j; k++) arr[k].z = lo + (hi - lo) * (k - i + 1) / (j - i + 1);
      i = j;
    }
  }
  push(force){
    if (!this.doc) return;
    this.order();
    const seen = new Set(), items = this.items, cache = this.cache;
    this.doc.transact(() => {
      for (const it of S.items){
        seen.add(it.id);
        const o = this.plain(it), js = JSON.stringify(o);
        if (cache.get(it.id) === js) continue;
        cache.set(it.id, js);
        let m = items.get(it.id);
        if (!(m instanceof Y.Map)){ m = new Y.Map(); for (const k in o) m.set(k, o[k]); items.set(it.id, m); continue; }
        const cur = m.toJSON();
        for (const k in o) if (JSON.stringify(cur[k]) !== JSON.stringify(o[k])) m.set(k, o[k]);
        for (const k in cur) if (!(k in o)) m.delete(k);
      }
      for (const id of [...items.keys()]) if (!seen.has(id) && cache.has(id)){ items.delete(id); cache.delete(id); } // only items this board had and removed
      if (this.role === 'host' && S.board){
        if (this.meta.get('name') !== S.board.name) this.meta.set('name', S.board.name);
        if ((this.meta.get('bg') || null) !== (S.bg || null)) this.meta.set('bg', S.bg || null);
      }
    }, LOCAL);
  }
  schedule(){ if (this.pushT) return; this.pushT = setTimeout(() => { this.pushT = 0; if (!this.stopped) this.push(); }, 60); }

  /* ---------- doc -> board ---------- */
  applyRemote(events){
    const ids = new Set();
    for (const ev of events){
      if (ev.target === this.items) ev.keysChanged.forEach(k => ids.add(k));
      else if (ev.path.length) ids.add(ev.path[0]);
    }
    if (!ids.size) return;
    clearTimeout(this.pushT); this.pushT = 0; this.push(); // send our own pending edits first so they are not lost
    const byId = new Map(S.items.map(it => [it.id, it]));
    let removed = false;
    for (const id of ids){
      const m = this.items.get(id);
      if (!(m instanceof Y.Map)){
        if (byId.has(id)){ removed = true; S.sel.delete(id); byId.delete(id); }
        this.cache.delete(id); continue;
      }
      const o = m.toJSON(), loc = byId.get(id);
      if (loc){ for (const k of Object.keys(loc)) if (!(k in o)) delete loc[k]; Object.assign(loc, o); }
      else { S.items.push(o); byId.set(id, o); }
      this.cache.set(id, JSON.stringify(o));
      this.need(o);
    }
    if (removed) S.items = S.items.filter(it => byId.has(it.id));
    S.items.sort((a, b) => ((a.z || 0) - (b.z || 0)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    B.scheduleSave(); B.refreshUI(); B.draw();
  }
  applyMeta(){
    const bg = this.meta.get('bg');
    if (bg !== undefined && (bg || null) !== (S.bg || null)){ S.bg = bg || null; B.draw(); B.scheduleSave(); }
    const name = this.meta.get('name');
    if (this.role === 'guest' && name && S.board && S.board.autoName && name !== S.board.name){ B.renameBoard(name); }
  }
  onSynced(link){
    this.sendAware(link, true);
    this.askMissing();
    if (this.role === 'guest') this.applyMeta();
    if (this.role === 'guest' && this.items.size && S.board && !S.board.fitted){ S.board.fitted = true; setTimeout(() => B.fitView(), 50); }
  }
  compact(link){
    const snap = Y.encodeStateAsUpdate(this.doc), seq = link.lastSeq;
    link.out = link.out.then(async () => { const c = await seal(this.key, snap); link.raw(frame(T.SNAP, [seq], c)); }).catch(() => {});
  }
  badKey(){ if (!this.warned){ this.warned = true; B.toast('This live board uses a different code. Check the code and join again.', 8000); } }

  /* ---------- presence ---------- */
  me(){
    const sel = [...S.sel].slice(0, 60);
    return { cid: this.doc.clientID, name: S.liveName || 'Guest', color: this.color, cur: B.livePointer || null, sel, t: Date.now() };
  }
  sendAware(only, force){
    const st = JSON.stringify(this.me());
    if (!force && st === this.lastAware) return;
    this.lastAware = st;
    const u8 = te.encode(st);
    for (const l of only ? [only] : this.links) if (l.synced) l.sealed(T.AWARE, [], u8);
    if (only && force) for (const a of this.aware.values()) if (a.link !== only) only.sealed(T.AWARE, [], te.encode(JSON.stringify(a.st)));
  }
  scheduleAware(){ if (this.awareT) return; this.awareT = setTimeout(() => { this.awareT = 0; if (!this.stopped) this.sendAware(); }, 90); }
  setAware(st, link){
    if (st.cid === this.doc.clientID) return;
    if (st.gone) this.aware.delete(st.cid);
    else {
      const had = this.aware.has(st.cid);
      this.aware.set(st.cid, { st, link, at: Date.now() });
      if (!had) this.askMissing();
    }
    for (const l of this.links) if (l !== link && l.synced) l.sealed(T.AWARE, [], te.encode(JSON.stringify(st))); // bridge office <-> internet
    this.status(); B.draw();
  }
  dropAware(cid, link){
    const a = this.aware.get(cid);
    if (!a || a.link !== link) return;
    this.aware.delete(cid);
    for (const l of this.links) if (l !== link && l.synced) l.sealed(T.AWARE, [], te.encode(JSON.stringify({ cid, gone: true })));
    this.status(); B.draw();
  }
  expire(){ const now = Date.now(); let ch = false; for (const [cid, a] of this.aware) if (now - a.at > 35000){ this.aware.delete(cid); ch = true; } if (ch){ this.status(); B.draw(); } }

  /* ---------- files ---------- */
  need(it){ for (const k of ['file', 'poster']) if (it[k] && typeof it[k] === 'string') this.want(it[k]); }
  async want(rel){
    if (this.wanted.has(rel)) return;
    this.wanted.set(rel, { asked: 0 });
    let have = false;
    try { have = await api.live.has(this.boardId, rel); } catch (e){}
    if (have){ this.wanted.delete(rel); return; }
    this.ask(rel);
  }
  ask(rel){
    const w = this.wanted.get(rel); if (!w) return;
    w.asked = Date.now();
    const msg = packMsg({ k: 'need', rel });
    for (const l of this.links) if (l.synced) l.sealed(T.DIRECT, [0], msg);
  }
  askMissing(){ const now = Date.now(); for (const [rel, w] of this.wanted) if (now - w.asked > 4000 && !this.incoming.has(rel)) this.ask(rel); }
  async onDirect(link, from, { head, bytes }){
    if (head.k === 'need'){
      const key = link.kind + from + head.rel;
      if (this.sending.has(key)) return;
      let files = [];
      try { if (await api.live.has(this.boardId, head.rel)) files = await api.live.list(this.boardId, head.rel); } catch (e){}
      if (!files.length) return;
      this.sending.add(key);
      try {
        for (const f of files){
          const res = await fetch(api.media.url(this.boardId, f));
          if (!res.ok) continue;
          const buf = new Uint8Array(await res.arrayBuffer()), n = Math.max(1, Math.ceil(buf.length / CHUNK));
          for (let i = 0; i < n; i++){
            await link.sealed(T.DIRECT, [from], packMsg({ k: 'file', rel: f, want: head.rel, i, n, size: buf.length }, buf.subarray(i * CHUNK, (i + 1) * CHUNK)));
            if (this.stopped) return;
          }
        }
      } finally { setTimeout(() => this.sending.delete(key), 3000); }
    } else if (head.k === 'file'){
      const rel = head.rel;
      let inc = this.incoming.get(rel);
      if (!inc || inc.size !== head.size || inc.n !== head.n){ inc = { n: head.n, size: head.size, parts: new Array(head.n), got: 0, at: Date.now() }; this.incoming.set(rel, inc); }
      if (!inc.parts[head.i]){ inc.parts[head.i] = bytes.slice(); inc.got++; }
      if (inc.got < inc.n) return;
      this.incoming.delete(rel);
      const all = new Uint8Array(inc.size); let at = 0;
      for (const p of inc.parts){ all.set(p, at); at += p.length; }
      try { await api.live.put(this.boardId, rel, all.buffer); } catch (e){ return; }
      if (rel === head.want) this.wanted.delete(head.want);
      B.forgetAsset && B.forgetAsset(rel);
      if (head.want !== rel) B.forgetAsset && B.forgetAsset(head.want);
      B.draw();
    }
  }

  /* ---------- status for the bar ---------- */
  status(){ renderBar(); }
}

/* ---------- hooks into the editor ---------- */
LIVE.tick = () => { if (sess && !sess.stopped && S.board && S.board.id === sess.boardId){ sess.schedule(); sess.scheduleAware(); } };
const origCommit = B.commit, origUndo = B.undo, origRedo = B.redo, origCanUndo = B.canUndo, origCanRedo = B.canRedo;
B.commit = (...a) => { const r = origCommit(...a); if (sess && !sess.stopped){ clearTimeout(sess.pushT); sess.pushT = 0; sess.push(); sess.um.stopCapturing(); } return r; };
B.undo = () => { if (!sess) return origUndo(); B.endModes && B.endModes(); sess.push(); if (!sess.um.canUndo()) return false; sess.um.undo(); B.refreshUI(); return true; };
B.redo = () => { if (!sess) return origRedo(); B.endModes && B.endModes(); sess.push(); if (!sess.um.canRedo()) return false; sess.um.redo(); B.refreshUI(); return true; };
B.canUndo = () => (sess ? sess.um.canUndo() : origCanUndo());
B.canRedo = () => (sess ? sess.um.canRedo() : origCanRedo());
LIVE.stateFor = id => (sess && sess.boardId === id && sess.doc ? sess.state() : null);

/* the board is open: connect if it is a live board */
LIVE.attach = async () => {
  if (!S.board || !S.board.live || !S.board.live.code) return;
  if (sess && sess.boardId === S.board.id) return;
  await LIVE.detach();
  const s = new Session(S.board, S.board.live);
  sess = s;
  try { await s.start(S.board.live.state || null); } catch (e){ console.warn(e); B.toast('Live sharing could not start: ' + e.message, 6000); }
  renderBar();
};
/* another board is opening: disconnect, the board keeps its live state for next time */
LIVE.detach = async () => {
  if (!sess) return;
  const s = sess;
  if (S.board && S.board.id === s.boardId && S.board.live) S.board.live.state = s.state();
  s.stop(); sess = null;
  if (S.board && S.board.id === s.boardId) B.resetHistory();
  renderBar(); B.draw();
};

/* ---------- share, join, stop ---------- */
const askName = async () => {
  if (S.liveName) return true;
  const v = await B.dialog({ title: 'Your name', text: 'Others see this name next to your cursor.', ok: 'Continue', fields: [{ id: 'name', label: 'Name', value: '' }],
    validate: v2 => (v2.name.trim() ? null : 'Type a name') });
  if (!v) return false;
  S.liveName = v.name.trim().slice(0, 30);
  await api.settings.set({ liveName: S.liveName });
  return true;
};
LIVE.share = async () => {
  if (!S.board) return;
  if (S.board.live && S.board.live.code) return LIVE.panel();
  const meta = S.boards.find(b => b.id === S.board.id);
  if (meta && meta.locked && !(await B.confirm('Share a locked board?', 'While you share it live, the board travels to the others in encrypted form and they keep an unlocked copy of it on their computer.', 'Share anyway'))) return;
  if (!(await askName())) return;
  S.board.live = { code: LIVE.newCode(), role: 'host' };
  await B.saveNow();
  await LIVE.attach();
  LIVE.panel();
};
LIVE.join = async (prefill, direct) => {
  if (S.solo) return B.toast('Join live boards from the main window');
  if (!(await askName())) return;
  let inv = direct ? LIVE.parseInvite(prefill) : null;
  if (!inv){
    const v = await B.dialog({ title: 'Join a live board', text: 'Paste the invite link or type the code the other person shared with you.', ok: 'Join',
      fields: [{ id: 'code', label: 'Invite link or code', value: prefill || '', placeholder: 'XXXX-XXXX-XXXX-XXXX' }],
      validate: v2 => (LIVE.parseInvite(v2.code) ? null : 'That is not complete. A code has 16 letters and numbers.') });
    if (!v) return;
    inv = LIVE.parseInvite(v.code);
  }
  const code = inv.code;
  if (S.board) await B.saveNow();
  for (const m of S.boards){ // already joined before: open that copy instead of making another
    if (m.locked) continue;
    try { const d = await api.boards.read(m.id); if (d.live && d.live.code === code){ await B.openBoard(m.id); return; } } catch (e){}
  }
  const b = await api.boards.create('Live board');
  S.boards.unshift(b);
  if (!(await B.openBoard(b.id, true))) return;
  S.board.live = { code, role: 'guest', relay: inv.relay || '' };
  S.board.autoName = true;
  await B.saveNow();
  await LIVE.attach();
};
LIVE.stop = async () => {
  if (!S.board || !S.board.live) return;
  const live = S.board.live, room = sess ? sess.room : await roomOf(live.code);
  await LIVE.detach();
  if (live.role === 'host') await api.live.unhost(room).catch(() => {});
  S.board.live = null;
  await B.saveNow();
  renderBar();
  B.toast(live.role === 'host' ? 'Live sharing stopped. The code no longer works on your network.' : 'You left the live board. Your copy stays here.');
};
LIVE.panel = () => {
  if (!S.board || !S.board.live) return;
  const live = S.board.live, host = live.role === 'host';
  const people = sess ? [...sess.aware.values()].map(a => a.st.name) : [];
  B.dialog({ title: host ? 'Sharing live' : 'Live board', ok: false, cancel: 'Close',
    text: host ? 'Send the invite to the people you want on this board. Anyone who has it can see and edit the board.' : 'You are working on a shared board.',
    build: box => {
      const row = document.createElement('div'); row.className = 'livecode';
      const code = document.createElement('span'); code.textContent = live.code;
      const cp = document.createElement('button'); cp.className = 'btn'; cp.textContent = 'Copy';
      cp.addEventListener('click', () => { navigator.clipboard.writeText(live.code).then(() => { cp.textContent = 'Copied'; }, () => {}); });
      row.append(code, cp); box.appendChild(row);
      const link = LIVE.inviteLink(live);
      if (link){
        const lrow = document.createElement('div'); lrow.className = 'livecode livelink';
        const ltxt = document.createElement('span'); ltxt.textContent = link;
        const lcp = document.createElement('button'); lcp.className = 'btn primary'; lcp.textContent = 'Copy invite link';
        lcp.addEventListener('click', () => { navigator.clipboard.writeText(link).then(() => { lcp.textContent = 'Copied'; }, () => {}); });
        lrow.append(ltxt, lcp); box.appendChild(lrow);
        const tip = document.createElement('p'); tip.className = 'livestat';
        tip.textContent = 'The link opens this board in a browser on any Mac or PC, nothing to install. In the Windows app, paste it under Join a live board.';
        box.appendChild(tip);
      }
      const st = document.createElement('p'); st.className = 'livestat';
      st.textContent = statusText() + (people.length ? '. On the board: ' + people.join(', ') : '. Nobody else is here yet');
      box.appendChild(st);
      if (!LIVE.relayUrl(live)){
        const p = document.createElement('p'); p.className = 'livestat';
        p.textContent = 'Only people on your office network can join. Add an internet server address in Preferences so friends elsewhere can join too.';
        box.appendChild(p);
      }
    },
    extra: [{ label: host ? 'Stop sharing' : 'Leave live board', value: 'stop', danger: true }]
  }).then(v => { if (v === 'stop') LIVE.stop(); });
};

/* ---------- status bar with people ---------- */
function statusText(){
  if (!sess) return 'Not connected';
  const ls = sess.links.filter(l => l.synced);
  if (ls.length){
    const k = new Set(ls.map(l => l.kind));
    return k.has('lan') && k.has('net') ? (sess.role === 'host' ? 'Live on your network and the internet' : 'Live') : k.has('lan') ? 'Live on your office network' : 'Live over the internet';
  }
  if (sess.searching) return 'Looking for the board on your network';
  if (sess.waiting) return 'Waiting for the board on your network';
  return 'Connecting';
}
function renderBar(){
  const bar = document.getElementById('liveBar');
  if (!bar) return;
  bar.innerHTML = '';
  if (!sess || !S.board || S.board.id !== sess.boardId){ bar.hidden = true; return; }
  bar.hidden = false;
  const on = sess.links.some(l => l.synced);
  const st = document.createElement('button'); st.type = 'button'; st.className = 'livestate' + (on ? ' on' : '');
  st.dataset.tip = statusText() + '. Click for the code';
  st.innerHTML = '<i></i><span>Live</span>';
  st.addEventListener('click', () => LIVE.panel());
  bar.appendChild(st);
  const people = [...sess.aware.values()].slice(0, 6);
  for (const a of people){
    const av = document.createElement('button'); av.type = 'button'; av.className = 'liveav';
    av.style.background = a.st.color || '#888'; av.textContent = (a.st.name || '?').trim().charAt(0).toUpperCase();
    av.dataset.tip = (a.st.name || 'Guest') + '. Click to go to them';
    av.addEventListener('click', () => { const c = a.st.cur; if (c) B.zoomTo ? B.zoomTo(c.x, c.y) : centerOn(c); });
    bar.appendChild(av);
  }
}
function centerOn(c){ const W = innerWidth, H = innerHeight; S.view.x = (W + B.leftEdge()) / 2 - c.x * S.view.z; S.view.y = (H + B.TOP) / 2 - c.y * S.view.z; B.draw(); }

/* ---------- cursors and selections of others ---------- */
B.drawLive = (ctx) => {
  if (!sess || !S.board || S.board.id !== sess.boardId || !sess.aware.size) return;
  const { x: ox, y: oy, z } = S.view, byId = new Map(S.items.map(it => [it.id, it]));
  ctx.save();
  for (const { st } of sess.aware.values()){
    const col = st.color || '#888';
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
    for (const id of st.sel || []){
      const it = byId.get(id); if (!it) continue;
      const b = B.bbox(it);
      ctx.strokeRect(ox + b.x * z - 4, oy + b.y * z - 4, b.w * z + 8, b.h * z + 8);
    }
    ctx.setLineDash([]);
    if (!st.cur) continue;
    const x = ox + st.cur.x * z, y = oy + st.cur.y * z;
    ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3, y + 17); ctx.lineTo(x + 7.5, y + 12.5); ctx.lineTo(x + 14, y + 13); ctx.closePath(); ctx.fill(); ctx.stroke();
    const name = st.name || 'Guest';
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(name).width + 12;
    ctx.fillStyle = col; B.rr(ctx, x + 12, y + 16, w, 20, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(name, x + 18, y + 26.5);
  }
  ctx.restore();
};

/* pointer position in board space for others to see */
const canvas = document.getElementById('c');
canvas.addEventListener('pointermove', e => { if (!sess) return; B.livePointer = B.toWorld(e.clientX, e.clientY); sess.scheduleAware(); });
canvas.addEventListener('pointerleave', () => { if (!sess) return; B.livePointer = null; sess.scheduleAware(); });

/* open and switch boards */
const origOpen = B.openBoard;
B.openBoard = async (id, ...rest) => {
  if (sess && (!S.board || S.board.id !== id)) await LIVE.detach();
  const r = await origOpen(id, ...rest);
  if (r) LIVE.attach();
  return r;
};
window.addEventListener('beforeunload', () => { if (sess) sess.stop(); });
})();
