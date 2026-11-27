'use strict';
const { app, BrowserWindow, protocol, ipcMain, dialog, shell, screen, clipboard, nativeImage, globalShortcut, desktopCapturer, session, net, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const crypto = require('crypto');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');
const { execFile } = require('child_process');

const IS_WIN = process.platform === 'win32';
const RENDERER = path.join(__dirname, 'renderer');
const USER = app.getPath('userData');
const SETTINGS_FILE = path.join(USER, 'settings.json');
const TMP = path.join(os.tmpdir(), 'blackbox-tmp');

const MIME = {
  '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.json':'application/json',
  '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.jfif':'image/jpeg', '.gif':'image/gif', '.ico':'image/x-icon',
  '.webp':'image/webp', '.avif':'image/avif', '.svg':'image/svg+xml', '.bmp':'image/bmp',
  '.mp4':'video/mp4', '.m4v':'video/mp4', '.webm':'video/webm', '.mov':'video/quicktime', '.mkv':'video/x-matroska', '.ogv':'video/ogg',
  '.pdf':'application/pdf', '.woff2':'font/woff2', '.wasm':'application/wasm', '.bcmap':'application/octet-stream', '.pfb':'application/octet-stream', '.ttf':'font/ttf',
  '.glb':'model/gltf-binary', '.gltf':'model/gltf+json', '.obj':'text/plain', '.mtl':'text/plain', '.fbx':'application/octet-stream', '.bin':'application/octet-stream'
};
const OPEN_EXT = ['png','jpg','jpeg','jfif','gif','webp','avif','bmp','svg','ico','mp4','m4v','webm','mov','mkv','ogv',
  'pdf','ai','psd','psb','docx','doc','rtf','odt','pptx','ppt','odp','glb','gltf','obj','fbx'];

const uid = () => crypto.randomBytes(6).toString('hex');
const safeId = id => typeof id === 'string' && /^[a-z0-9_-]{4,40}$/i.test(id);

/* ---------- settings ---------- */
const DEFAULTS = {
  dataRoot: null, theme: 'light', alwaysOnTop: false, opacity: 1, ruler: true, minimap: true, sidebar: true, snap: true,
  lastBoard: null, tabs: [], bounds: null, maximized: false, hotkey: 'Alt+Shift+S', font: ''
};
let settings = { ...DEFAULTS };
function loadSettings(){
  try { Object.assign(settings, JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'))); } catch (e){}
}
let saveTimer = null;
function flushSettings(){
  clearTimeout(saveTimer);
  try { fs.mkdirSync(USER, { recursive: true }); fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2)); } catch (e){}
}
function saveSettings(){ clearTimeout(saveTimer); saveTimer = setTimeout(flushSettings, 200); }

/* ---------- crypto ---------- */
const MAGIC = Buffer.from('BBXE1');
const HEAD = MAGIC.length + 16;
const deriveKey = (pw, salt) => new Promise((res, rej) => crypto.scrypt(String(pw), salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }, (e, k) => e ? rej(e) : res(k)));
function ivAt(iv, block){
  let n = (BigInt('0x' + iv.toString('hex')) + BigInt(block)) & ((1n << 128n) - 1n);
  return Buffer.from(n.toString(16).padStart(32, '0'), 'hex');
}
function encBuffer(key, buf){
  const iv = crypto.randomBytes(16), c = crypto.createCipheriv('aes-256-ctr', key, iv);
  return Buffer.concat([MAGIC, iv, c.update(buf), c.final()]);
}
async function isEncFile(file){
  let fh;
  try {
    fh = await fsp.open(file, 'r');
    const b = Buffer.alloc(MAGIC.length);
    const { bytesRead } = await fh.read(b, 0, MAGIC.length, 0);
    return bytesRead === MAGIC.length && b.equals(MAGIC);
  } catch (e){ return false; } finally { if (fh) await fh.close(); }
}
async function readIv(file){
  const fh = await fsp.open(file, 'r');
  try { const b = Buffer.alloc(16); await fh.read(b, 0, 16, MAGIC.length); return b; } finally { await fh.close(); }
}
async function encFileTo(key, src, dst){
  const iv = crypto.randomBytes(16);
  const out = fs.createWriteStream(dst);
  out.write(Buffer.concat([MAGIC, iv]));
  await pipeline(fs.createReadStream(src), crypto.createCipheriv('aes-256-ctr', key, iv), out);
}
async function decFileTo(key, src, dst){
  const iv = await readIv(src);
  await pipeline(fs.createReadStream(src, { start: HEAD }), crypto.createDecipheriv('aes-256-ctr', key, iv), fs.createWriteStream(dst));
}
function decStream(key, file, iv, start, end){
  const aligned = start - (start % 16);
  let skip = start - aligned;
  const dec = crypto.createDecipheriv('aes-256-ctr', key, ivAt(iv, aligned / 16));
  const cut = new Transform({ transform(chunk, enc, cb){
    if (skip > 0){ const n = Math.min(skip, chunk.length); skip -= n; chunk = chunk.subarray(n); }
    cb(null, chunk.length ? chunk : undefined);
  } });
  const src = fs.createReadStream(file, { start: HEAD + aligned, end: HEAD + end });
  src.on('error', e => cut.destroy(e));
  dec.on('error', e => cut.destroy(e));
  return src.pipe(dec).pipe(cut);
}
function sealJSON(key, obj){
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(Buffer.from(JSON.stringify(obj), 'utf8')), c.final()]);
  return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), ct: ct.toString('base64') };
}
function openJSON(key, box){
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(box.iv, 'base64'));
  d.setAuthTag(Buffer.from(box.tag, 'base64'));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(box.ct, 'base64')), d.final()]).toString('utf8'));
}

