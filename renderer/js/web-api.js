/* Blackbox in a browser: the same window.api the desktop app gets from Electron, built on browser storage.
 * Boards and files live in this browser (IndexedDB). A service worker serves the files under media/. */
(() => {
'use strict';
if (window.api) return; // desktop app
const VERSION = '2.2.0';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const enc = rel => String(rel).split('/').map(encodeURIComponent).join('/');
const listeners = new Set();
const emit = p => { for (const fn of listeners){ try { fn(p); } catch (e){} } };

/* ---------- storage ---------- */
let dbp = null;
const db = () => dbp || (dbp = new Promise((res, rej) => {
  const r = indexedDB.open('blackbox', 1);
  r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('boards', { keyPath: 'id' }); d.createObjectStore('media'); d.createObjectStore('history'); };
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error || new Error('Storage is not available in this browser'));
}));
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const store = async (name, mode) => (await db()).transaction(name, mode || 'readonly').objectStore(name);
const get = async (name, key) => req((await store(name)).get(key));
const put = async (name, val, key) => req((await store(name, 'readwrite')).put(val, key));
const del = async (name, key) => req((await store(name, 'readwrite')).delete(key));
const range = pre => IDBKeyRange.bound(pre, pre + '￿');
const keysOf = async (name, pre) => req((await store(name)).getAllKeys(range(pre)));
const delRange = async (name, pre) => req((await store(name, 'readwrite')).delete(range(pre)));
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', pdf: 'application/pdf' };
const typeOf = rel => TYPES[String(rel).split('.').pop().toLowerCase()] || 'application/octet-stream';
const putMedia = (id, rel, data) => put('media', data instanceof Blob ? new Blob([data], { type: typeOf(rel) }) : new Blob([data], { type: typeOf(rel) }), id + '/' + rel);
const cleanExt = ext => String(ext || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';

const loadSettings = () => { try { return JSON.parse(localStorage.getItem('blackbox-settings') || '{}'); } catch (e){ return {}; } };
let settings = loadSettings();
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/* the service worker serves media/ from storage; wait until it controls this page */
const swReady = (async () => {
  if (!('serviceWorker' in navigator)) throw new Error('This browser cannot run Blackbox. Use a current Safari, Chrome, Edge or Firefox.');
  await navigator.serviceWorker.register('sw.js');
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) await new Promise(r => { navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }); setTimeout(r, 4000); });
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e){}
})();

/* files the person picked, addressed by a token so the rest of the app can treat them like paths */
const picked = new Map();
const tokenFor = f => { const t = 'picked:' + uid() + '/' + f.name; picked.set(t, f); return t; };
const fileOf = t => { const f = picked.get(t); if (!f) throw new Error('That file is no longer available. Add it again.'); return f; };
const pick = (accept, multiple) => new Promise(res => {
  const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = !!multiple; if (accept) inp.accept = accept;
  inp.style.display = 'none'; document.body.appendChild(inp);
  const done = v => { inp.remove(); res(v); };
  inp.addEventListener('change', () => done([...inp.files]));
  inp.addEventListener('cancel', () => done([]));
  inp.click();
});
const download = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); return name; };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/* ---------- boards ---------- */
const metaOf = b => ({ id: b.id, name: b.name, updated: b.updated, items: (b.items || []).length, locked: false, unlocked: false, dir: '' });
const lastSnap = new Map();
async function snapshot(id, force){
  const b = await get('boards', id); if (!b) return;
  const now = Date.now();
  if (!force && now - (lastSnap.get(id) || 0) < 10 * 60 * 1000) return;
  lastSnap.set(id, now);
  await put('history', JSON.stringify(b), id + '/' + String(now).padStart(15, '0'));
  const ks = await keysOf('history', id + '/');
  for (const k of ks.slice(0, Math.max(0, ks.length - 40))) await del('history', k);
}
let release = null;

