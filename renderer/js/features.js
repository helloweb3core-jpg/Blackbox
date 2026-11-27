'use strict';
/* features: templates, frames, tables, icons, export, password, history, preferences, first run */
(() => {
const B = window.B, S = B.S, api = window.api, el = B.el;
const $ = s => document.querySelector(s);

/* ---------- small builders ---------- */
const mk = {
  text(x, y, text, size, o){ const it = Object.assign({ id: B.uid(), t:'text', x, y, w: 10, h: 10, text, color: 'ink', size: size || 20 }, o || {}); B.measureText(it); return it; },
  note(x, y, text, color, w, h){ return { id: B.uid(), t:'note', x, y, w: w || 180, h: h || 180, text: text || '', color: color || '#fff6a1' }; },
  box(t, x, y, w, h, o){ return Object.assign({ id: B.uid(), t, x, y, w, h, text: '', color: 'gray', fill: 0, sw: 2, dash: 0 }, o || {}); },
  line(x1, y1, x2, y2, o){ return Object.assign({ id: B.uid(), t:'line', x1, y1, x2, y2, color: 'gray', sw: 2, dash: 0, a1: false, a2: false }, o || {}); },
  frame(x, y, w, h, name, bg){ return { id: B.uid(), t:'frame', x, y, w, h, name, bg: bg || '#ffffff' }; }
};
function drop(items, focus){
  let ox = 0, oy = 0;
  if (S.items.length){ const b = B.boundsOf(S.items), nb = B.boundsOf(items); ox = b.x + b.w + 160 - nb.x; oy = b.y - nb.y; }
  items.forEach(i => B.translate(i, ox, oy));
  const frames = items.filter(i => i.t === 'frame'), rest = items.filter(i => i.t !== 'frame');
  S.items = [...frames, ...S.items, ...rest];
  S.sel.clear();
  B.setTool('select');
  B.commit();
  B.fitView(focus || items);
}

/* ---------- templates ---------- */
const TPL = {
  weekly(){
    const out = [mk.frame(0, 0, 1700, 800, 'Weekly plan'), mk.text(40, 30, 'Weekly plan', 38, { bold: true, color: 'black' }), mk.text(40, 86, 'Week of', 18, { color: 'gray' })];
    ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].forEach((d, i) => {
      const x = 40 + i * 232;
      out.push(mk.box('rect', x, 140, 216, 620, { color: i > 4 ? 'orange' : 'blue', fill: 1, sw: 1 }));
      out.push(mk.text(x + 14, 154, d, 20, { bold: true, color: 'black' }));
      out.push(mk.text(x + 14, 196, '[ ] ', 16, { list: 'check', color: 'black' }));
    });
    out.push(mk.note(54, 250, 'Top priority this week', '#fde36b', 188, 150));
    return out;
  },
  kanban(){
    const out = [mk.frame(0, 0, 1180, 820, 'Kanban board'), mk.text(40, 30, 'Kanban board', 36, { bold: true, color: 'black' })];
    const cols = [['To do', 'red', '#ff9c9c'], ['In progress', 'orange', '#fde36b'], ['Done', 'green', '#7ee08a']];
    cols.forEach(([name, color, noteColor], i) => {
      const x = 40 + i * 372;
      out.push(mk.box('rect', x, 110, 356, 670, { color, fill: 1, sw: 1 }));
      out.push(mk.text(x + 18, 126, name, 22, { bold: true, color: 'black' }));
      const samples = i === 0 ? ['Write the task here', 'Drag notes between columns'] : i === 1 ? ['Something you are working on'] : ['A finished task'];
      samples.forEach((s, k) => out.push(mk.note(x + 18 + (k % 2) * 166, 180 + Math.floor(k / 2) * 170, s, noteColor, 154, 154)));
    });
    return out;
  },
  mindmap(){
    const out = [], cx = 0, cy = 0;
    const branches = [['Idea one', -380, -190, 'blue'], ['Idea two', 380, -190, 'green'], ['Idea three', -380, 190, 'orange'], ['Idea four', 380, 190, 'purple']];
    for (const [name, dx, dy, color] of branches){
      out.push(mk.line(cx, cy, cx + dx, cy + dy, { color, sw: 3 }));
      for (const k of [-1, 1]){
        const sx = cx + dx + Math.sign(dx) * 250, sy = cy + dy + k * 70;
        out.push(mk.line(cx + dx, cy + dy, sx, sy, { color, sw: 2 }));
        out.push(mk.box('rect', sx - 80, sy - 26, 160, 52, { color, fill: 1, sw: 1, text: 'Detail', fs: 16 }));
      }
      out.push(mk.box('rect', cx + dx - 100, cy + dy - 36, 200, 72, { color, fill: 2, sw: 2, text: name, fs: 20, bold: true }));
    }
    out.push(mk.box('ellipse', cx - 140, cy - 70, 280, 140, { color: 'black', fill: 2, sw: 2, text: 'Main topic', fs: 26, bold: true }));
    return out;
  },
  meeting(){
    const out = [mk.frame(0, 0, 900, 1120, 'Meeting notes'), mk.text(50, 44, 'Meeting notes', 40, { bold: true, color: 'black' })];
    const t = B.newTable(50, 120, 3, 2);
    t.w = 800; t.colW = [0.25, 0.75]; t.header = false;
    t.cells = [['Date', ''], ['Attendees', ''], ['Goal', '']];
    B.fitTable(t);
    out.push(t);
    let y = 120 + t.h + 44;
    for (const [title, list, body] of [['Agenda', 'number', 'First topic\nSecond topic\nThird topic'], ['Decisions', 'bullet', 'What was decided\nWho agreed'], ['Action items', 'check', '[ ] Task and owner\n[ ] Task and owner\n[ ] Task and owner']]){
      out.push(mk.text(50, y, title, 24, { bold: true, color: 'black' }));
      const b = mk.text(50, y + 44, body, 18, { list, color: 'black' });
      out.push(b);
      y += 44 + b.h + 40;
    }
    return out;
  },
  moodboard(){
    const out = [mk.frame(0, 0, 1600, 1000, 'Moodboard', '#f3f3f1'), mk.text(50, 40, 'Moodboard', 40, { bold: true, color: 'black' }), mk.text(50, 100, 'Drop your reference images onto the placeholders', 18, { color: 'gray' })];
    const spots = [[50, 160, 520, 380], [590, 160, 360, 380], [970, 160, 580, 250], [970, 430, 280, 300], [1270, 430, 280, 300], [50, 560, 340, 390], [410, 560, 540, 390]];
    for (const [x, y, w, h] of spots) out.push(mk.box('rect', x, y, w, h, { color: 'gray', sw: 2, dash: 1, text: 'Image', fs: 18 }));
    ['#1d1f22', '#e5484d', '#f08c1b', '#3e7bfa', '#30a46c'].forEach((c, i) => out.push(mk.box('ellipse', 980 + i * 112, 770, 92, 92, { color: c, fill: 2, sw: 0 })));
    out.push(mk.text(980, 884, 'Colour palette', 16, { color: 'gray' }));
    return out;
  },
  storyboard(){
    const out = [mk.text(0, -80, 'Storyboard', 40, { bold: true })];
    for (let i = 0; i < 6; i++){
      const x = (i % 3) * 560, y = Math.floor(i / 3) * 470;
      out.push(mk.frame(x, y, 512, 288, 'Scene ' + (i + 1)));
      out.push(mk.text(x, y + 304, 'Scene ' + (i + 1), 20, { bold: true }));
      out.push(mk.text(x, y + 338, 'What happens, camera and sound', 16, { color: 'gray' }));
    }
    return out;
  }
};
B.TEMPLATES = [{ id: 'weekly', name: 'Weekly plan' }, { id: 'kanban', name: 'Kanban board' }, { id: 'mindmap', name: 'Mind map' }, { id: 'meeting', name: 'Meeting notes' }, { id: 'moodboard', name: 'Moodboard' }, { id: 'storyboard', name: 'Storyboard' }];
B.applyTemplate = id => { if (TPL[id] && S.board) drop(TPL[id]()); };
B.buildTemplateRow = () => {
  const row = $('#tplRow');
  row.innerHTML = '';
  for (const t of B.TEMPLATES){ const b = el('button', 'tpl', t.name); b.addEventListener('click', () => B.applyTemplate(t.id)); row.appendChild(b); }
};

/* ---------- frames, tables, checklists, stacks ---------- */
const FRAMES = [['Custom', 0, 0, 'frame'], ['A4', 794, 1123, 'doc'], ['Letter', 816, 1056, 'doc'], ['16 : 9', 1920, 1080, 'rect'], ['4 : 3', 1024, 768, 'rect'], ['1 : 1', 1080, 1080, 'rect'], ['Mobile', 390, 844, 'rect'], ['Tablet', 820, 1180, 'rect'], ['Desktop', 1440, 1024, 'rect']];
B.buildFramePop = p => {
  const g = el('div', 'flygrid c3 labeled');
  for (const [name, w, h] of FRAMES){
    const b = el('button', 'tile lab');
    const box = el('span', 'fshape');
    if (w){ const k = 26 / Math.max(w, h); box.style.width = Math.max(10, w * k) + 'px'; box.style.height = Math.max(10, h * k) + 'px'; } else box.classList.add('custom');
    b.append(box, el('span', 'tl', name));
    b.addEventListener('click', () => {
      B.closePopups();
      if (!w){ B.setTool('frame'); B.toast('Drag on the board to draw a frame'); return; }
      const it = B.place({ id: B.uid(), t:'frame', x: 0, y: 0, w, h, name: name.replace(/\s/g, ''), bg: '#ffffff' });
      B.fitView([it]);
    });
    g.appendChild(b);
  }
  p.appendChild(g);
};
B.insertTable = at => { const it = B.newTable(0, 0, 4, 3); it.cells[0] = ['Title', 'Owner', 'Status']; B.fitTable(it); B.place(it, at); };
B.insertChecklist = at => { B.place(mk.text(0, 0, '[ ] First task\n[ ] Second task\n[ ] Third task', 20, { list: 'check' }), at); };
B.insertStack = () => {
  const c = B.viewCenter(), made = [];
  for (let i = 0; i < 6; i++) made.push(mk.note(c.x - 100 + i * 5, c.y - 100 + i * 5, '', S.style.noteColor, 200, 200));
  S.items.push(...made);
  S.sel = new Set([made[made.length - 1].id]);
  B.setTool('select');
  B.commit();
  B.toast('A stack of 6 notes. Drag the top one away to use it.');
};

/* ---------- icons and stickers ---------- */
const EMOJI = {
  Faces: '😀 😃 😄 😁 😅 😂 🙂 😉 😊 😍 😘 😎 🤩 🤔 😐 😴 😮 😢 😭 😡 🥳 🤯 😇 🤝 👍 👎 👏 🙏 💪 👀',
  Symbols: '❤️ 🧡 💛 💚 💙 💜 🖤 ⭐ 🌟 ✨ 🔥 💡 ✅ ❌ ⚠️ ❓ ❗ 💯 🎯 🏆 🚀 🎉 📌 📍 🔒 🔑 ⏰ 📅 💬 🔔',
  Work: '📝 📎 📁 📊 📈 📉 💼 🖥️ ⌨️ 🖱️ 📱 📷 🎥 🎬 🎨 🖌️ ✏️ 📐 📏 🧩 🛠️ ⚙️ 🧪 🔍 💰 🛒 📦 ✉️ 🌐 🗂️',
  Things: '🏠 🚗 🏍️ ✈️ 🚲 ⚽ 🎮 🎧 🎵 📚 ☕ 🍕 🍎 🌳 🌸 ☀️ 🌙 ⛅ 🌧️ ⚡ 🌍 🐶 🐱 🦊 🐝 🦋 💎 🎁 🕹️ 🧠'
};
B.buildIconPop = p => {
  const tabs = el('div', 'seg'), search = el('input', 'inp'), grid = el('div', 'icongrid');
  search.placeholder = 'Search 1,500 icons'; search.spellcheck = false;
  let mode = 'icons';
  const names = Object.keys(B.ICONS);
  const render = () => {
    grid.innerHTML = '';
    search.hidden = mode !== 'icons';
    if (mode === 'icons'){
      const q = search.value.trim().toLowerCase();
      const list = (q ? names.filter(n => n.includes(q) || B.ICONS[n][1].includes(q)) : names).slice(0, 240);
      if (!list.length) grid.appendChild(el('div', 'sb-empty', 'No icon matches'));
      for (const n of list){
        const b = el('button', 'icell'); b.title = n;
        b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${B.ICONS[n][0]}</svg>`;
        b.addEventListener('click', () => B.place({ id: B.uid(), t:'icon', x: 0, y: 0, w: 72 / S.view.z, h: 72 / S.view.z, name: n, color: S.style.color }));
        grid.appendChild(b);
      }
    } else {
      for (const [cat, str] of Object.entries(EMOJI)){
        grid.appendChild(el('div', 'ihead', cat));
        for (const ch of str.split(' ')){
          const b = el('button', 'icell emo', ch);
          b.addEventListener('click', () => B.place(mk.text(0, 0, ch, Math.round(64 / S.view.z))));
          grid.appendChild(b);
        }
      }
    }
  };
  for (const [k, label] of [['icons', 'Icons'], ['stickers', 'Stickers']]){
    const b = el('button', 'segb' + (k === mode ? ' on' : ''), label);
    b.addEventListener('click', () => { mode = k; [...tabs.children].forEach(c => c.classList.toggle('on', c === b)); render(); });
    tabs.appendChild(b);
  }
  search.addEventListener('input', render);
  search.addEventListener('keydown', e => e.stopPropagation());
  p.append(tabs, search, grid);
  render();
  setTimeout(() => search.focus(), 30);
};

/* ---------- export ---------- */
const safeName = s => (s || 'board').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'board';
const scope = () => { const sel = B.selected(); return sel.length ? sel : S.items; };
const touches = (it, r) => { const b = B.bbox(it); return b.x < r.x + r.w && b.x + b.w > r.x && b.y < r.y + r.h && b.y + b.h > r.y; };
function prep(){ B.endModes(); if (!S.items.length){ B.toast('The board is empty'); return false; } return true; }
B.exportImage = async fmt => {
  if (!prep()) return;
  let url;
  try { url = B.renderCanvas(scope(), { scale: 2 }).toDataURL(fmt === 'jpg' ? 'image/jpeg' : 'image/png', 0.92); } catch (e){ B.toast('Could not create the image'); return; }
  const p = await api.dialog.save(safeName(S.board.name) + '.' + fmt, url.split(',')[1], 'base64');
  if (p) B.toast('Saved ' + fmt.toUpperCase());
};
B.exportFrame = async f => {
  B.endModes();
  const cv = B.renderCanvas(S.items.filter(i => touches(i, f)), { bounds: { x: f.x, y: f.y, w: f.w, h: f.h }, pad: 0, scale: 2, bg: f.bg || '#ffffff' });
  const p = await api.dialog.save(safeName(f.name || 'frame') + '.png', cv.toDataURL('image/png').split(',')[1], 'base64');
  if (p) B.toast('Frame saved');
};
B.exportPDF = async () => {
  if (!prep()) return;
  B.toast('Building the PDF', 60000);
  try {
    const doc = await window.PDFLib.PDFDocument.create();
    const frames = B.selected().length ? [] : S.items.filter(i => i.t === 'frame').sort((a, b) => Math.abs(a.y - b.y) > Math.min(a.h, b.h) / 2 ? a.y - b.y : a.x - b.x);
    const pages = frames.length ? frames.map(f => ({ cv: B.renderCanvas(S.items.filter(i => touches(i, f)), { bounds: { x: f.x, y: f.y, w: f.w, h: f.h }, pad: 0, scale: 2, bg: f.bg || '#ffffff' }), w: f.w, h: f.h }))
      : (() => { const items = scope(), b = B.boundsOf(items); return [{ cv: B.renderCanvas(items, { scale: 2 }), w: b.w + 80, h: b.h + 80 }]; })();
    for (const pg of pages){
      const img = await doc.embedJpg(await B.canvasBuffer(pg.cv, 'image/jpeg', 0.92));
      const k = Math.min(1, 14000 / Math.max(pg.w, pg.h)) * 0.75;
      const page = doc.addPage([pg.w * k, pg.h * k]);
      page.drawImage(img, { x: 0, y: 0, width: pg.w * k, height: pg.h * k });
    }
    const bytes = await doc.save();
    B.hideToast();
    const p = await api.dialog.save(safeName(S.board.name) + '.pdf', bytes, 'bytes');
    if (p) B.toast(pages.length > 1 ? 'Saved a PDF with ' + pages.length + ' pages, one per frame' : 'Saved PDF');
  } catch (e){ B.hideToast(); B.toast('Could not create the PDF'); }
};
B.printBoard = async () => {
  if (!prep()) return;
  try { await api.print.image(B.renderCanvas(scope(), { scale: 2, bg: '#ffffff' }).toDataURL('image/png')); } catch (e){ B.toast('Could not print'); }
};
B.copyAsImage = async () => {
  if (!prep()) return;
  const cv = B.renderCanvas(scope(), { scale: 2, pad: B.selected().length ? 12 : 40 });
  try { await api.clipboard.image(cv.toDataURL('image/png')); }
  catch (e){
    try { const blob = await new Promise(r => cv.toBlob(r, 'image/png')); await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); }
    catch (e2){ B.toast('Could not copy'); return; }
  }
  B.toast('Copied as an image. Paste it into any app.');
};

/* ---------- board colour ---------- */
B.openBoardColor = () => B.dialog({ title: 'Board colour', ok: false, cancel: 'Close', build: (box) => {
  const pick = c => { S.bg = c; B.scheduleSave(); B.refreshUI(); B.draw(); sync(); };
  const wrap = el('div', 'sws wrap big');
  const def = el('button', 'chip', 'Follow theme'); def.addEventListener('click', () => pick(null));
  const sync = () => { [...wrap.children].forEach(b => b.classList.toggle('on', b.title === S.bg)); def.classList.toggle('on', !S.bg); };
  for (const c of B.BOARD_COLORS){ const b = el('button', 'sw'); b.style.background = c; b.title = c; b.addEventListener('click', () => pick(c)); wrap.appendChild(b); }
  const custom = el('input', 'colorinp'); custom.type = 'color'; custom.value = S.bg || B.bgColor();
  custom.addEventListener('input', () => pick(custom.value));
  const row = el('div', 'pop-row'); row.style.marginTop = '14px'; row.append(def, el('span', 'field-l', 'Custom'), custom);
  box.append(wrap, row);
  sync();
} });

/* ---------- password ---------- */
B.unlockPrompt = b => B.dialog({
  title: 'Unlock "' + b.name + '"', text: 'This board is protected with a password.', ok: 'Unlock',
  fields: [{ id: 'pw', label: 'Password', type: 'password' }],
  validate: async v => { try { await api.boards.unlock(b.id, v.pw); return null; } catch (e){ return 'Wrong password'; } }
}).then(v => !!v);
B.passwordFlow = async () => {
  if (!S.board) return;
  const id = S.board.id, meta = S.boards.find(b => b.id === id);
  await B.saveNow();
  if (meta && meta.locked){
    const v = await B.dialog({ title: 'Board password', text: 'This board is locked with a password. Its contents and files are encrypted on disk.', ok: 'Remove password', danger: true,
      fields: [{ id: 'pw', label: 'Current password', type: 'password' }], extra: [{ label: 'Lock now', value: 'lock' }],
      validate: async v2 => { B.toast('Decrypting files', 120000); try { await api.boards.removePassword(id, v2.pw); B.hideToast(); return null; } catch (e){ B.hideToast(); return e.message || 'Wrong password'; } } });
    if (v === 'lock'){ await B.lockNow(); return; }
    if (v){ B.clearAssets(); await B.refreshBoards(); B.draw(); B.toast('Password removed'); }
    return;
  }
  const v = await B.dialog({ title: 'Lock this board with a password',
    text: ['The board and every file in it are encrypted. Nobody can open them from the folder without the password.', 'There is no way to recover a forgotten password. Version history for this board starts fresh.'],
    ok: 'Lock board', fields: [{ id: 'pw', label: 'Password', type: 'password' }, { id: 'pw2', label: 'Repeat password', type: 'password' }],
    validate: async v2 => {
      if (v2.pw.length < 4) return 'Use at least 4 characters';
      if (v2.pw !== v2.pw2) return 'The two passwords do not match';
      B.toast('Encrypting files', 120000);
      try { await api.boards.setPassword(id, v2.pw); B.hideToast(); return null; } catch (e){ B.hideToast(); return e.message || 'Could not lock the board'; }
    } });
  if (v){ B.clearAssets(); await B.refreshBoards(); B.draw(); B.toast('Board locked with a password'); }
};

/* ---------- version history ---------- */
B.openHistory = async () => {
  if (!S.board) return;
  await B.saveNow();
  const id = S.board.id;
  let list = [];
  try { list = await api.history.list(id); } catch (e){}
  const res = await B.dialog({ title: 'Version history', wide: true, ok: false, cancel: 'Close', noEnter: true,
    text: 'Blackbox keeps a copy of the board every 10 minutes while you work, up to 40 versions.',
    build: (box, done) => {
      const wrap = el('div', 'hist');
      if (!list.length) wrap.appendChild(el('div', 'sb-empty', 'No earlier versions yet'));
      for (const h of list){
        const row = el('div', 'hrow'), d = new Date(h.ts);
        row.appendChild(el('span', 'hdate', d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + '   ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })));
        row.appendChild(el('span', 'hsize', B.fmtSize(h.size)));
        const b = el('button', 'btn', 'Restore'); b.addEventListener('click', () => done({ restore: h.ts }));
        row.appendChild(b);
        wrap.appendChild(row);
      }
      const now = el('button', 'btn', 'Save a version now'); now.addEventListener('click', () => done({ snap: true }));
      box.append(wrap, now);
    } });
  if (!res) return;
  if (res.snap){ await api.history.snapshot(id); B.toast('Version saved'); return; }
  if (res.restore && await B.confirm('Restore this version?', 'The board as it is now is saved as a version first, so you can come back.', 'Restore', false)){
    await api.history.restore(id, res.restore);
    await B.openBoard(id, true, true);
    B.toast('Version restored');
  }
};

/* ---------- data folder, preferences, first run ---------- */
B.setupRoot = async () => {
  for (;;){
    const info = await api.root.info();
    const pick = await B.dialog({ title: 'Where should Blackbox keep your boards?', required: true, ok: false, wide: true,
      text: ['Every board is saved by itself into this folder, one sub folder per board, so you can see how much space each one uses.',
        'If you reinstall Blackbox or set up a new PC, choose the same folder again and everything comes back. A folder outside drive C, or inside OneDrive, survives a Windows reinstall.'],
      build: (box, done) => {
        const opt = (title, sub, value) => { const b = el('button', 'choice'); b.append(el('span', 'ch-t', title), el('span', 'ch-s', sub)); b.addEventListener('click', () => done(value)); box.appendChild(b); };
        opt('Use the suggested folder', info.suggested, { path: info.suggested });
        if (info.legacy) opt(`Keep using my Offline Board folder (${info.legacyCount} boards)`, info.legacy, { path: info.legacy });
        opt('Choose a folder', 'Pick an existing Blackbox folder to restore it, or a new place', { browse: true });
      } });
    let p = pick && pick.path;
    if (pick && pick.browse){ const r = await api.root.pick(); if (!r) continue; p = r.path; }
    if (!p) continue;
    try { return await api.root.set(p); } catch (e){ B.toast('That folder cannot be used. ' + (e.message || '')); }
  }
};
B.chooseRoot = async () => {
  const r = await api.root.pick();
  if (!r) return false;
  if (!(await B.confirm('Use this data folder?', r.path + (r.boards ? `\n\n${r.boards} boards found here. They will appear in the sidebar.` : '\n\nNo boards here yet. Your current boards stay in the old folder.'), 'Use folder', false))) return false;
  await B.saveNow();
  await api.root.set(r.path);
  location.reload();
  return true;
};
B.openPrefs = async () => {
  const st = await api.settings.get();
  const v = await B.dialog({ title: 'Preferences', wide: true, ok: 'Save',
    build: box => {
      if (S.web){ box.appendChild(el('p', 'livestat', 'Your boards are kept in this browser on this computer. Use Save board file from the menu to keep a backup, because clearing the browser data removes them.')); return; }
      const row = el('div', 'field'); row.appendChild(el('span', 'field-l', 'Data folder'));
      const line = el('div', 'pathrow'), path = el('span', 'path', st.dataRoot || ''), ch = el('button', 'btn', 'Change');
      ch.addEventListener('click', () => B.chooseRoot());
      line.append(path, ch); row.appendChild(line); box.appendChild(row);
    },
    fields: [
      ...(S.web ? [] : [{ id: 'hotkey', label: 'Screenshot to board, from any app', value: st.hotkey || '', placeholder: 'Alt+Shift+S' }]),
      { id: 'liveName', label: 'Your name on live boards', value: st.liveName || '', placeholder: 'Shown next to your cursor' },
      { id: 'relay', label: 'Internet server for live boards', value: st.relay || '', placeholder: S.web ? 'Empty uses this site: ' + location.host : 'For example blackbox-relay.yourname.workers.dev' },
      { id: 'font', label: 'Default font for text', type: 'select', value: st.font || '', options: [{ value: '', label: 'Default' }, ...B.fonts.map(f => ({ value: f, label: f }))] }
    ] });
  if (!v) return;
  S.font = v.font || '';
  S.liveName = (v.liveName || '').trim().slice(0, 30);
  const relay = (v.relay || '').trim();
  S.relay = relay || (S.web && /^https?:$/.test(location.protocol) ? location.origin : '');
  await api.settings.set({ font: S.font, liveName: S.liveName, relay });
  if (!S.web && (v.hotkey || '') !== (st.hotkey || '')){
    const ok = await api.hotkey.set(v.hotkey);
    B.hotkey = v.hotkey;
    B.toast(ok || !v.hotkey ? 'Preferences saved' : 'That shortcut is used by another app. Try a different one.');
  } else B.toast('Preferences saved');
  S.items.filter(i => i.t === 'text').forEach(B.measureText);
  S.items.filter(i => i.t === 'table').forEach(B.fitTable);
  B.draw();
};

/* ---------- board menu ---------- */
B.boardMenu = () => {
  const meta = S.board && S.boards.find(b => b.id === S.board.id);
  return [
    { label: 'New board', key: S.web ? '' : 'Ctrl T', fn: B.newBoard },
    { label: 'Duplicate this board', fn: () => B.duplicateBoard(S.board.id) },
    { label: 'Open in new window', fn: () => B.openInWindow(S.board.id) },
    '-',
    { label: S.board && S.board.live ? (S.board.live.role === 'host' ? 'Sharing live' : 'Live board') : 'Share live', fn: () => B.live.share() },
    { label: 'Join a live board', fn: () => B.live.join() },
    '-',
    { label: 'Export as PNG', key: 'Ctrl E', fn: () => B.exportImage('png') },
    { label: 'Export as JPEG', fn: () => B.exportImage('jpg') },
    { label: 'Export as PDF', fn: B.exportPDF },
    { label: 'Print', key: 'Ctrl P', fn: B.printBoard },
    { label: 'Copy as image', key: 'Ctrl Shift C', fn: B.copyAsImage },
    '-',
    { label: 'Save board file', key: 'Ctrl S', fn: B.exportBoardFile },
    { label: 'Open board file', fn: B.openBoardFile },
    '-',
    { label: 'Board colour', fn: B.openBoardColor },
    { label: 'Version history', fn: B.openHistory },
    ...(S.web ? [{ label: 'Take a screenshot', fn: () => api.snip.start() }] : [{ label: meta && meta.locked ? 'Password' : 'Lock with a password', fn: B.passwordFlow }]),
    '-',
    ...(S.web ? [] : [{ label: 'Show board folder', fn: () => api.boards.reveal(S.board.id) }]),
    { label: 'Preferences', fn: B.openPrefs },
    '-',
    { label: 'Delete this board', danger: true, fn: () => B.deleteBoard(S.board.id) }
  ];
};

api.on(p => {
  if (!p) return;
  if (p.type === 'screenshot' && S.board) B.addDataUrl(p.dataUrl, B.viewCenter());
  else if (p.type === 'toast') B.toast(p.text);
  else if (p.type === 'root-changed') location.reload();
});
})();