/* ---------- board storage ---------- */
let index = new Map();          // id -> { dir, name, locked, updated, items }
const keys = new Map();         // id -> Buffer key (unlocked for this session)
const lastSnap = new Map();     // id -> timestamp of newest history snapshot
const queues = new Map();       // id -> promise chain, serialises writes
const root = () => settings.dataRoot;
const hasRoot = () => !!settings.dataRoot && fs.existsSync(settings.dataRoot);
const entryOf = id => { const e = index.get(id); if (!e) throw new Error('Board not found'); return e; };
const boardDir = id => path.join(root(), entryOf(id).dir);
const mediaDir = id => path.join(boardDir(id), 'media');
const boardFile = id => path.join(boardDir(id), 'board.json');
const cleanName = n => String(n || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 50) || 'Board';
const folderFor = (name, id) => `${cleanName(name)} [${id}]`;
const CONTENT_KEYS = ['items', 'view', 'guides', 'bg', 'live'];
const contentOf = d => { const o = {}; for (const k of CONTENT_KEYS) if (d[k] !== undefined) o[k] = d[k]; return o; };

async function scan(){
  index = new Map();
  if (!hasRoot()) return;
  let dirs = [];
  try { dirs = await fsp.readdir(root(), { withFileTypes: true }); } catch (e){ return; }
  for (const d of dirs){
    if (!d.isDirectory() || d.name.startsWith('.')) continue;
    const f = path.join(root(), d.name, 'board.json');
    try {
      const j = JSON.parse(await fsp.readFile(f, 'utf8'));
      let id = safeId(j.id) ? j.id : (safeId(d.name) ? d.name : uid());
      if (index.has(id)) id = uid();
      const st = await fsp.stat(f);
      index.set(id, { dir: d.name, name: String(j.name || d.name), locked: !!j.locked, updated: j.updated || st.mtimeMs,
        items: Array.isArray(j.items) ? j.items.length : (j.count || 0) });
    } catch (e){}
  }
}
const listBoards = () => [...index.entries()].map(([id, e]) => ({ id, name: e.name, updated: e.updated, items: e.items, locked: e.locked, unlocked: keys.has(id), dir: e.dir }))
  .sort((a, b) => b.updated - a.updated);

async function dirSize(dir){
  let total = 0, ents = [];
  try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch (e){ return 0; }
  for (const e of ents){
    const p = path.join(dir, e.name);
    if (e.isDirectory()) total += await dirSize(p);
    else { try { total += (await fsp.stat(p)).size; } catch (e2){} }
  }
  return total;
}
async function walk(dir, out){
  out = out || [];
  let ents = [];
  try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch (e){ return out; }
  for (const e of ents){
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await walk(p, out); else out.push(p);
  }
  return out;
}
function serial(id, fn){
  const prev = queues.get(id) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  queues.set(id, next);
  return next;
}
async function readWrapper(id){ return JSON.parse(await fsp.readFile(boardFile(id), 'utf8')); }
async function readBoard(id){
  const e = entryOf(id), j = await readWrapper(id);
  let content;
  if (j.locked){
    const key = keys.get(id);
    if (!key) { const err = new Error('LOCKED'); throw err; }
    content = openJSON(key, j.data);
  } else content = contentOf(j);
  return { id, name: e.name, locked: !!j.locked, ...content };
}
async function snapshot(id, force){
  const file = boardFile(id), hdir = path.join(boardDir(id), '.history');
  if (!fs.existsSync(file)) return;
  const now = Date.now();
  if (!lastSnap.has(id)){
    let newest = 0;
    try { for (const f of await fsp.readdir(hdir)){ const t = parseInt(f, 10); if (t > newest) newest = t; } } catch (e){}
    lastSnap.set(id, newest);
  }
  if (!force && now - lastSnap.get(id) < 10 * 60 * 1000) return;
  await fsp.mkdir(hdir, { recursive: true });
  await fsp.copyFile(file, path.join(hdir, now + '.json'));
  lastSnap.set(id, now);
  try {
    const all = (await fsp.readdir(hdir)).filter(f => /^\d+\.json$/.test(f)).sort((a, b) => parseInt(b, 10) - parseInt(a, 10));
    for (const f of all.slice(40)) await fsp.unlink(path.join(hdir, f)).catch(() => {});
  } catch (e){}
}
async function writeRaw(id, data, opts){
  const e = entryOf(id);
  const name = String(data.name || e.name).slice(0, 80);
  const content = contentOf(data);
  const base = { app: 'blackbox', v: 2, id, name, updated: Date.now() };
  let wrapper;
  if (e.locked){
    const key = keys.get(id);
    if (!key) throw new Error('LOCKED');
    const j = (opts && opts.kdf) ? { kdf: opts.kdf } : await readWrapper(id);
    wrapper = { ...base, locked: true, kdf: j.kdf, count: (content.items || []).length, data: sealJSON(key, content) };
  } else wrapper = { ...base, ...content };
  if (!(opts && opts.noSnap)) await snapshot(id, false).catch(() => {});
  const file = boardFile(id), tmp = file + '.' + uid() + '.tmp';
  try { await fsp.writeFile(tmp, JSON.stringify(wrapper)); await fsp.rename(tmp, file); }
  catch (err){ await fsp.unlink(tmp).catch(() => {}); throw err; }
  e.updated = base.updated; e.items = (content.items || []).length;
  if (name !== e.name){
    e.name = name;
    const want = folderFor(name, id);
    if (want !== e.dir && !fs.existsSync(path.join(root(), want))){
      try { await fsp.rename(path.join(root(), e.dir), path.join(root(), want)); e.dir = want; } catch (err){}
    }
  }
  return true;
}
const writeBoard = (id, data) => serial(id, () => writeRaw(id, data));
async function createBoard(name){
  if (!hasRoot()) throw new Error('No data folder');
  const id = uid(), dir = folderFor(name || 'Untitled board', id);
  await fsp.mkdir(path.join(root(), dir, 'media'), { recursive: true });
  const nm = String(name || 'Untitled board').slice(0, 80);
  index.set(id, { dir, name: nm, locked: false, updated: Date.now(), items: 0 });
  await fsp.writeFile(boardFile(id), JSON.stringify({ app: 'blackbox', v: 2, id, name: nm, updated: Date.now(), items: [], view: null, guides: [], bg: null }));
  return { id, name: nm, updated: Date.now(), items: 0, locked: false, unlocked: false, dir };
}
async function copyDir(src, dst){
  await fsp.mkdir(dst, { recursive: true });
  for (const e of await fsp.readdir(src, { withFileTypes: true })){
    if (e.name === '.history' || e.name === '.unused') continue;
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) await copyDir(s, d); else await fsp.copyFile(s, d);
  }
}