window.api = {
  on: fn => { listeners.add(fn); },
  settings: {
    get: async () => { await swReady; return { ...settings, platform: isMac ? 'darwin' : 'web', web: true, version: VERSION, hasRoot: true, dataRoot: 'This browser' }; },
    set: async p => { Object.assign(settings, p || {}); try { localStorage.setItem('blackbox-settings', JSON.stringify(settings)); } catch (e){} return true; }
  },
  root: { info: async () => ({ root: 'This browser', exists: true, suggested: '', legacy: null, legacyCount: 0 }), pick: async () => null, set: async () => true },
  boards: {
    list: async () => (await req((await store('boards')).getAll())).map(metaOf).sort((a, b) => b.updated - a.updated),
    sizes: async () => {
      const out = {}, st = await store('boards'), all = await req(st.getAll());
      for (const b of all) out[b.id] = JSON.stringify(b).length;
      await new Promise(async (res, rej) => {
        const c = (await store('media')).openCursor();
        c.onsuccess = () => { const cur = c.result; if (!cur){ res(); return; } const id = String(cur.key).split('/')[0]; out[id] = (out[id] || 0) + (cur.value.size || 0); cur.continue(); };
        c.onerror = () => rej(c.error);
      });
      return out;
    },
    create: async name => { const b = { id: uid(), name: String(name || 'Untitled board').slice(0, 80), updated: Date.now(), items: [], view: null, guides: [], bg: null }; await put('boards', b); return metaOf(b); },
    read: async id => { const b = await get('boards', id); if (!b) throw new Error('Board not found'); return { ...b, locked: false }; },
    write: async (id, data) => {
      const b = await get('boards', id); if (!b) throw new Error('Board not found');
      await snapshot(id, false);
      const n = { ...b, ...data, id, updated: Date.now() };
      n.name = String(n.name || 'Untitled board').slice(0, 80);
      await put('boards', n);
      return metaOf(n);
    },
    claim: async id => {
      if (release){ release(); release = null; }
      if (!id || !navigator.locks) return true;
      return new Promise(res => { navigator.locks.request('blackbox-board-' + id, { ifAvailable: true }, lock => { if (!lock){ res(false); return; } res(true); return new Promise(r => { release = r; }); }); });
    },
    remove: async id => { await del('boards', id); await delRange('media', id + '/'); await delRange('history', id + '/'); return true; },
    duplicate: async id => {
      const b = await get('boards', id); if (!b) throw new Error('Board not found');
      const n = { ...JSON.parse(JSON.stringify(b)), id: uid(), name: (b.name + ' copy').slice(0, 80), updated: Date.now(), live: null };
      for (const k of await keysOf('media', id + '/')) await put('media', await get('media', k), n.id + k.slice(id.length));
      await put('boards', n);
      return metaOf(n);
    },
    reveal: async () => true,
    cleanup: async (id, used) => {
      const keep = new Set(used || []), tops = new Set((used || []).filter(f => f.includes('/')).map(f => f.split('/')[0]));
      let n = 0;
      for (const k of await keysOf('media', id + '/')){ const rel = k.slice(id.length + 1); if (keep.has(rel) || tops.has(rel.split('/')[0])) continue; await del('media', k); n++; }
      return n;
    },
    unlock: async () => true, lockNow: async () => true,
    setPassword: async () => { throw new Error('Password lock is part of the Windows app'); },
    removePassword: async () => true
  },
  history: {
    list: async id => (await keysOf('history', id + '/')).map(k => ({ ts: parseInt(k.slice(id.length + 1), 10), size: 0 })).sort((a, b) => b.ts - a.ts),
    restore: async (id, ts) => {
      const raw = await get('history', id + '/' + String(parseInt(ts, 10)).padStart(15, '0'));
      if (!raw) throw new Error('That version no longer exists');
      await snapshot(id, true);
      const j = JSON.parse(raw); j.id = id; j.updated = Date.now();
      await put('boards', j);
      return true;
    },
    snapshot: async id => { await snapshot(id, true); return true; }
  },
  media: {
    importPath: async (id, t) => { const f = fileOf(t), name = uid() + '.' + cleanExt(f.name.split('.').pop()); await putMedia(id, name, f); return { file: name, size: f.size }; },
    importModel: async (id, t) => { const f = fileOf(t), name = uid() + '_model/' + f.name.replace(/[\\/]/g, '_'); await putMedia(id, name, f); return { file: name, size: f.size }; },
    importBuffer: async (id, buf, ext) => { const name = uid() + '.' + cleanExt(ext || 'png'); await putMedia(id, name, buf); return { file: name, size: buf.byteLength || buf.size || 0 }; },
    importUrl: async (id, url) => {
      let res; try { res = await fetch(url, { mode: 'cors' }); } catch (e){ throw new Error('That site does not allow its pictures to be fetched. Save the picture first, then drop the file here.'); }
      if (!res.ok) throw new Error('Could not download that file');
      const blob = await res.blob(), ext = cleanExt((blob.type.split('/')[1] || url.split('?')[0].split('.').pop() || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg'));
      const name = uid() + '.' + ext; await putMedia(id, name, blob);
      return { file: name, size: blob.size, type: blob.type };
    },
    toPdf: async () => { throw new Error('Word and PowerPoint files open in the Windows app. Here, save the file as a PDF first and add the PDF.'); },
    showItem: async () => true,
    url: (id, rel) => new URL('media/' + id + '/' + enc(rel), document.baseURI).href,
    pathOf: () => null
  },
  live: {
    host: async () => { throw new Error('Office network sharing is part of the Windows app'); }, unhost: async () => true, find: async () => [], direct: async () => false, addresses: async () => [],
    has: async (id, rel) => !!(await get('media', id + '/' + rel)),
    put: async (id, rel, buf) => { if (await get('media', id + '/' + rel)) return false; await putMedia(id, rel, buf); return true; },
    list: async (id, rel) => { const top = String(rel).split('/')[0]; if (await get('media', id + '/' + top)) return [top]; return (await keysOf('media', id + '/' + top + '/')).map(k => k.slice(id.length + 1)).slice(0, 500); }
  },
  file: { read: async t => new Uint8Array(await fileOf(t).arrayBuffer()), temp: async (buf, ext) => tokenFor(new File([buf], 'file.' + cleanExt(ext))) },
  dialog: {
    openFiles: async () => (await pick('', true)).map(tokenFor),
    openBoardFile: async () => { const f = (await pick('.json,application/json', false))[0]; return f ? { path: f.name, text: await f.text() } : null; },
    save: async (name, data, kind) => download(name, kind === 'base64' ? new Blob([unb64(data)]) : kind === 'bytes' ? new Blob([data]) : new Blob([String(data)], { type: 'application/json' }))
  },
  shell: { open: async url => { if (/^(https?:|mailto:)/i.test(url)) window.open(url, '_blank', 'noopener'); return true; } },
  clipboard: { image: async dataUrl => { const blob = await (await fetch(dataUrl)).blob(); await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); return true; } },
  print: {
    image: async dataUrl => {
      const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
      document.body.appendChild(fr);
      const d = fr.contentDocument; d.open(); d.write('<!doctype html><title>Blackbox</title><style>@page{margin:10mm}html,body{margin:0}img{max-width:100%;max-height:100vh;display:block;margin:auto}</style><img>'); d.close();
      const img = d.querySelector('img');
      await new Promise(r => { img.onload = r; img.onerror = r; img.src = dataUrl; });
      fr.contentWindow.focus(); fr.contentWindow.print();
      setTimeout(() => fr.remove(), 60000);
      return true;
    }
  },
  win: { alwaysOnTop: async () => true, opacity: async () => true, open: async id => { window.open(location.pathname + '?solo=1&board=' + encodeURIComponent(id), '_blank'); return true; } },
  hotkey: { set: async () => true },
  snip: {
    /* a picture of a screen, window or tab, straight onto the board */
    start: async () => {
      let stream;
      try { stream = await navigator.mediaDevices.getDisplayMedia({ video: true }); } catch (e){ return false; }
      try {
        const v = document.createElement('video'); v.srcObject = stream; v.muted = true; await v.play();
        await new Promise(r => setTimeout(r, 350));
        const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
        emit({ type: 'screenshot', dataUrl: c.toDataURL('image/png') });
      } finally { stream.getTracks().forEach(t => t.stop()); }
      return true;
    },
    get: async () => null, done: async () => true
  },
  convert: { job: async () => null, done: async () => true }
};
})();
