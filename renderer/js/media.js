'use strict';
/* media: assets, import of every file kind, video, document viewer, 3D viewer */
(() => {
const B = window.B, S = B.S;
const api = window.api;
const KIND = {
  png:'image', jpg:'image', jpeg:'image', jfif:'image', gif:'image', webp:'image', avif:'image', bmp:'image', svg:'image', ico:'image',
  mp4:'video', m4v:'video', webm:'video', mov:'video', mkv:'video', ogv:'video',
  pdf:'pdf', ai:'ai', psd:'psd', psb:'psd',
  docx:'office', doc:'office', rtf:'office', odt:'office', pptx:'office', ppt:'office', odp:'office',
  glb:'model', gltf:'model', obj:'model', fbx:'model', json:'board'
};
const extOf = n => { const m = /\.([a-z0-9]+)$/i.exec(String(n || '').split(/[?#]/)[0]); return m ? m[1].toLowerCase() : ''; };
B.extOf = extOf;
B.kindOf = (name, type) => KIND[extOf(name)] || (/^image\//.test(type || '') ? 'image' : /^video\//.test(type || '') ? 'video' : type === 'application/pdf' ? 'pdf' : null);

/* ---------- assets ---------- */
const CACHE = new Map();
B.clearAssets = () => { CACHE.clear(); docPages.clear(); pdfDocs.clear(); };
B.forgetAsset = file => { CACHE.delete(file); pdfDocs.delete(file); for (const k of [...docPages.keys()]) if (k.startsWith(file + '|')) docPages.delete(k); };
B.mediaUrl = file => api.media.url(S.board.id, file);
B.asset = file => {
  if (!file) return null;
  let e = CACHE.get(file);
  if (e) return e;
  const img = new Image();
  e = { img, ok: false, err: false };
  img.onload = () => { e.ok = true; B.draw(); };
  img.onerror = () => { e.err = true; B.draw(); };
  img.src = B.mediaUrl(file);
  CACHE.set(file, e);
  return e;
};
B.usedMedia = () => { const s = new Set(); for (const it of S.items) for (const k of ['file', 'poster']) if (it[k]) s.add(it[k]); return [...s]; };

const loadImage = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('This image could not be read')); i.src = src; });
const canvasBuffer = (cv, type, q) => new Promise((res, rej) => cv.toBlob(b => b ? b.arrayBuffer().then(res, rej) : rej(new Error('Could not encode image')), type || 'image/png', q));
B.canvasBuffer = canvasBuffer;
const fitSize = (nw, nh, target) => {
  let k = ((target || 420) / S.view.z) / Math.max(nw, nh);
  if (k > 1 && S.view.z >= 1) k = 1;
  return { w: Math.max(20, nw * k), h: Math.max(20, nh * k) };
};
const shrink = (src, w, h, max) => {
  const k = Math.min(1, max / Math.max(w, h));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
  cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
  return cv;
};
async function imageItemFromCanvas(cv, at){
  const r = await api.media.importBuffer(S.board.id, await canvasBuffer(cv), 'png');
  const sz = fitSize(cv.width, cv.height);
  return { id: B.uid(), t:'image', x: at.x, y: at.y - sz.h / 2, w: sz.w, h: sz.h, file: r.file, nw: cv.width, nh: cv.height };
}

/* ---------- video ---------- */
const videoMeta = src => new Promise((res, rej) => {
  const v = document.createElement('video');
  v.preload = 'metadata'; v.muted = true;
  let done = false;
  v.onloadedmetadata = () => { if (done) return; done = true; res({ v, w: v.videoWidth || 640, h: v.videoHeight || 360, dur: isFinite(v.duration) ? v.duration : 0 }); };
  v.onerror = () => { if (!done){ done = true; rej(new Error('This video format is not supported. Convert it to MP4 and try again.')); } };
  setTimeout(() => { if (!done){ done = true; rej(new Error('The video took too long to open')); } }, 25000);
  v.src = src;
});
async function videoItem(file, at){
  const url = B.mediaUrl(file), meta = await videoMeta(url), v = meta.v;
  await new Promise(res => { let d = false; const fin = () => { if (!d){ d = true; res(); } }; v.onseeked = fin; setTimeout(fin, 8000);
    try { v.currentTime = Math.min(meta.dur > 2 ? 1 : meta.dur * 0.25, Math.max(0, meta.dur - 0.05)); } catch (e){ fin(); } });
  let poster = null;
  try { const cv = shrink(v, meta.w, meta.h, 1280); poster = (await api.media.importBuffer(S.board.id, await canvasBuffer(cv), 'png')).file; } catch (e){}
  v.removeAttribute('src'); v.load();
  const sz = fitSize(meta.w, meta.h);
  return { id: B.uid(), t:'video', x: at.x, y: at.y - sz.h / 2, w: sz.w, h: sz.h, file, poster, nw: meta.w, nh: meta.h, dur: meta.dur, loop: true, rate: 1 };
}
const vid = document.getElementById('vid');
B.videoEl = vid;
B.playing = null;
B.playVideo = it => {
  if (B.playing && B.playing.it === it) return;
  B.closeOverlays();
  B.playing = { it };
  vid.src = B.mediaUrl(it.file);
  vid.loop = it.loop !== false;
  vid.playbackRate = it.rate || 1;
  vid.style.display = 'block';
  B.positionOverlays();
  vid.play().catch(() => {});
  B.refreshUI(); B.draw();
};
B.stopVideo = () => {
  if (!B.playing) return;
  B.playing = null;
  try { vid.pause(); } catch (e){}
  vid.removeAttribute('src'); vid.load();
  vid.style.display = 'none';
  B.refreshUI(); B.draw();
};
B.grabFrame = async () => {
  if (!B.playing || !vid.videoWidth) return;
  const it = B.playing.it, cv = document.createElement('canvas');
  cv.width = vid.videoWidth; cv.height = vid.videoHeight;
  cv.getContext('2d').drawImage(vid, 0, 0);
  try {
    const nit = await imageItemFromCanvas(cv, { x: 0, y: 0 });
    placeBeside(it, nit);
    B.toast('Frame added to the board');
  } catch (e){ B.toast('Could not grab the frame'); }
};
function placeBeside(it, nit){
  const gap = 24 / S.view.z;
  nit.y = it.y; nit.x = it.x + it.w + gap;
  for (let guard = 0; guard < 200; guard++){
    const hit = S.items.find(i => { if (i === it || i.t === 'frame') return false; const b = B.bbox(i); return b.x < nit.x + nit.w && b.x + b.w > nit.x && b.y < nit.y + nit.h && b.y + b.h > nit.y; });
    if (!hit) break;
    const b = B.bbox(hit);
    nit.x = b.x + b.w + gap;
  }
  S.items.push(nit);
  S.sel = new Set([nit.id]);
  B.commit();
}
['timeupdate', 'play', 'pause', 'loadedmetadata'].forEach(ev => vid.addEventListener(ev, () => B.updateVideoBar && B.updateVideoBar()));

/* ---------- PDF and documents ---------- */
let pdfInit = false;
function pdf(){
  if (!pdfInit){
    window.pdfjsLib.GlobalWorkerOptions.workerPort = new Worker('vendor/pdf.worker.mjs', { type: 'module' });
    pdfInit = true;
  }
  return window.pdfjsLib;
}
const PDF_OPTS = { cMapUrl: 'vendor/cmaps/', cMapPacked: true, standardFontDataUrl: 'vendor/standard_fonts/', isEvalSupported: false };
const pdfDocs = new Map(), docPages = new Map();
const openPdf = file => {
  if (!pdfDocs.has(file)) pdfDocs.set(file, pdf().getDocument({ url: B.mediaUrl(file), ...PDF_OPTS }).promise);
  return pdfDocs.get(file);
};
async function renderPage(doc, n, width, maxSide){
  const page = await doc.getPage(n), base = page.getViewport({ scale: 1 });
  let scale = width / base.width;
  if (maxSide) scale = Math.min(scale, maxSide / Math.max(base.width, base.height));
  const vp = page.getViewport({ scale });
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(vp.width)); cv.height = Math.max(1, Math.round(vp.height));
  const c = cv.getContext('2d');
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, cv.width, cv.height);
  await page.render({ canvasContext: c, viewport: vp }).promise;
  return cv;
}
B.docImage = it => {
  const page = it.page || 0;
  if (page === 0 && it.poster) return B.asset(it.poster);
  const key = it.file + '|' + page;
  let e = docPages.get(key);
  if (e) return e;
  e = { img: null, ok: false, err: false };
  docPages.set(key, e);
  openPdf(it.file).then(d => renderPage(d, page + 1, 1400, 2400)).then(cv => { e.img = cv; e.ok = true; B.draw(); }).catch(() => { e.err = true; B.draw(); });
  return e;
};
async function docItem(file, at, kind){
  const doc = await openPdf(file);
  const cv = await renderPage(doc, 1, 1400, 2400);
  const poster = (await api.media.importBuffer(S.board.id, await canvasBuffer(cv), 'png')).file;
  const sz = fitSize(cv.width, cv.height, 460);
  return { id: B.uid(), t:'doc', x: at.x, y: at.y - sz.h / 2, w: sz.w, h: sz.h, file, poster, pages: doc.numPages, page: 0, kind: kind || 'pdf', nw: cv.width, nh: cv.height };
}
B.pagesToBoard = async it => {
  if (it.t !== 'doc') return;
  const doc = await openPdf(it.file), n = doc.numPages;
  if (n > 40 && !(await B.confirm('Place ' + n + ' pages on the board?', 'Each page becomes its own image.', 'Place pages'))) return;
  B.closeOverlays();
  const cols = n > 6 ? 4 : n > 2 ? 2 : 1, gap = 24, made = [];
  for (let i = 1; i <= n; i++){
    B.toast('Placing page ' + i + ' of ' + n, 60000);
    try {
      const cv = await renderPage(doc, i, 1400, 2400);
      const r = await api.media.importBuffer(S.board.id, await canvasBuffer(cv), 'png');
      const w = it.w, h = it.w * cv.height / cv.width, k = i - 1;
      made.push({ id: B.uid(), t:'image', x: it.x + it.w + 60 + (k % cols) * (w + gap), y: it.y + Math.floor(k / cols) * (h + gap), w, h, file: r.file, nw: cv.width, nh: cv.height, outline: true, oc: 'gray', ow: 1 });
    } catch (e){}
  }
  B.hideToast();
  if (!made.length) return;
  S.items.push(...made);
  S.sel = new Set(made.map(i => i.id));
  B.commit();
  B.fitView(made);
  B.toast(made.length + ' pages placed. Draw or write on top of them.');
};

/* ---------- PSD and AI ---------- */
const BLEND = { 'multiply':'multiply', 'screen':'screen', 'overlay':'overlay', 'darken':'darken', 'lighten':'lighten', 'color dodge':'color-dodge', 'color burn':'color-burn',
  'hard light':'hard-light', 'soft light':'soft-light', 'difference':'difference', 'exclusion':'exclusion', 'hue':'hue', 'saturation':'saturation', 'color':'color', 'luminosity':'luminosity' };
function compositeLayers(psd){
  const cv = document.createElement('canvas');
  cv.width = psd.width; cv.height = psd.height;
  const c = cv.getContext('2d');
  const walk = (layers, alpha) => {
    for (const l of layers || []){
      if (l.hidden) continue;
      const a = alpha * (l.opacity === undefined ? 1 : l.opacity);
      if (l.children) walk(l.children, a);
      else if (l.canvas){
        c.globalAlpha = a;
        c.globalCompositeOperation = BLEND[l.blendMode] || 'source-over';
        c.drawImage(l.canvas, l.left || 0, l.top || 0);
      }
    }
  };
  walk(psd.children, 1);
  return cv;
}
async function psdItem(bytes, at){
  let psd = window.agPsd.readPsd(bytes, { skipLayerImageData: true, skipThumbnail: true });
  let cv = psd.canvas;
  if (!cv){ psd = window.agPsd.readPsd(bytes, { skipThumbnail: true }); cv = psd.canvas || compositeLayers(psd); }
  if (!cv || !cv.width) throw new Error('This PSD has no image data');
  return imageItemFromCanvas(shrink(cv, cv.width, cv.height, 4096), at);
}
async function aiItem(bytes, at){
  const head = new TextDecoder('latin1').decode(new Uint8Array(bytes, 0, Math.min(1024, bytes.byteLength)));
  if (!head.includes('%PDF')) throw new Error('This AI file was saved without PDF compatibility. In Illustrator, save it again with "Create PDF Compatible File" ticked.');
  const doc = await pdf().getDocument({ data: new Uint8Array(bytes.slice(0)), ...PDF_OPTS }).promise;
  if (doc.numPages > 1){
    const r = await api.media.importBuffer(S.board.id, bytes, 'pdf');
    return docItem(r.file, at, 'ai');
  }
  return imageItemFromCanvas(await renderPage(doc, 1, 3000, 3600), at);
}

/* ---------- 3D models ---------- */
async function modelItem(file, at){
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-3000px;top:0;width:800px;height:600px;pointer-events:none';
  document.body.appendChild(holder);
  let poster = null, stats = null;
  const v = window.BB3D.create(holder, { bg: '#2b2c30' });
  try {
    stats = await v.load(B.mediaUrl(file), extOf(file));
    const img = await loadImage(v.snapshot());
    poster = (await api.media.importBuffer(S.board.id, await canvasBuffer(shrink(img, img.naturalWidth, img.naturalHeight, 1200)), 'png')).file;
  } finally { v.dispose(); holder.remove(); }
  const sz = fitSize(800, 600, 460);
  return { id: B.uid(), t:'model', x: at.x, y: at.y - sz.h / 2, w: sz.w, h: sz.h, file, poster, tris: stats.tris, dims: [stats.size.x, stats.size.y, stats.size.z], vg: true, vbg: '#2b2c30' };
}

/* ---------- viewers ---------- */
const docview = document.getElementById('docview'), m3d = document.getElementById('m3d');
B.viewing = null;
B.positionOverlays = () => {
  const z = S.view.z;
  if (B.playing){
    const it = B.playing.it;
    vid.style.transform = `translate(${it.x * z + S.view.x}px,${it.y * z + S.view.y}px) scale(${z})`;
    vid.style.width = it.w + 'px'; vid.style.height = it.h + 'px';
  }
  if (B.viewing){
    const it = B.viewing.it, el = B.viewing.el;
    const w = Math.round(it.w * z), h = Math.round(it.h * z);
    el.style.transform = `translate(${Math.round(it.x * z + S.view.x)}px,${Math.round(it.y * z + S.view.y)}px)`;
    if (el._w !== w || el._h !== h){ el._w = w; el._h = h; el.style.width = w + 'px'; el.style.height = h + 'px'; if (B.viewing.viewer) B.viewing.viewer.resize(); }
  }
};
B.closeOverlays = () => { B.stopVideo(); B.closeViewer(); };
B.closeViewer = () => {
  const v = B.viewing;
  if (!v) return;
  B.viewing = null;
  if (v.viewer){ try { v.viewer.dispose(); } catch (e){} }
  if (v.observer) v.observer.disconnect();
  v.el.style.display = 'none'; v.el.innerHTML = ''; v.el._w = 0;
  B.refreshUI(); B.draw();
};
B.openViewer = async it => {
  if (B.viewing && B.viewing.it === it) return;
  B.closeOverlays();
  if (it.t === 'doc') return openDoc(it);
  if (it.t === 'model') return openModel(it);
};
async function openDoc(it){
  const el = docview;
  el.innerHTML = ''; el.style.display = 'block'; el.scrollTop = 0;
  const view = B.viewing = { it, el, kind: 'doc', page: it.page || 0 };
  B.positionOverlays(); B.refreshUI(); B.draw();
  let doc;
  try { doc = await openPdf(it.file); } catch (e){ B.closeViewer(); B.toast('This document could not be opened'); return; }
  if (B.viewing !== view) return;
  const ratio = it.nh / it.nw, slots = [];
  for (let i = 0; i < doc.numPages; i++){
    const d = document.createElement('div');
    d.className = 'dpage'; d.style.aspectRatio = String(1 / ratio); d.dataset.i = i;
    el.appendChild(d); slots.push(d);
  }
  const px = Math.min(2200, Math.max(700, el.clientWidth * (window.devicePixelRatio || 1) * 1.5));
  view.observer = new IntersectionObserver(entries => {
    for (const en of entries){
      const d = en.target;
      if (!en.isIntersecting || d._done) continue;
      d._done = true;
      renderPage(doc, +d.dataset.i + 1, px, 3200).then(cv => { if (B.viewing !== view) return; d.style.aspectRatio = cv.width + ' / ' + cv.height; d.appendChild(cv); }).catch(() => {});
    }
  }, { root: el, rootMargin: '300px' });
  slots.forEach(s => view.observer.observe(s));
  el.onscroll = () => {
    const mid = el.scrollTop + el.clientHeight / 2;
    let cur = 0;
    for (const s of slots){ if (s.offsetTop <= mid) cur = +s.dataset.i; else break; }
    if (cur !== view.page){ view.page = cur; B.updateViewerBar && B.updateViewerBar(); }
  };
  view.go = i => { const s = slots[B.clamp(i, 0, slots.length - 1)]; if (s) el.scrollTop = s.offsetTop; };
  if (it.page) requestAnimationFrame(() => view.go(it.page));
  B.updateViewerBar && B.updateViewerBar();
}
async function openModel(it){
  const el = m3d;
  el.innerHTML = ''; el.style.display = 'block';
  const view = B.viewing = { it, el, kind: 'model' };
  B.positionOverlays(); B.refreshUI(); B.draw();
  let viewer;
  try {
    viewer = window.BB3D.create(el, { bg: it.vbg || '#2b2c30', grid: it.vg !== false });
    view.viewer = viewer;
    const st = await viewer.load(B.mediaUrl(it.file), extOf(it.file));
    if (B.viewing !== view){ viewer.dispose(); return; }
    viewer.setWireframe(!!it.vw); viewer.setFlat(!!it.vf);
    viewer.start();
    view.stats = st;
  } catch (e){
    B.closeViewer();
    B.toast('This 3D model could not be opened. ' + (e && e.message ? e.message : ''));
    return;
  }
  B.updateViewerBar && B.updateViewerBar();
}
B.modelSet = (k, v) => {
  const view = B.viewing;
  if (!view || !view.viewer) return;
  const it = view.it;
  if (k === 'wire'){ it.vw = v; view.viewer.setWireframe(v); }
  else if (k === 'flat'){ it.vf = v; view.viewer.setFlat(v); }
  else if (k === 'grid'){ it.vg = v; view.viewer.setGrid(v); }
  else if (k === 'bg'){ it.vbg = v; view.viewer.setBackground(v); }
  B.scheduleSave(); B.updateViewerBar();
};
B.modelShot = async () => {
  const view = B.viewing;
  if (!view || !view.viewer) return;
  try {
    const img = await loadImage(view.viewer.snapshot());
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    cv.getContext('2d').drawImage(img, 0, 0);
    const nit = await imageItemFromCanvas(cv, { x: 0, y: 0 });
    nit.w = view.it.w; nit.h = view.it.w * cv.height / cv.width;
    placeBeside(view.it, nit);
    B.toast('Screenshot added to the board');
  } catch (e){ B.toast('Could not take the screenshot'); }
};
B.docSetCover = () => {
  const v = B.viewing;
  if (!v || v.kind !== 'doc') return;
  v.it.page = v.page;
  B.commit();
  B.toast('The board now shows page ' + (v.page + 1));
};

/* ---------- import ---------- */
async function bytesOf(src){ return src.file ? src.file.arrayBuffer() : (async () => { const b = await api.file.read(src.path); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); })(); }
async function storeFile(src, ext){
  if (src.path) return (await api.media.importPath(S.board.id, src.path)).file;
  return (await api.media.importBuffer(S.board.id, await src.file.arrayBuffer(), ext)).file;
}
async function addOne(src, at){
  const name = src.name || src.path || '', ext = extOf(name) || ((src.file && src.file.type) || '').split('/')[1] || '';
  const kind = B.kindOf(name, src.file && src.file.type);
  if (!kind) throw new Error('This file type is not supported');
  if (kind === 'image'){
    const file = await storeFile(src, ext === 'jpeg' ? 'jpg' : ext || 'png');
    const img = await loadImage(B.mediaUrl(file));
    const nw = img.naturalWidth || 400, nh = img.naturalHeight || 300, sz = fitSize(nw, nh);
    CACHE.set(file, { img, ok: true, err: false });
    return { id: B.uid(), t:'image', x: at.x, y: at.y - sz.h / 2, w: sz.w, h: sz.h, file, nw, nh };
  }
  if (kind === 'video') return videoItem(await storeFile(src, ext || 'mp4'), at);
  if (kind === 'pdf') return docItem(await storeFile(src, 'pdf'), at, 'pdf');
  if (kind === 'psd') return psdItem(await bytesOf(src), at);
  if (kind === 'ai') return aiItem(await bytesOf(src), at);
  if (kind === 'office'){
    const p = src.path || await api.file.temp(await src.file.arrayBuffer(), ext);
    const r = await api.media.toPdf(S.board.id, p);
    return docItem(r.file, at, ext);
  }
  if (kind === 'model'){
    const file = src.path ? (await api.media.importModel(S.board.id, src.path)).file
      : (await api.media.importBuffer(S.board.id, await src.file.arrayBuffer(), ext)).file;
    return modelItem(file, at);
  }
  throw new Error('This file type is not supported');
}
B.addSources = async (sources, at) => {
  const boards = sources.filter(s => B.kindOf(s.name || s.path) === 'board');
  for (const b of boards){ try { B.importBoardText(b.file ? await b.file.text() : new TextDecoder().decode(await api.file.read(b.path))); } catch (e){} }
  sources = sources.filter(s => !boards.includes(s));
  if (!sources.length) return [];
  const made = [], failed = [];
  let x = at.x, n = 0;
  for (const src of sources){
    n++;
    const label = String(src.name || src.path || 'file').split(/[\\/]/).pop();
    B.toast(sources.length > 1 ? `Adding ${n} of ${sources.length}: ${label}` : 'Adding ' + label, 180000);
    try {
      const it = await addOne(src, { x, y: at.y });
      if (!made.length){ it.x -= it.w / 2; x = it.x; }
      S.items.push(it); made.push(it);
      x = it.x + it.w + 24 / S.view.z;
      B.draw();
    } catch (e){ failed.push(label + ': ' + ((e && e.message) || 'failed')); }
  }
  B.hideToast();
  if (made.length){ S.sel = new Set(made.map(i => i.id)); B.setTool('select'); B.commit(); }
  if (failed.length) B.toast(failed.length === 1 ? failed[0] : failed.length + ' files could not be added. ' + failed[0], 7000);
  else if (made.length) B.toast(made.length > 1 ? made.length + ' files added' : 'Added');
  return made;
};
B.addFiles = (fileList, at) => B.addSources([...fileList].map(f => ({ path: api.media.pathOf(f), file: f, name: f.name })), at);
B.addPaths = (paths, at) => B.addSources(paths.map(p => ({ path: p, name: p })), at);
B.addDataUrl = async (dataUrl, at) => {
  const m = /^data:([^;,]+)[^,]*,(.*)$/s.exec(dataUrl);
  if (!m) return [];
  const bin = atob(m[2].replace(/\s/g, '')), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const ext = (m[1].split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
  return B.addSources([{ file: new File([u8], 'pasted.' + ext, { type: m[1] }), name: 'pasted.' + ext }], at);
};
B.addUrl = async (url, at) => {
  B.toast('Downloading image', 60000);
  try {
    const r = await api.media.importUrl(S.board.id, url);
    B.hideToast();
    const kind = B.kindOf(r.file);
    let it;
    if (kind === 'video') it = await videoItem(r.file, at);
    else {
      const img = await loadImage(B.mediaUrl(r.file));
      const sz = fitSize(img.naturalWidth || 400, img.naturalHeight || 300);
      it = { id: B.uid(), t:'image', x: at.x, y: at.y - sz.h / 2, w: sz.w, h: sz.h, file: r.file, nw: img.naturalWidth, nh: img.naturalHeight };
    }
    it.x -= it.w / 2;
    S.items.push(it); S.sel = new Set([it.id]); B.setTool('select'); B.commit();
    return true;
  } catch (e){ B.hideToast(); B.toast('Could not add that image. ' + ((e && e.message) || '')); return false; }
};
B.pickFiles = async () => {
  const paths = await api.dialog.openFiles();
  if (paths.length) await B.addPaths(paths, B.toWorld((innerWidth + B.leftEdge()) / 2, innerHeight / 2));
};
})();