/* ---------- media ---------- */
function safeRel(rel){
  const parts = String(rel || '').replace(/\\/g, '/').split('/').filter(p => p && p !== '.' && p !== '..');
  if (!parts.length) throw new Error('Bad media path');
  return parts.join('/');
}
function mediaPath(id, rel){
  const base = path.resolve(mediaDir(id)), full = path.resolve(base, safeRel(rel));
  if (!full.startsWith(base + path.sep)) throw new Error('Bad media path');
  return full;
}
const lockedKey = id => { const e = entryOf(id); return e.locked ? (keys.get(id) || (() => { throw new Error('LOCKED'); })()) : null; };
async function putFile(id, rel, src){
  const dst = mediaPath(id, rel);
  await fsp.mkdir(path.dirname(dst), { recursive: true });
  const key = lockedKey(id);
  if (key) await encFileTo(key, src, dst); else await fsp.copyFile(src, dst);
  return (await fsp.stat(dst)).size;
}
async function putBuffer(id, rel, buf){
  const dst = mediaPath(id, rel);
  await fsp.mkdir(path.dirname(dst), { recursive: true });
  const key = lockedKey(id);
  await fsp.writeFile(dst, key ? encBuffer(key, buf) : buf);
  return buf.length;
}
const extOf = p => path.extname(p || '').toLowerCase().replace(/[^.a-z0-9]/g, '');
async function importFile(id, src){
  const name = uid() + (extOf(src) || '.bin');
  const size = await putFile(id, name, src);
  return { file: name, size, origin: path.basename(src) };
}
async function importModel(id, src){
  const ext = extOf(src), base = path.basename(src), srcDir = path.dirname(src), dirName = uid() + '_model';
  const rels = new Set([base]);
  const exists = rel => { try { return fs.statSync(path.join(srcDir, rel)).isFile(); } catch (e){ return false; } };
  try {
    if (ext === '.obj'){
      const fh = await fsp.open(src, 'r');
      const head = Buffer.alloc(65536);
      const { bytesRead } = await fh.read(head, 0, head.length, 0);
      await fh.close();
      const mtls = new Set([base.replace(/\.obj$/i, '.mtl')]);
      for (const m of head.subarray(0, bytesRead).toString('utf8').matchAll(/^mtllib\s+(.+?)\s*$/gm)) mtls.add(m[1]);
      for (const mtl of mtls){
        if (!exists(mtl)) continue;
        rels.add(mtl);
        const txt = await fsp.readFile(path.join(srcDir, mtl), 'utf8');
        for (const m of txt.matchAll(/^\s*(?:map_\w+|bump|disp|decal|norm)\s+(.+?)\s*$/gim)){
          const tex = m[1].split(/\s+/).pop().replace(/\\/g, '/');
          const rel = path.posix.join(path.posix.dirname(mtl.replace(/\\/g, '/')), tex);
          if (exists(rel)) rels.add(rel);
        }
      }
    } else if (ext === '.gltf'){
      const j = JSON.parse(await fsp.readFile(src, 'utf8'));
      for (const o of [...(j.buffers || []), ...(j.images || [])]){
        if (o && typeof o.uri === 'string' && !o.uri.startsWith('data:')){ const rel = decodeURIComponent(o.uri); if (exists(rel)) rels.add(rel); }
      }
    }
  } catch (e){}
  for (const rel of rels){
    let clean;
    try { clean = safeRel(rel); } catch (e){ continue; }
    await putFile(id, dirName + '/' + clean, path.join(srcDir, rel));
  }
  return { file: dirName + '/' + safeRel(base), origin: base, files: rels.size };
}
const EXT_BY_TYPE = { 'image/png':'png', 'image/jpeg':'jpg', 'image/gif':'gif', 'image/webp':'webp', 'image/avif':'avif', 'image/svg+xml':'svg', 'image/bmp':'bmp', 'image/x-icon':'ico', 'video/mp4':'mp4', 'video/webm':'webm' };
async function importUrl(id, url){
  if (!/^https?:\/\//i.test(url)) throw new Error('Not a web address');
  const res = await net.fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 Blackbox' } });
  if (!res.ok) throw new Error('Download failed (' + res.status + ')');
  const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  let ext = EXT_BY_TYPE[type];
  if (!ext){
    const m = /\.(png|jpe?g|jfif|gif|webp|avif|svg|bmp|mp4|webm)(?:[?#]|$)/i.exec(url);
    if (m) ext = m[1].toLowerCase().replace('jpeg', 'jpg').replace('jfif', 'jpg');
  }
  if (!ext) throw new Error('That link is not an image');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 200 * 1024 * 1024) throw new Error('File is too large');
  const name = uid() + '.' + ext;
  await putBuffer(id, name, buf);
  return { file: name, size: buf.length };
}

/* ---------- office to PDF ---------- */
function run(cmd, args, timeout){
  return new Promise((res, rej) => execFile(cmd, args, { timeout, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, so, se) => err ? rej(new Error(String(se || err.message).slice(0, 400))) : res(so)));
}
async function tmpFile(ext){ await fsp.mkdir(TMP, { recursive: true }); return path.join(TMP, uid() + (ext || '')); }
async function viaOffice(src, out, kind){
  const script = kind === 'word' ? [
    "$ErrorActionPreference='Stop'",
    '$w = New-Object -ComObject Word.Application',
    '$w.Visible = $false', '$w.DisplayAlerts = 0',
    'try { $d = $w.Documents.Open($args[0], $false, $true); $d.ExportAsFixedFormat($args[1], 17); $d.Close($false) } finally { $w.Quit() }'
  ] : [
    "$ErrorActionPreference='Stop'",
    '$was = [bool](Get-Process POWERPNT -ErrorAction SilentlyContinue)',
    '$p = New-Object -ComObject PowerPoint.Application',
    'try { $pr = $p.Presentations.Open($args[0], $true, $false, $false); $pr.SaveAs($args[1], 32); $pr.Close() } finally { if (-not $was) { $p.Quit() } }'
  ];
  const ps = await tmpFile('.ps1');
  await fsp.writeFile(ps, script.join('\r\n'));
  await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps, src, out], 120000);
  if (!fs.existsSync(out)) throw new Error('Office produced no file');
}
function findSoffice(){
  if (process.env.BLACKBOX_NO_SOFFICE) return null;
  const c = IS_WIN ? ['C:\\Program Files\\LibreOffice\\program\\soffice.exe', 'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe']
    : ['/usr/bin/soffice', '/usr/local/bin/soffice', '/Applications/LibreOffice.app/Contents/MacOS/soffice'];
  return c.find(p => fs.existsSync(p)) || null;
}
async function viaSoffice(src, out){
  const so = findSoffice();
  if (!so) throw new Error('LibreOffice not found');
  const dir = await tmpFile('');
  await fsp.mkdir(dir, { recursive: true });
  await run(so, ['--headless', '--norestore', '--convert-to', 'pdf', '--outdir', dir, src], 120000);
  const made = path.join(dir, path.basename(src).replace(/\.[^.]+$/, '') + '.pdf');
  if (!fs.existsSync(made)) throw new Error('LibreOffice produced no file');
  await fsp.copyFile(made, out);
}
const convertJobs = new Map();
async function viaBuiltIn(src, out, kind){
  const data = await fsp.readFile(src);
  const w = new BrowserWindow({ show: false, width: 1000, height: 1200, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, offscreen: true } });
  try {
    const info = await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('Conversion timed out')), 90000);
      convertJobs.set(w.webContents.id, { kind, data, done: v => { clearTimeout(t); v && v.error ? rej(new Error(v.error)) : res(v || {}); } });
      w.loadURL('app://local/convert.html').catch(rej);
    });
    const pdf = await w.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
    await fsp.writeFile(out, pdf);
    return info;
  } finally { convertJobs.delete(w.webContents.id); if (!w.isDestroyed()) w.destroy(); }
}
async function officeToPdf(src){
  const ext = extOf(src), out = await tmpFile('.pdf');
  const word = ['.docx', '.doc', '.rtf', '.odt'].includes(ext), slides = ['.pptx', '.ppt', '.odp'].includes(ext);
  if (!word && !slides) throw new Error('Unsupported document type');
  const errors = [];
  if (IS_WIN && ext !== '.odt' && ext !== '.odp'){
    try { await viaOffice(src, out, word ? 'word' : 'ppt'); return { out, engine: 'office' }; } catch (e){ errors.push('Office: ' + e.message); }
  }
  try { await viaSoffice(src, out); return { out, engine: 'libreoffice' }; } catch (e){ errors.push(e.message); }
  if (ext === '.docx' || ext === '.pptx'){
    try { await viaBuiltIn(src, out, ext.slice(1)); return { out, engine: 'builtin' }; } catch (e){ errors.push('Built in: ' + e.message); }
  }
  throw new Error(ext === '.doc' || ext === '.ppt'
    ? 'Old .doc and .ppt files need Microsoft Office or LibreOffice installed. Save the file as .docx or .pptx and try again.'
    : 'Could not convert this document. ' + errors.join(' | '));
}

