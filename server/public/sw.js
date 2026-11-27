/* Blackbox in a browser: serves board files from this browser's storage and keeps the app available offline */
const SHELL = 'blackbox-shell-v1';
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', pdf: 'application/pdf', glb: 'model/gltf-binary', gltf: 'model/gltf+json' };
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

let dbp = null;
const db = () => dbp || (dbp = new Promise((res, rej) => {
  const r = indexedDB.open('blackbox', 1);
  r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('boards', { keyPath: 'id' }); d.createObjectStore('media'); d.createObjectStore('history'); };
  r.onsuccess = () => res(r.result); r.onerror = () => { dbp = null; rej(r.error); };
}));
const getMedia = async key => new Promise(async (res, rej) => { const r = (await db()).transaction('media').objectStore('media').get(key); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

async function media(request, key){
  let blob;
  try { blob = await getMedia(key); } catch (e){}
  if (!blob) return new Response('Not found', { status: 404 });
  const type = TYPES[key.split('.').pop().toLowerCase()] || blob.type || 'application/octet-stream';
  const size = blob.size, head = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
  if (m && (m[1] || m[2])){
    let start = m[1] ? parseInt(m[1], 10) : Math.max(0, size - parseInt(m[2], 10));
    let end = m[1] && m[2] ? Math.min(parseInt(m[2], 10), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
    return new Response(blob.slice(start, end + 1, type), { status: 206, headers: { ...head, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) } });
  }
  return new Response(blob.slice(0, size, type), { status: 200, headers: { ...head, 'Content-Length': String(size) } });
}
async function shell(request){
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(request);
    if (res.ok && res.type === 'basic') cache.put(request, res.clone());
    return res;
  } catch (e){
    const hit = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });
    if (hit) return hit;
    if (request.mode === 'navigate'){ const idx = await cache.match(new URL('./', self.registration.scope).href) || await cache.match(new URL('index.html', self.registration.scope).href); if (idx) return idx; }
    throw e;
  }
}
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  const base = new URL(self.registration.scope).pathname;
  if (url.pathname.startsWith(base + 'media/')){ e.respondWith(media(e.request, decodeURIComponent(url.pathname.slice((base + 'media/').length)))); return; }
  if (e.request.method !== 'GET' || url.pathname.startsWith(base + 'room/')) return;
  e.respondWith(shell(e.request));
});
