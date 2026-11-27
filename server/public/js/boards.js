'use strict';
/* boards: storage, autosave, tabs, board files */
(() => {
const B = window.B, S = B.S, api = window.api;
let saveT = null, saving = false, pending = false;

const setSave = state => {
  const el = document.getElementById('saveState');
  if (!el) return;
  el.classList.toggle('bad', state === 'error');
  el.textContent = state === 'saving' ? 'Saving' : state === 'error' ? 'Not saved' : 'Saved';
};
B.scheduleSave = () => { if (!S.board) return; clearTimeout(saveT); setSave('saving'); saveT = setTimeout(B.saveNow, 400); };
B.saveNow = async () => {
  clearTimeout(saveT); saveT = null;
  if (!S.board) return;
  if (saving){ pending = true; return; }
  saving = true;
  const id = S.board.id;
  try {
    const live = S.board.live ? { code: S.board.live.code, role: S.board.live.role, relay: S.board.live.relay || '', state: (B.live && B.live.stateFor(id)) || S.board.live.state || null } : null;
    await api.boards.write(id, { name: S.board.name, items: S.items, view: { ...S.view }, guides: S.guides, bg: S.bg, live });
    const m = S.boards.find(b => b.id === id);
    if (m){ m.updated = Date.now(); m.items = S.items.length; m.name = S.board.name; }
    setSave('saved');
  } catch (e){ setSave('error'); B.toast('Could not save: ' + e.message); }
  saving = false;
  if (pending){ pending = false; B.saveNow(); }
};
B.refreshBoards = async rescan => {
  try { S.boards = await api.boards.list(rescan); } catch (e){ S.boards = []; }
  B.refreshLists();
  api.boards.sizes().then(s => { S.sizes = s || {}; B.renderSidebar(); }).catch(() => {});
};
const persistTabs = () => { if (!S.solo) api.settings.set({ lastBoard: S.board ? S.board.id : null, tabs: S.tabs }).catch(() => {}); };

function migrate(items){
  for (const it of items){
    if (it.t === 'text'){ if (it.align === 'center') delete it.align; delete it.fs; B.measureText(it); }
    else if (it.t === 'table') B.fitTable(it);
    if (it.fs === undefined && B.hasText(it)) it.fs = 'auto';
  }
  return items;
}
B.openBoard = async (id, skipSave, force) => {
  if (!id) return false;
  if (!force && S.board && S.board.id === id) return true;
  B.endModes && B.endModes();
  if (!skipSave && S.board) await B.saveNow();
  const meta = S.boards.find(b => b.id === id);
  if (!meta){ B.toast('That board no longer exists'); await B.refreshBoards(true); return false; }
  if (!(await api.boards.claim(id))){ B.toast('"' + meta.name + '" is already open in another window'); return false; }
  let d;
  try { d = await api.boards.read(id); }
  catch (e){
    if (/LOCKED/.test(e.message)){
      if (!(await B.unlockPrompt(meta))){ await api.boards.claim(S.board ? S.board.id : null); return false; }
      try { d = await api.boards.read(id); } catch (e2){ B.toast('This board could not be opened'); return false; }
    } else { B.toast('This board could not be opened'); await api.boards.claim(S.board ? S.board.id : null); return false; }
  }
  S.board = { id, name: String(d.name || 'Board'), locked: !!d.locked, live: d.live && d.live.code ? d.live : null };
  B.clearAssets();
  S.items = migrate(Array.isArray(d.items) ? d.items : []);
  S.view = d.view && isFinite(d.view.z) ? { ...d.view } : { x: innerWidth / 2, y: innerHeight / 2, z: 1 };
  S.guides = Array.isArray(d.guides) ? d.guides : [];
  S.bg = d.bg || null;
  S.sel.clear();
  B.resetHistory();
  if (!S.tabs.includes(id)) S.tabs.push(id);
  persistTabs();
  document.title = S.board.name + ' — Blackbox';
  const nameEl = document.getElementById('boardName');
  if (nameEl) nameEl.value = S.board.name;
  setSave('saved');
  B.setTool('select');
  await B.refreshBoards();
  B.refreshUI(); B.draw();
  if (!S.items.length || !d.view) B.fitView();
  return true;
};
B.openAny = async prefer => {
  const tried = new Set();
  for (const id of [...(prefer || []), ...S.boards.map(b => b.id)]){
    if (!id || tried.has(id) || !S.boards.some(b => b.id === id)) continue;
    tried.add(id);
    const m = S.boards.find(b => b.id === id);
    if (m.locked && !m.unlocked) continue; // never block startup with a password prompt
    if (await B.openBoard(id, true, true)) return true;
  }
  const lockedOnly = S.boards.filter(b => b.locked && !b.unlocked);
  if (lockedOnly.length && lockedOnly.length === S.boards.length){ B.showLockedScreen(lockedOnly[0]); return false; }
  const b = await api.boards.create('Untitled board');
  S.boards.unshift(b);
  return B.openBoard(b.id, true, true);
};
B.newBoard = async () => {
  if (S.solo) return;
  B.endModes();
  await B.saveNow();
  try {
    const b = await api.boards.create('Untitled board ' + (S.boards.length + 1));
    S.boards.unshift(b);
    await B.openBoard(b.id, true);
    const n = document.getElementById('boardName');
    if (n){ n.focus(); n.select(); }
  } catch (e){ B.toast('Could not create a board: ' + e.message); }
};
B.renameBoard = async name => {
  if (!S.board) return;
  const v = String(name || '').trim().slice(0, 80), el = document.getElementById('boardName');
  if (!v){ if (el) el.value = S.board.name; return; }
  if (v === S.board.name) return;
  S.board.name = v;
  if (el) el.value = v;
  document.title = v + ' — Blackbox';
  await B.saveNow();
  await B.refreshBoards(true);
};
B.lockNow = async () => {
  if (!S.board || !S.board.locked) return;
  const id = S.board.id;
  if (B.live && B.live.active()) await B.live.detach();
  await B.saveNow();
  await api.boards.lockNow(id);
  S.board = null; S.items = []; S.sel.clear();
  await api.boards.claim(null);
  await B.refreshBoards();
  const others = S.tabs.filter(t => t !== id && !(S.boards.find(b => b.id === t) || {}).locked);
  if (!(await B.openAny(others))) B.draw();
  B.toast('Board locked');
};
B.showLockedScreen = meta => {
  S.board = null; S.items = [];
  B.refreshUI && B.refreshUI(); B.draw();
  B.toast('"' + meta.name + '" is locked. Click it in the sidebar to unlock it.', 6000);
};
B.leaveBoard = async id => {
  S.tabs = S.tabs.filter(t => t !== id);
  if (S.board && S.board.id === id){
    S.board = null; S.items = []; S.sel.clear();
    await api.boards.claim(null);
    await B.refreshBoards();
    await B.openAny(S.tabs.filter(t => t !== id));
  } else { persistTabs(); await B.refreshBoards(); }
};
B.deleteBoard = async id => {
  const b = S.boards.find(x => x.id === id);
  if (!b) return;
  if (!(await B.confirm('Delete "' + b.name + '"?', 'It moves to the .trash folder inside your data folder, so you can still get it back from there.', 'Delete'))) return;
  if (S.board && S.board.id === id){ clearTimeout(saveT); saveT = null; }
  try { await api.boards.remove(id); } catch (e){ B.toast('Could not delete: ' + e.message); return; }
  S.boards = S.boards.filter(x => x.id !== id);
  await B.leaveBoard(id);
  B.toast('Board deleted');
};
B.duplicateBoard = async id => {
  await B.saveNow();
  try { const b = await api.boards.duplicate(id); S.boards.unshift(b); await B.openBoard(b.id, true); B.toast('Board duplicated'); }
  catch (e){ B.toast(/LOCKED/.test(e.message) ? 'Unlock the board first' : 'Could not duplicate: ' + e.message); }
};
B.closeTab = async id => {
  if (!id || S.solo) return;
  if (S.tabs.length <= 1){ B.toast('This is the only open tab'); return; }
  if (S.board && S.board.id === id){
    await B.saveNow();
    const rest = S.tabs.filter(t => t !== id);
    S.tabs = rest;
    if (!(await B.openBoard(rest[rest.length - 1], true))) await B.openAny(rest);
  } else { S.tabs = S.tabs.filter(t => t !== id); persistTabs(); B.renderTabs(); }
};
B.openInWindow = async id => {
  if (S.board && S.board.id === id){
    await B.saveNow();
    const others = S.tabs.filter(t => t !== id);
    S.tabs = others;
    S.board = null; S.items = [];
    await api.boards.claim(null);
    await B.openAny(others);
  }
  await api.win.open(id);
};

/* ---------- board files ---------- */
const safeName = s => (s || 'board').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'board';
const toBase64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
B.exportBoardFile = async () => {
  if (!S.board) return;
  B.endModes();
  B.toast('Building the board file', 120000);
  const assets = {};
  let skipped = 0;
  for (const it of S.items) for (const key of ['file', 'poster']){
    const f = it[key];
    if (!f || assets[f]) continue;
    if ((it.t === 'video' || it.t === 'model') && key === 'file'){ skipped++; continue; }
    try { const res = await fetch(api.media.url(S.board.id, f)); if (res.ok) assets[f] = toBase64(await res.arrayBuffer()); } catch (e){}
  }
  B.hideToast();
  const data = { app: 'blackbox', v: 2, name: S.board.name, items: S.items, view: S.view, guides: S.guides, bg: S.bg, assets };
  const p = await api.dialog.save(safeName(S.board.name) + '.board.json', JSON.stringify(data), 'text');
  if (p) B.toast(skipped ? 'Saved. Videos and 3D models are not inside this file.' : 'Board file saved');
};
const TYPES = new Set(['note','text','rect','ellipse','diamond','triangle','line','arrow','pen','image','video','doc','model','frame','table','icon']);
B.importBoardText = async text => {
  let d;
  try { d = JSON.parse(text); } catch (e){ B.toast('That file could not be read'); return; }
  if (!d || !['blackbox', 'offline-board'].includes(d.app) || !Array.isArray(d.items)){ B.toast('That is not a Blackbox board file'); return; }
  await B.saveNow();
  B.toast('Opening the board', 120000);
  let b;
  try { b = await api.boards.create(String(d.name || 'Imported board').slice(0, 80)); } catch (e){ B.hideToast(); B.toast('Could not create a board'); return; }
  const map = {};
  for (const [old, b64] of Object.entries(d.assets || {})){
    if (typeof b64 !== 'string') continue;
    try {
      const bin = atob(b64), u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      map[old] = (await api.media.importBuffer(b.id, u8.buffer, B.extOf(old) || 'png')).file;
    } catch (e){}
  }
  const items = d.items.filter(i => i && TYPES.has(i.t) && (i.t !== 'pen' || Array.isArray(i.pts)) && (i.t !== 'table' || Array.isArray(i.cells)))
    .map(i => { const c = { ...i, id: B.uid() }; if (c.file) c.file = map[c.file] || null; if (c.poster) c.poster = map[c.poster] || null; return c; })
    .map(i => ((i.t === 'video' || i.t === 'model') && !i.file && i.poster) ? { ...i, t: 'image', file: i.poster, poster: undefined } : i)
    .filter(i => !B.isMedia(i) || i.file);
  const view = d.view && isFinite(d.view.z) ? { x: +d.view.x, y: +d.view.y, z: B.clampZ(+d.view.z) } : null;
  await api.boards.write(b.id, { name: b.name, items, view, guides: Array.isArray(d.guides) ? d.guides : [], bg: d.bg || null });
  S.boards.unshift({ ...b, items: items.length });
  B.hideToast();
  await B.openBoard(b.id, true);
  B.toast('Board opened');
};
B.openBoardFile = async () => { const r = await api.dialog.openBoardFile(); if (r && r.text) await B.importBoardText(r.text); };
B.cleanupMedia = async () => {
  if (!S.board) return;
  await B.saveNow();
  try { const n = await api.boards.cleanup(S.board.id, B.usedMedia()); B.toast(n ? (S.web ? n + ' unused files removed' : n + ' unused files moved to the .unused folder') : 'No unused files'); }
  catch (e){ B.toast('Could not clean up'); }
};
})();