/* ---------- windows ---------- */
const windows = new Set();
const claims = new Map();   // webContents id -> board id
let lastMain = null, snipWin = null, snipData = null;
const themeBg = t => t === 'dark' ? '#1c1d1f' : '#f3f3f1';
const symbol = t => t === 'dark' ? '#ececea' : '#1d1f22';
const pickWin = () => (lastMain && !lastMain.isDestroyed()) ? lastMain : [...windows].find(w => !w.isDestroyed()) || null;
const winOf = ev => BrowserWindow.fromWebContents(ev.sender);

function createWindow(boardId){
  const solo = !!boardId;
  const opts = {
    width: 1360, height: 880, minWidth: 980, minHeight: 620, backgroundColor: themeBg(settings.theme), show: false, autoHideMenuBar: true,
    title: 'Blackbox', icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false }
  };
  const b = settings.bounds;
  if (!solo && b && Number.isFinite(b.x) && Number.isFinite(b.y)){
    const area = screen.getDisplayMatching(b).workArea;
    if (b.x < area.x + area.width && b.x + b.width > area.x && b.y < area.y + area.height && b.y + b.height > area.y)
      Object.assign(opts, { x: b.x, y: b.y, width: b.width, height: b.height });
  }
  if (process.platform === 'darwin'){
    opts.titleBarStyle = 'hiddenInset';
    opts.trafficLightPosition = { x: 14, y: 13 };
  }
  if (IS_WIN){
    opts.titleBarStyle = 'hidden';
    opts.titleBarOverlay = { color: themeBg(settings.theme), symbolColor: symbol(settings.theme), height: 40 };
  }
  const win = new BrowserWindow(opts);
  win.removeMenu();
  windows.add(win);
  const wcId = win.webContents.id;
  win.once('ready-to-show', () => {
    if (!solo && settings.maximized) win.maximize();
    win.show();
    if (settings.alwaysOnTop) win.setAlwaysOnTop(true);
    if (settings.opacity < 1) win.setOpacity(settings.opacity);
  });
  const remember = () => {
    if (solo || win.isDestroyed() || win.isMinimized()) return;
    settings.maximized = win.isMaximized();
    if (!settings.maximized) settings.bounds = win.getNormalBounds();
    saveSettings();
  };
  win.on('resize', remember); win.on('move', remember); win.on('maximize', remember); win.on('unmaximize', remember);
  win.on('focus', () => { lastMain = win; });
  win.on('closed', () => { windows.delete(win); claims.delete(wcId); if (lastMain === win) lastMain = null; });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://local/')) e.preventDefault(); });
  win.loadURL('app://local/index.html' + (solo ? '?solo=1&board=' + encodeURIComponent(boardId) : ''));
  lastMain = win;
  return win;
}
function applyTheme(){
  for (const w of windows){
    if (w.isDestroyed()) continue;
    try { w.setBackgroundColor(themeBg(settings.theme)); if (IS_WIN) w.setTitleBarOverlay({ color: themeBg(settings.theme), symbolColor: symbol(settings.theme), height: 40 }); } catch (e){}
  }
}
const broadcast = (payload, except) => { for (const w of windows) if (!w.isDestroyed() && w.webContents !== except) w.webContents.send('bb:event', payload); };

/* ---------- screenshot ---------- */
async function startSnip(){
  if (snipWin) return;
  const target = pickWin();
  if (!target) return;
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  let shot = null;
  try {
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) } });
    const src = sources.find(s => String(s.display_id) === String(d.id)) || sources[0];
    if (src && !src.thumbnail.isEmpty()) shot = src.thumbnail.toDataURL();
  } catch (e){}
  if (!shot){ target.webContents.send('bb:event', { type: 'toast', text: 'Could not capture the screen' }); return; }
  snipData = shot;
  snipWin = new BrowserWindow({ x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height, frame: false, resizable: false, movable: false,
    skipTaskbar: true, alwaysOnTop: true, show: false, backgroundColor: '#000000', hasShadow: false, enableLargerThanScreen: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true } });
  snipWin.setAlwaysOnTop(true, 'screen-saver');
  snipWin.once('ready-to-show', () => { snipWin.show(); snipWin.focus(); });
  snipWin.on('closed', () => { snipWin = null; snipData = null; });
  snipWin.loadURL('app://local/snip.html');
}
function registerHotkey(){
  globalShortcut.unregisterAll();
  if (!settings.hotkey) return true;
  try { return globalShortcut.register(settings.hotkey, () => { startSnip(); }); } catch (e){ return false; }
}

/* ---------- app:// protocol ---------- */
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }
]);
function parseRange(h, size){
  const m = h && /^bytes=(\d*)-(\d*)$/.exec(h.trim());
  if (!m) return null;
  let start = m[1] === '' ? null : parseInt(m[1], 10), end = m[2] === '' ? null : parseInt(m[2], 10);
  if (start === null){ const len = Math.min(end || 0, size); start = size - len; end = size - 1; }
  if (end === null || end >= size) end = size - 1;
  if (!(start >= 0) || start > end) return 'bad';
  return { start, end };
}
async function serve(req){
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url).pathname); } catch (e){ return new Response('bad request', { status: 400 }); }
  let file = null, key = null;
  if (pathname.startsWith('/media/')){
    const parts = pathname.slice(7).split('/').filter(Boolean);
    const id = parts.shift();
    try { file = mediaPath(id, parts.join('/')); } catch (e){ return new Response('not found', { status: 404 }); }
    key = keys.get(id) || null;
  } else {
    const full = path.resolve(RENDERER, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (full.startsWith(path.resolve(RENDERER) + path.sep)) file = full;
  }
  if (!file) return new Response('not found', { status: 404 });
  let st;
  try { st = await fsp.stat(file); } catch (e){ return new Response('not found', { status: 404 }); }
  if (!st.isFile()) return new Response('not found', { status: 404 });
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  const enc = pathname.startsWith('/media/') && await isEncFile(file);
  if (enc && !key) return new Response('locked', { status: 403 });
  const size = enc ? st.size - HEAD : st.size;
  const iv = enc ? await readIv(file) : null;
  const open = (s, e) => enc ? decStream(key, file, iv, s, e) : fs.createReadStream(file, { start: s, end: e });
  const r = parseRange(req.headers.get('Range'), size);
  if (r === 'bad') return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  if (size === 0) return new Response('', { status: 200, headers: { ...headers, 'Content-Length': '0' } });
  if (r) return new Response(Readable.toWeb(open(r.start, r.end)), { status: 206, headers: { ...headers, 'Content-Range': `bytes ${r.start}-${r.end}/${size}`, 'Content-Length': String(r.end - r.start + 1) } });
  return new Response(Readable.toWeb(open(0, size - 1)), { status: 200, headers: { ...headers, 'Content-Length': String(size) } });
}

/* ---------- ipc ---------- */
function handle(name, fn){
  ipcMain.handle(name, async (ev, ...args) => {
    try { return { ok: true, value: await fn(ev, ...args) }; }
    catch (e){ return { ok: false, error: String((e && e.message) || e) }; }
  });
}
handle('settings:get', () => ({ ...settings, platform: process.platform, version: app.getVersion(), hasRoot: hasRoot() }));
handle('settings:set', (ev, patch) => {
  const before = settings.theme;
  Object.assign(settings, patch || {});
  saveSettings();
  if (patch && patch.theme && patch.theme !== before) applyTheme();
  return true;
});
handle('root:info', async () => {
  const docs = app.getPath('documents');
  const legacy = path.join(docs, 'Offline Board');
  let legacyCount = 0;
  try { for (const d of await fsp.readdir(legacy, { withFileTypes: true })) if (d.isDirectory() && fs.existsSync(path.join(legacy, d.name, 'board.json'))) legacyCount++; } catch (e){}
  return { root: settings.dataRoot, exists: hasRoot(), suggested: path.join(docs, 'Blackbox'), legacy: legacyCount ? legacy : null, legacyCount };
});
handle('root:pick', async ev => {
  const r = await dialog.showOpenDialog(winOf(ev), { title: 'Choose the Blackbox data folder', properties: ['openDirectory', 'createDirectory'], defaultPath: settings.dataRoot || app.getPath('documents') });
  if (r.canceled || !r.filePaths[0]) return null;
  let count = 0;
  try { for (const d of await fsp.readdir(r.filePaths[0], { withFileTypes: true })) if (d.isDirectory() && fs.existsSync(path.join(r.filePaths[0], d.name, 'board.json'))) count++; } catch (e){}
  return { path: r.filePaths[0], boards: count };
});
handle('root:set', async (ev, p) => {
  if (typeof p !== 'string' || !p) throw new Error('No folder given');
  await fsp.mkdir(p, { recursive: true });
  const marker = path.join(p, 'blackbox.json');
  if (!fs.existsSync(marker)) await fsp.writeFile(marker, JSON.stringify({ app: 'blackbox', note: 'Blackbox data folder. Each board is one sub folder. Point Blackbox at this folder to restore everything.', created: new Date().toISOString() }, null, 2));
  settings.dataRoot = p; settings.tabs = []; settings.lastBoard = null;
  flushSettings();
  keys.clear(); lastSnap.clear(); claims.clear();
  await scan();
  broadcast({ type: 'root-changed' }, ev.sender);
  return listBoards();
});
handle('boards:list', async (ev, rescan) => { if (rescan) await scan(); return listBoards(); });
handle('boards:sizes', async () => {
  const out = {};
  for (const [id, e] of index) out[id] = await dirSize(path.join(root(), e.dir));
  return out;
});
handle('boards:create', (ev, name) => createBoard(name));
handle('boards:read', (ev, id) => readBoard(id));
handle('boards:write', (ev, id, data) => writeBoard(id, data));
handle('boards:claim', (ev, id) => {
  for (const [wc, bid] of claims){
    if (bid === id && wc !== ev.sender.id){
      const other = [...windows].find(w => !w.isDestroyed() && w.webContents.id === wc);
      if (other){ if (other.isMinimized()) other.restore(); other.focus(); return false; }
      claims.delete(wc);
    }
  }
  if (id) claims.set(ev.sender.id, id); else claims.delete(ev.sender.id);
  return true;
});
handle('boards:delete', async (ev, id) => {
  const e = entryOf(id);
  const trash = path.join(root(), '.trash');
  await fsp.mkdir(trash, { recursive: true });
  await fsp.rename(path.join(root(), e.dir), path.join(trash, e.dir + ' ' + Date.now()));
  index.delete(id); keys.delete(id);
  return true;
});
handle('boards:duplicate', async (ev, id) => {
  const e = entryOf(id);
  if (e.locked && !keys.has(id)) throw new Error('LOCKED');
  const nid = uid(), name = (e.name + ' copy').slice(0, 80), dir = folderFor(name, nid);
  await copyDir(path.join(root(), e.dir), path.join(root(), dir));
  const j = JSON.parse(await fsp.readFile(path.join(root(), dir, 'board.json'), 'utf8'));
  j.id = nid; j.name = name; j.updated = Date.now();
  await fsp.writeFile(path.join(root(), dir, 'board.json'), JSON.stringify(j));
  index.set(nid, { dir, name, locked: e.locked, updated: j.updated, items: e.items });
  if (keys.has(id)) keys.set(nid, keys.get(id));
  return { id: nid, name, updated: j.updated, items: e.items, locked: e.locked, unlocked: keys.has(nid), dir };
});
handle('boards:reveal', async (ev, id) => { if (!hasRoot()) return false; await shell.openPath(id && index.has(id) ? boardDir(id) : root()); return true; });
handle('boards:cleanup', async (ev, id, used) => {
  const keep = new Set((used || []).map(f => mediaPath(id, f)));
  const dirsKeep = new Set((used || []).filter(f => f.includes('/')).map(f => path.resolve(mediaDir(id), f.split('/')[0])));
  const unused = path.join(boardDir(id), '.unused');
  let n = 0;
  for (const f of await walk(mediaDir(id))){
    if (keep.has(path.resolve(f))) continue;
    if ([...dirsKeep].some(d => path.resolve(f).startsWith(d + path.sep))) continue;
    await fsp.mkdir(unused, { recursive: true });
    try { await fsp.rename(f, path.join(unused, uid() + '-' + path.basename(f))); n++; } catch (e){}
  }
  return n;
});
handle('boards:unlock', async (ev, id, pw) => {
  const j = await readWrapper(id);
  if (!j.locked) return true;
  const key = await deriveKey(pw, Buffer.from(j.kdf.salt, 'base64'));
  try { openJSON(key, j.data); } catch (e){ throw new Error('Wrong password'); }
  keys.set(id, key);
  return true;
});
handle('boards:lockNow', (ev, id) => { keys.delete(id); return true; });
handle('boards:setPassword', (ev, id, pw) => serial(id, async () => {
  const e = entryOf(id);
  if (e.locked) throw new Error('This board already has a password');
  if (typeof pw !== 'string' || pw.length < 4) throw new Error('Use at least 4 characters');
  const content = await readBoard(id);
  const salt = crypto.randomBytes(16), key = await deriveKey(pw, salt);
  for (const f of await walk(mediaDir(id))){
    if (await isEncFile(f)) continue;
    const tmp = f + '.' + uid() + '.tmp';
    await encFileTo(key, f, tmp);
    await fsp.rename(tmp, f);
  }
  await fsp.rm(path.join(boardDir(id), '.history'), { recursive: true, force: true });
  await fsp.rm(path.join(boardDir(id), '.unused'), { recursive: true, force: true });
  lastSnap.set(id, Date.now());
  e.locked = true; keys.set(id, key);
  await writeRaw(id, content, { kdf: { salt: salt.toString('base64'), n: 15 }, noSnap: true });
  return true;
}));
handle('boards:removePassword', (ev, id, pw) => serial(id, async () => {
  const e = entryOf(id);
  if (!e.locked) return true;
  const j = await readWrapper(id);
  const key = await deriveKey(pw, Buffer.from(j.kdf.salt, 'base64'));
  let content;
  try { content = openJSON(key, j.data); } catch (err){ throw new Error('Wrong password'); }
  for (const f of await walk(mediaDir(id))){
    if (!(await isEncFile(f))) continue;
    const tmp = f + '.' + uid() + '.tmp';
    await decFileTo(key, f, tmp);
    await fsp.rename(tmp, f);
  }
  await fsp.rm(path.join(boardDir(id), '.history'), { recursive: true, force: true });
  lastSnap.set(id, Date.now());
  e.locked = false; keys.delete(id);
  await writeRaw(id, { name: e.name, ...content }, { noSnap: true });
  return true;
}));
handle('history:list', async (ev, id) => {
  const hdir = path.join(boardDir(id), '.history'), out = [];
  try { for (const f of await fsp.readdir(hdir)){ if (!/^\d+\.json$/.test(f)) continue; const st = await fsp.stat(path.join(hdir, f)); out.push({ ts: parseInt(f, 10), size: st.size }); } } catch (e){}
  return out.sort((a, b) => b.ts - a.ts);
});
handle('history:restore', (ev, id, ts) => serial(id, async () => {
  const src = path.join(boardDir(id), '.history', parseInt(ts, 10) + '.json');
  if (!fs.existsSync(src)) throw new Error('That version no longer exists');
  await snapshot(id, true);
  const j = JSON.parse(await fsp.readFile(src, 'utf8'));
  j.id = id; j.updated = Date.now();
  const file = boardFile(id), tmp = file + '.' + uid() + '.tmp';
  await fsp.writeFile(tmp, JSON.stringify(j));
  await fsp.rename(tmp, file);
  const e = entryOf(id);
  e.updated = j.updated; e.items = Array.isArray(j.items) ? j.items.length : (j.count || 0);
  return true;
}));
handle('history:snapshot', (ev, id) => serial(id, () => snapshot(id, true)));

handle('media:importPath', (ev, id, p) => importFile(id, p));
handle('media:importModel', (ev, id, p) => importModel(id, p));
/* Mac: a small app menu. Undo, Select all and Close are shown but left to the board, so they act on the board, not on the page */
function macMenu(){
  if (process.platform !== 'darwin') return;
  const pass = (label, accelerator) => ({ label, accelerator, registerAccelerator: false, click: () => {} });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Blackbox', submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] },
    { label: 'Edit', submenu: [pass('Undo', 'Cmd+Z'), pass('Redo', 'Shift+Cmd+Z'), { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, pass('Select all', 'Cmd+A')] },
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'togglefullscreen' }, pass('Close tab', 'Cmd+W'), { type: 'separator' }, { role: 'front' }] }
  ]));
}

/* office network sharing must never go through a web proxy: keep the proxy for the internet, skip it for local addresses */
const lanBypass = new Set(['<local>', 'localhost', '127.0.0.1', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '169.254.0.0/16', '100.64.0.0/10']);
async function bypassProxyFor(addrs){
  try {
    const ses = session.defaultSession;
    let r = '';
    for (const a of addrs){ const x = String(await ses.resolveProxy('ws://' + a + ':47812/') || '').trim(); if (x && !/^DIRECT/i.test(x)){ r = x; break; } }
    if (!r) return false;
    const m = /^(PROXY|HTTPS|SOCKS5|SOCKS4|SOCKS)\s+(\S+)/i.exec(r.split(';')[0].trim());
    if (!m) return false;
    const scheme = { PROXY: 'http', HTTPS: 'https', SOCKS: 'socks4', SOCKS4: 'socks4', SOCKS5: 'socks5' }[m[1].toUpperCase()];
    for (const a of addrs) lanBypass.add(a);
    await ses.setProxy({ proxyRules: scheme + '://' + m[2], proxyBypassRules: [...lanBypass].join(';') });
    return true;
  } catch (e){ return false; }
}
const bypassProxyForLan = () => bypassProxyFor(['192.168.1.10', '10.0.0.10', '172.16.0.10']);

/* ---------- live sharing ---------- */
const liveLan = require('./live-lan');
const ROOM_RE = /^[a-f0-9]{16,64}$/;
handle('live:host', (ev, room) => { if (!ROOM_RE.test(room)) throw new Error('Bad room'); return liveLan.host(room); });
handle('live:unhost', (ev, room) => liveLan.unhost(room));
handle('live:find', (ev, room) => (process.env.BLACKBOX_NO_LAN ? [] : liveLan.find(room)));
handle('live:direct', (ev, addr) => (/^[0-9.]{7,15}$/.test(addr) ? bypassProxyFor([addr]) : false));
handle('live:addresses', () => liveLan.lanAddresses());
handle('live:has', async (ev, id, rel) => { try { return (await fsp.stat(mediaPath(id, rel))).isFile(); } catch (e){ return false; } });
handle('live:put', async (ev, id, rel, buf) => {
  const dst = mediaPath(id, rel);
  try { if ((await fsp.stat(dst)).isFile()) return false; } catch (e){}
  await putBuffer(id, rel, Buffer.from(buf));
  return true;
});
handle('live:list', async (ev, id, rel) => {
  const top = safeRel(rel).split('/')[0];
  const full = mediaPath(id, top);
  let st; try { st = await fsp.stat(full); } catch (e){ return []; }
  if (st.isFile()) return [top];
  const out = [];
  const walk = async (dir, pre) => { for (const e of await fsp.readdir(dir, { withFileTypes: true })){ const r = pre + '/' + e.name; if (e.isDirectory()) await walk(path.join(dir, e.name), r); else out.push(r); } };
  await walk(full, top);
  return out.slice(0, 500);
});
handle('media:importBuffer', async (ev, id, buf, ext) => {
  const name = uid() + '.' + String(ext || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
  const size = await putBuffer(id, name, Buffer.from(buf));
  return { file: name, size };
});
handle('media:importUrl', (ev, id, url) => importUrl(id, url));
handle('media:toPdf', async (ev, id, p) => {
  const r = await officeToPdf(p);
  const name = uid() + '.pdf';
  await putFile(id, name, r.out);
  fsp.unlink(r.out).catch(() => {});
  return { file: name, engine: r.engine };
});
handle('media:showItem', (ev, id, rel) => { shell.showItemInFolder(mediaPath(id, rel)); return true; });
handle('file:read', async (ev, p) => {
  const st = await fsp.stat(p);
  if (st.size > 1024 * 1024 * 1024) throw new Error('File is too large to open (over 1 GB)');
  return fsp.readFile(p);
});
handle('file:temp', async (ev, buf, ext) => { const p = await tmpFile('.' + String(ext || 'bin').replace(/[^a-z0-9]/gi, '')); await fsp.writeFile(p, Buffer.from(buf)); return p; });

handle('dialog:openFiles', async ev => {
  const r = await dialog.showOpenDialog(winOf(ev), { title: 'Add files to the board', properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Supported files', extensions: OPEN_EXT }, { name: 'All files', extensions: ['*'] }] });
  return r.canceled ? [] : r.filePaths;
});
handle('dialog:openBoardFile', async ev => {
  const r = await dialog.showOpenDialog(winOf(ev), { title: 'Open a board file', properties: ['openFile'], filters: [{ name: 'Board file', extensions: ['json'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  return { path: r.filePaths[0], text: await fsp.readFile(r.filePaths[0], 'utf8') };
});
handle('dialog:save', async (ev, defaultName, data, kind) => {
  const ext = path.extname(defaultName).slice(1) || 'bin';
  const r = await dialog.showSaveDialog(winOf(ev), { title: 'Save', defaultPath: defaultName, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
  if (r.canceled || !r.filePath) return null;
  if (kind === 'base64') await fsp.writeFile(r.filePath, Buffer.from(data, 'base64'));
  else if (kind === 'bytes') await fsp.writeFile(r.filePath, Buffer.from(data));
  else await fsp.writeFile(r.filePath, String(data), 'utf8');
  return r.filePath;
});
handle('shell:open', (ev, url) => { if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url); return true; });
handle('clipboard:image', (ev, dataUrl) => {
  const img = nativeImage.createFromDataURL(dataUrl);
  if (img.isEmpty()) throw new Error('Empty image');
  if (typeof clipboard.writeImage === 'function') clipboard.writeImage(img); else clipboard.write({ image: img });
  return true;
});
handle('print:image', async (ev, dataUrl) => {
  const png = await tmpFile('.png'), html = await tmpFile('.html');
  await fsp.writeFile(png, Buffer.from(String(dataUrl).split(',')[1], 'base64'));
  await fsp.writeFile(html, `<!doctype html><meta charset="utf-8"><style>@page{margin:8mm}html,body{margin:0}img{max-width:100%;max-height:100vh;display:block;margin:0 auto}</style><img src="${'file:///' + png.replace(/\\/g, '/').replace(/^\//, '')}">`);
  const w = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true } });
  await w.loadFile(html);
  return new Promise(res => w.webContents.print({ printBackground: true }, (ok, reason) => { if (!w.isDestroyed()) w.destroy(); res(ok || reason || false); }));
});

handle('win:alwaysOnTop', (ev, v) => { settings.alwaysOnTop = !!v; saveSettings(); for (const w of windows) if (!w.isDestroyed()) w.setAlwaysOnTop(!!v); return !!v; });
handle('win:opacity', (ev, v) => { const o = Math.min(1, Math.max(0.25, Number(v) || 1)); settings.opacity = o; saveSettings(); for (const w of windows) if (!w.isDestroyed()) w.setOpacity(o); return o; });
handle('win:new', (ev, id) => { createWindow(id); return true; });
handle('hotkey:set', (ev, key) => { settings.hotkey = String(key || '').trim(); const ok = registerHotkey(); saveSettings(); return ok; });
handle('snip:start', () => { startSnip(); return true; });
handle('snip:get', () => snipData);
handle('snip:done', (ev, dataUrl) => {
  const target = pickWin();
  if (snipWin && !snipWin.isDestroyed()) snipWin.close();
  if (dataUrl && target){ if (target.isMinimized()) target.restore(); target.show(); target.focus(); target.webContents.send('bb:event', { type: 'screenshot', dataUrl }); }
  return true;
});
handle('convert:job', ev => { const j = convertJobs.get(ev.sender.id); return j ? { kind: j.kind, data: j.data } : null; });
handle('convert:done', (ev, info) => { const j = convertJobs.get(ev.sender.id); if (j) j.done(info); return true; });

/* ---------- lifecycle ---------- */
if (!app.requestSingleInstanceLock()){
  app.quit();
} else {
  app.on('second-instance', () => { const w = pickWin(); if (w){ if (w.isMinimized()) w.restore(); w.focus(); } });
  loadSettings();
  app.whenReady().then(async () => {
    await bypassProxyForLan();
    macMenu();
    protocol.handle('app', serve);
    session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(['local-fonts', 'clipboard-read', 'clipboard-sanitized-write', 'media'].includes(perm)));
    session.defaultSession.setPermissionCheckHandler((wc, perm) => ['local-fonts', 'clipboard-read', 'clipboard-sanitized-write'].includes(perm));
    if (settings.dataRoot && !fs.existsSync(settings.dataRoot)){ /* folder is gone, ask again on launch */ }
    await scan();
    registerHotkey();
    createWindow(null);
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(null); });
  });
  app.on('window-all-closed', () => { flushSettings(); if (process.platform !== 'darwin') app.quit(); });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); flushSettings(); fs.rm(TMP, { recursive: true, force: true }, () => {}); });
}
