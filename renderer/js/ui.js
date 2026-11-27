'use strict';
/* ui: chrome, tool rail, context toolbar, menus, palette, dialogs */
(() => {
const B = window.B, S = B.S, api = window.api;
const $ = s => document.querySelector(s);
const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
B.el = el;

const ICON = {
  select:'<path d="M5.5 3.5l13 7.4-5.7 1.5-2.4 5.7z"/>',
  hand:'<path d="M18 11V6a2 2 0 0 0-4 0"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/>',
  note:'<path d="M4 4h16v10l-6 6H4z"/><path d="M20 14h-6v6"/>',
  text:'<path d="M5 7V4.5h14V7"/><path d="M12 4.5v15"/><path d="M9 19.5h6"/>',
  rect:'<rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/>',
  ellipse:'<ellipse cx="12" cy="12" rx="8.5" ry="7.5"/>',
  diamond:'<path d="M12 3l9 9-9 9-9-9z"/>',
  triangle:'<path d="M12 4l8.5 15H3.5z"/>',
  arrow:'<path d="M5 19L19 5"/><path d="M10 5h9v9"/>',
  line:'<path d="M5 19L19 5"/>',
  shapes:'<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1"/><circle cx="17" cy="7.2" r="3.8"/><path d="M7.2 13.5l4 7h-8z"/><path d="M14 20l6.5-6.5"/>',
  pen:'<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z"/><path d="M14.5 6.5l3 3"/>',
  eraser:'<path d="M8.5 19.5l-5-5a1.5 1.5 0 0 1 0-2.1l8.9-8.9a1.5 1.5 0 0 1 2.1 0l6 6a1.5 1.5 0 0 1 0 2.1l-7.9 7.9z"/><path d="M8.5 19.5H21"/><path d="M8 8.5l7.5 7.5"/>',
  frame:'<path d="M7 3v18M17 3v18M3 7h18M3 17h18"/>',
  table:'<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15"/>',
  check:'<rect x="3.5" y="4.5" width="6" height="6" rx="1.2"/><path d="M5 7.4l1.2 1.2 2-2.4"/><path d="M12.5 7.5h8"/><rect x="3.5" y="13.5" width="6" height="6" rx="1.2"/><path d="M12.5 16.5h8"/>',
  smile:'<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.2a4.2 4.2 0 0 0 7 0"/><path d="M9 9.6v.2M15 9.6v.2"/>',
  image:'<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17.5l5-4.5 3.5 3 3-2.5 5 4"/>',
  upload:'<path d="M12 15.5V4.5"/><path d="M7.5 9L12 4.5 16.5 9"/><path d="M4.5 15.5v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3"/>',
  undo:'<path d="M8 5.5l-4 4 4 4"/><path d="M4 9.5h10.5a5 5 0 0 1 0 10H10"/>',
  redo:'<path d="M16 5.5l4 4-4 4"/><path d="M20 9.5H9.5a5 5 0 0 0 0 10H14"/>',
  file:'<path d="M12 3.5v11"/><path d="M7.5 10.5l4.5 4.5 4.5-4.5"/><path d="M4.5 19.5h15"/>',
  theme:'<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z"/>',
  kebab:'<circle cx="12" cy="5.5" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="18.5" r="1.6" fill="currentColor" stroke="none"/>',
  lockOpen:'<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8.5 11V7.5a3.5 3.5 0 0 1 6.8-1.2"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.6a2.6 2.6 0 1 1 3.6 2.4c-.7.4-1.1 1-1.1 1.8"/><path d="M12 17v.2"/>',
  pin:'<path d="M9 3.5h6l-.8 5.2 3.3 3.3H6.5l3.3-3.3z"/><path d="M12 12v8"/>',
  ghost:'<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17"/><path d="M15.5 4.4v15.2M19 7v10"/>',
  menu:'<circle cx="12" cy="5.5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="18.5" r="1.2"/>',
  side:'<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M9.5 4.5v15"/>',
  plus:'<path d="M12 5v14"/><path d="M5 12h14"/>',
  minus:'<path d="M5 12h14"/>',
  fit:'<path d="M4 9V4h5"/><path d="M20 9V4h-5"/><path d="M4 15v5h5"/><path d="M20 15v5h-5"/>',
  dup:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  trash:'<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5.5"/><path d="M14 11v5.5"/>',
  lock:'<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7"/>',
  opacity:'<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/>',
  flipH:'<path d="M12 3.5v17"/><path d="M9 7.5L4 12l5 4.5z"/><path d="M15 7.5l5 4.5-5 4.5z"/>',
  flipV:'<path d="M3.5 12h17"/><path d="M7.5 9L12 4l4.5 5z"/><path d="M7.5 15L12 20l4.5-5z"/>',
  gray:'<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" stroke="none"/>',
  crop:'<path d="M7 2.5v14.5h14.5"/><path d="M2.5 7H17v14.5"/>',
  mask:'<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/>',
  shadow:'<rect x="4" y="4" width="12" height="12" rx="2"/><path d="M8 20h10a2 2 0 0 0 2-2V8" opacity=".55"/>',
  outline:'<rect x="4" y="4" width="16" height="16" rx="2.5" stroke-width="2.6"/>',
  play:'<path d="M7 4.5l12 7.5-12 7.5z"/>',
  pause:'<rect x="6.5" y="4.5" width="4" height="15" rx="1"/><rect x="13.5" y="4.5" width="4" height="15" rx="1"/>',
  camera:'<rect x="3" y="7" width="18" height="13" rx="2.5"/><circle cx="12" cy="13.5" r="3.6"/><path d="M8.5 7l1.6-2.5h3.8L15.5 7"/>',
  prev:'<path d="M15 5l-7 7 7 7"/>', next:'<path d="M9 5l7 7-7 7"/>',
  close:'<path d="M6 6l12 12M18 6L6 18"/>',
  bold:'<path d="M7 4.5h6a3.75 3.75 0 0 1 0 7.5H7z"/><path d="M7 12h7a3.75 3.75 0 0 1 0 7.5H7z"/>',
  italic:'<path d="M14.5 4.5h-4"/><path d="M13.5 19.5h-4"/><path d="M13.5 4.5l-3 15"/>',
  under:'<path d="M7 4.5v6.5a5 5 0 0 0 10 0V4.5"/><path d="M5.5 20h13"/>',
  strike:'<path d="M4 12h16"/><path d="M16.5 7.5c-.6-1.8-2.300-3-4.500-3-2.500 0-4.300 1.400-4.300 3.300 0 1.300.7 2.200 2 2.800"/><path d="M7.300 16c.5 2 2.300 3.500 4.900 3.500 2.700 0 4.600-1.500 4.600-3.600 0-.7-.2-1.300-.5-1.800"/>',
  alignL:'<path d="M4 6h16"/><path d="M4 11h9"/><path d="M4 16h13"/>',
  alignC:'<path d="M4 6h16"/><path d="M7.5 11h9"/><path d="M5.5 16h13"/>',
  alignR:'<path d="M4 6h16"/><path d="M11 11h9"/><path d="M7 16h13"/>',
  list:'<circle cx="5" cy="7" r="1.1"/><circle cx="5" cy="12" r="1.1"/><circle cx="5" cy="17" r="1.1"/><path d="M9.5 7h10.500M9.5 12h10.500M9.5 17h10.500"/>',
  listNum:'<path d="M4 5.500l1.300-.7V9.500M4 14.500c0-1.600 2.600-1.600 2.600-.2 0 1-2.600 1.700-2.600 3.200h2.800"/><path d="M10.500 7h9.500M10.500 12h9.500M10.500 17h9.500"/>',
  listCheck:'<path d="M3.500 7l1.500 1.500L8 5.500"/><path d="M3.500 16l1.500 1.500 3-3"/><path d="M11 7h9M11 16.500h9"/>',
  link:'<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  marker:'<path d="M14 4.5l5.500 5.500-8 8H6.500L4 15.500z"/><path d="M4.500 20.500h15"/>',
  textColor:'<path d="M6.500 16.500L12 4l5.500 12.500"/><path d="M8.500 12.500h7"/><path d="M4 20.500h16" stroke-width="2.600"/>',
  folder:'<path d="M3.5 6.5h6l2 2.5h9v10a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 3.5 19z"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2.800v2.400M12 18.800v2.400M2.800 12h2.400M18.800 12h2.400M5.500 5.500l1.700 1.700M16.800 16.800l1.700 1.700M5.500 18.500l1.700-1.700M16.800 7.200l1.700-1.700"/>',
  cube:'<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9z"/><path d="M4 7.500l8 4.500 8-4.500M12 12v9"/>',
  grid:'<path d="M3.500 9.500h17M3.500 14.500h17M9.500 3.500v17M14.500 3.500v17"/><rect x="3.500" y="3.500" width="17" height="17" rx="1.500"/>',
  wire:'<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9z"/><path d="M4 7.500l16 9M20 7.500l-16 9M12 3v18"/>',
  reset:'<path d="M4.500 12a7.500 7.500 0 1 0 2.300-5.400"/><path d="M4 4.500v4.500h4.500"/>',
  doc:'<path d="M6.500 3.500h7.500l4.500 4.500v12a.5.500 0 0 1-.5.500h-11.500a.5.500 0 0 1-.5-.5v-16a.5.500 0 0 1 .5-.5z"/><path d="M14 3.500v4.500h4.500"/><path d="M8.500 13h7M8.500 16.500h7"/>',
  rowAdd:'<rect x="3.500" y="4" width="17" height="9" rx="1.500"/><path d="M12 15.500v5.500M9.200 18.200h5.600"/>',
  colAdd:'<rect x="4" y="3.500" width="9" height="17" rx="1.500"/><path d="M15.500 12h5.500M18.200 9.200v5.600"/>',
  clock:'<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  external:'<path d="M13.500 4.500h6v6"/><path d="M19.500 4.500l-8 8"/><path d="M18 14v4.500a1 1 0 0 1-1 1H5.500a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1H10"/>'
};
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || k}</svg>`;
B.svg = svg;
function ib(icon, tip, cls, fn){
  const b = el('button', 'ib ' + (cls || ''));
  b.type = 'button';
  b.innerHTML = svg(icon);
  if (tip){ b.dataset.tip = tip; b.setAttribute('aria-label', tip.replace(/\s{2,}.*$/, '')); }
  if (fn) b.addEventListener('click', ev => { ev.stopPropagation(); fn(ev); });
  return b;
}
B.ib = ib;
const vsep = () => el('div', 'vsep');

/* ---------- toast and dialogs ---------- */
let toastT = null;
B.toast = (msg, ms) => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms || 3200); };
B.hideToast = () => { clearTimeout(toastT); $('#toast').classList.remove('show'); };
B.modalOpen = () => !$('#modal').hidden;
B.dialog = opts => new Promise(res => {
  const back = $('#modal'), box = $('#modalBox');
  box.innerHTML = '';
  box.classList.toggle('wide', !!opts.wide);
  box.appendChild(el('h3', '', opts.title));
  if (opts.text) for (const p of [].concat(opts.text)) box.appendChild(el('p', '', p));
  const inputs = {};
  for (const f of opts.fields || []){
    const row = el('label', 'field');
    if (f.label) row.appendChild(el('span', 'field-l', f.label));
    let inp;
    if (f.type === 'select'){ inp = el('select', 'inp'); for (const o of f.options){ const op = el('option', '', o.label); op.value = o.value; inp.appendChild(op); } inp.value = f.value || ''; }
    else { inp = el('input', 'inp'); inp.type = f.type || 'text'; inp.value = f.value || ''; if (f.placeholder) inp.placeholder = f.placeholder; inp.spellcheck = false; }
    inputs[f.id] = inp;
    row.appendChild(inp);
    box.appendChild(row);
  }
  if (opts.build) opts.build(box, v => done(v));
  const err = el('div', 'field-err'); box.appendChild(err);
  const row = el('div', 'row');
  const done = v => { back.hidden = true; document.removeEventListener('keydown', key, true); res(v); };
  const submit = async () => {
    const vals = {}; for (const k in inputs) vals[k] = inputs[k].value;
    if (opts.validate){ const m = await opts.validate(vals); if (m){ err.textContent = m; return; } }
    done(opts.fields ? vals : true);
  };
  const key = e => {
    if (e.key === 'Escape'){ e.stopPropagation(); e.preventDefault(); if (!opts.required) done(null); }
    else if (e.key === 'Enter' && !opts.noEnter){ e.stopPropagation(); e.preventDefault(); submit(); }
  };
  if (!opts.required){ const c = el('button', 'btn', opts.cancel || 'Cancel'); c.onclick = () => done(null); row.appendChild(c); }
  for (const x of opts.extra || []){ const b = el('button', 'btn' + (x.danger ? ' danger' : ''), x.label); b.onclick = () => done(x.value); row.appendChild(b); }
  if (opts.ok !== false){ const ok = el('button', 'btn ' + (opts.danger ? 'danger' : 'accent'), opts.ok || 'OK'); ok.onclick = submit; row.appendChild(ok); }
  box.appendChild(row);
  back.onclick = e => { if (e.target === back && !opts.required) done(null); };
  back.hidden = false;
  document.addEventListener('keydown', key, true);
  const first = Object.values(inputs)[0];
  if (first){ first.focus(); if (first.select) first.select(); } else { const b = row.lastChild; if (b) b.focus(); }
});
B.confirm = (title, text, ok, danger) => B.dialog({ title, text, ok: ok || 'OK', danger: danger !== false }).then(v => !!v);
B.prompt = (title, value, label) => B.dialog({ title, fields: [{ id: 'v', label, value }] }).then(v => v ? v.v : null);

/* ---------- popups ---------- */
B.popupOpen = () => !$('#menu').hidden || !$('#palette').hidden || !$('#help').hidden || !$('#pop').hidden;
B.closePopups = () => {
  $('#menu').hidden = true; $('#help').hidden = true; $('#pop').hidden = true;
  const p = $('#palette');
  if (!p.hidden){ p.hidden = true; $('#paletteInput').value = ''; }
};
function placeNear(node, anchor, where){
  node.hidden = false;
  const r = anchor.getBoundingClientRect(), nb = node.getBoundingClientRect();
  let top = r.bottom + 8, left = r.left;
  if (where === 'up'){ top = r.top - nb.height - 10; left = r.left + r.width / 2 - nb.width / 2; }
  else if (where === 'right'){ top = r.top - 4; left = r.right + 10; }
  else if (where === 'down-right'){ left = r.right - nb.width; }
  node.style.left = B.clamp(left, 8, innerWidth - nb.width - 8) + 'px';
  node.style.top = B.clamp(top, B.TOP + 6, innerHeight - nb.height - 8) + 'px';
}
function buildMenu(m, entries){
  for (const en of entries){
    if (!en) continue;
    if (en === '-'){ if (m.lastChild && !m.lastChild.classList.contains('sep')) m.appendChild(el('div', 'sep')); continue; }
    if (en.head){ m.appendChild(el('div', 'mhead', en.head)); continue; }
    const b = el('button', 'mi' + (en.check ? ' chk' : '') + (en.danger ? ' danger' : ''));
    b.type = 'button';
    b.appendChild(el('span', 'mlabel', en.label));
    if (en.key) b.appendChild(el('span', 'mkey', en.key));
    if (en.disabled) b.disabled = true; else b.addEventListener('click', () => { B.closePopups(); en.fn(); });
    m.appendChild(b);
  }
  if (m.lastChild && m.lastChild.classList.contains('sep')) m.lastChild.remove();
}
B.openMenu = (anchor, entries, where) => {
  const m = $('#menu'), was = !m.hidden && m._anchor === anchor;
  B.closePopups();
  if (was) return;
  m._anchor = anchor; m.innerHTML = '';
  buildMenu(m, entries);
  placeNear(m, anchor, where);
};
B.openMenuAt = (x, y, entries) => {
  const m = $('#menu');
  B.closePopups();
  m._anchor = null; m.innerHTML = '';
  buildMenu(m, entries);
  m.hidden = false;
  const nb = m.getBoundingClientRect();
  m.style.left = B.clamp(x, 8, innerWidth - nb.width - 8) + 'px';
  m.style.top = B.clamp(y, B.TOP + 6, innerHeight - nb.height - 8) + 'px';
};
B.openPop = (anchor, build, where, cls) => {
  const p = $('#pop'), was = !p.hidden && p._anchor === anchor;
  B.closePopups();
  if (was) return;
  p._anchor = anchor; p.innerHTML = ''; p.className = 'panel pop ' + (cls || '');
  build(p);
  placeNear(p, anchor, where || 'up');
};
const openPop = B.openPop;

/* ---------- title bar, tabs, sidebar ---------- */
const SHAPES = [['rect','Rectangle','R'], ['ellipse','Ellipse','O'], ['diamond','Diamond','D'], ['triangle','Triangle','G'], ['arrow','Arrow','A'], ['line','Line','L']];
let lastShape = 'rect';
function buildChrome(){
  const title = $('#titlebar'), left = el('div', 'tb-left');
  if (!S.solo) left.appendChild(ib('side', 'Sidebar  Ctrl B', 'nodrag', B.toggleSidebar));
  const tabs = el('div', 'tabs nodrag'); tabs.id = 'tabs';
  left.appendChild(tabs);
  if (!S.solo) left.appendChild(ib('plus', 'New board  Ctrl T', 'nodrag small', B.newBoard));
  title.appendChild(left);

  const rail = $('#tools');
  const tool = (name, icon, tip) => { const b = ib(icon, tip, '', () => B.setTool(name)); b.dataset.tool = name; rail.appendChild(b); return b; };
  const gap = () => rail.appendChild(el('div', 'gap'));
  tool('select', 'select', 'Select  V'); tool('hand', 'hand', 'Pan  H'); gap();
  const nb = ib('note', 'Sticky note  N', '', e => openPop(e.currentTarget, buildNotePop, 'right')); nb.dataset.tool = 'note'; rail.appendChild(nb);
  tool('text', 'text', 'Text  T');
  const sb = ib('shapes', 'Shapes and lines', '', e => openPop(e.currentTarget, buildShapePop, 'right')); sb.id = 'shapeBtn'; sb.dataset.tools = SHAPES.map(s => s[0]).join(','); rail.appendChild(sb);
  tool('pen', 'pen', 'Pen  P'); tool('eraser', 'eraser', 'Eraser  E'); gap();
  const fb = ib('frame', 'Frames', '', e => openPop(e.currentTarget, B.buildFramePop, 'right')); fb.dataset.tool = 'frame'; rail.appendChild(fb);
  rail.appendChild(ib('table', 'Table', '', () => B.insertTable()));
  rail.appendChild(ib('check', 'Checklist', '', () => B.insertChecklist()));
  rail.appendChild(ib('smile', 'Icons and stickers', '', e => openPop(e.currentTarget, B.buildIconPop, 'right', 'iconpop')));
  gap();
  rail.appendChild(ib('upload', 'Add files  I', '', B.pickFiles));

  const act = $('#actions');
  const u = ib('undo', 'Undo  Ctrl Z', '', B.undo); u.id = 'undoBtn';
  const r = ib('redo', 'Redo  Ctrl Y', '', B.redo); r.id = 'redoBtn';
  const f = ib('kebab', 'Board menu', '', e => B.openMenu(e.currentTarget, B.boardMenu(), 'down-right'));
  const pin = ib('pin', 'Always on top', '', () => B.setUI('alwaysOnTop', !S.ui.alwaysOnTop)); pin.id = 'pinBtn';
  const gh = ib('ghost', 'Window transparency', '', e => openPop(e.currentTarget, buildWinOpacity, 'down-right')); gh.id = 'ghostBtn';
  const th = ib('theme', 'Light or dark', '', () => B.setTheme(S.theme === 'dark' ? 'light' : 'dark'));
  const hp = ib('help', 'Shortcuts  Shift /', '', () => B.toggleHelp());
  const lk = ib('lockOpen', 'Lock this board now', '', () => B.lockNow()); lk.id = 'lockNowBtn'; lk.style.display = 'none';
  const live = el('div', 'livebar'); live.id = 'liveBar';
  act.append(live, u, r, vsep(), pin, gh, th, lk, f, hp);

  const z = $('#zoom');
  const zl = el('button', 'ib wide'); zl.id = 'zoomLabel'; zl.type = 'button'; zl.dataset.tip = 'Back to 100%  Ctrl 0';
  zl.addEventListener('click', () => B.zoomCenter(1));
  z.append(ib('minus', 'Zoom out', '', () => B.zoomCenter(S.view.z / 1.25)), zl, ib('plus', 'Zoom in', '', () => B.zoomCenter(S.view.z * 1.25)), ib('fit', 'Fit everything  Shift 1', '', () => B.fitView()));

  const sbar = $('#sidebar'), head = el('div', 'sb-head'), search = el('input', 'sb-search');
  search.id = 'boardSearch'; search.placeholder = 'Search boards'; search.spellcheck = false;
  search.addEventListener('input', B.renderSidebar);
  head.append(search, ib('plus', 'New board', 'small', B.newBoard));
  const list = el('div', 'sb-list'); list.id = 'boardList';
  const foot = el('div', 'sb-foot');
  const link = (icon, text, fn) => { const b = el('button', 'sb-link'); b.innerHTML = svg(icon) + '<span></span>'; b.lastChild.textContent = text; b.addEventListener('click', fn); return b; };
  const dataLink = link('folder', 'Data folder', () => api.boards.reveal(null)); dataLink.classList.add('deskonly');
  foot.append(dataLink, link('gear', 'Preferences', () => B.openPrefs()));
  sbar.append(head, list, foot);

  buildCtx(); buildVideoBar(); buildViewerBar(); buildHelp();
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#menu,#pop,#help,#palette,#actions,#ctx,#tabs,#modal,#tools,#wbar')) B.closePopups(); }, true);
  $('#ctx').addEventListener('mousedown', e => { if (!e.target.closest('input,select')) e.preventDefault(); });
  $('#pop').addEventListener('mousedown', e => { if (!e.target.closest('input,select')) e.preventDefault(); });
}
function buildShapePop(p){
  const g = el('div', 'flygrid c3');
  for (const [t, name, key] of SHAPES){
    const b = ib(t, name + '  ' + key, 'tile' + (S.tool === t ? ' on' : ''), () => { B.closePopups(); B.setTool(t); });
    g.appendChild(b);
  }
  p.appendChild(g);
}
function buildNotePop(p){
  const g = el('div', 'notegrid');
  for (const c of B.NOTE_COLORS){
    const b = el('button', 'nsw' + (S.style.noteColor === c ? ' on' : ''));
    b.style.background = c; b.title = c;
    b.addEventListener('click', () => { S.style.noteColor = c; B.closePopups(); B.setTool('note'); });
    g.appendChild(b);
  }
  p.appendChild(g);
  const st = el('button', 'btn full'); st.innerHTML = svg('dup') + '<span>Stack</span>';
  st.addEventListener('click', () => { B.closePopups(); B.insertStack(); });
  p.appendChild(st);
}
function buildWinOpacity(p){
  p.appendChild(el('div', 'pop-h', 'Window transparency'));
  const row = el('div', 'pop-row'), sl = el('input', 'slider');
  sl.type = 'range'; sl.min = '30'; sl.max = '100'; sl.value = String(Math.round(S.ui.opacity * 100));
  const lab = el('span', 'pop-val', sl.value + '%');
  sl.addEventListener('input', () => { lab.textContent = sl.value + '%'; S.ui.opacity = +sl.value / 100; api.win.opacity(S.ui.opacity); B.refreshUI(); });
  row.append(sl, lab); p.appendChild(row);
  p.appendChild(el('div', 'pop-note', 'Turn on Always on top and lower this to float your references over Blender or Maya.'));
}
B.toggleSidebar = () => { if (!S.solo) B.setUI('sidebar', !S.ui.sidebar); };
const fmtSize = n => !n ? '' : n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(n < 104857600 ? 1 : 0) + ' MB' : (n / 1073741824).toFixed(2) + ' GB';
B.fmtSize = fmtSize;
let dragTab = null;
B.renderTabs = () => {
  const box = $('#tabs');
  if (!box) return;
  box.innerHTML = '';
  for (const id of S.tabs){
    const b = S.boards.find(x => x.id === id);
    if (!b) continue;
    const t = el('div', 'tab' + (S.board && S.board.id === id ? ' on' : ''));
    t.draggable = !S.solo; t.dataset.id = id;
    if (b.locked) t.insertAdjacentHTML('beforeend', '<span class="tab-lock">' + svg('lock') + '</span>');
    t.appendChild(el('span', 'tab-name', b.name));
    if (!S.solo){
      const x = el('button', 'tab-x'); x.innerHTML = svg('close'); x.title = 'Close tab';
      x.addEventListener('click', ev => { ev.stopPropagation(); B.closeTab(id); });
      t.appendChild(x);
    }
    t.addEventListener('click', () => { if (!S.board || S.board.id !== id) B.openBoard(id); });
    t.addEventListener('dragstart', ev => { dragTab = id; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('application/x-bb-tab', id); t.classList.add('dragging'); });
    t.addEventListener('dragend', () => { dragTab = null; t.classList.remove('dragging'); box.querySelectorAll('.drop-l,.drop-r').forEach(n => n.classList.remove('drop-l', 'drop-r')); });
    t.addEventListener('dragover', ev => {
      if (!dragTab || dragTab === id) return;
      ev.preventDefault(); ev.stopPropagation();
      const r = t.getBoundingClientRect(), after = ev.clientX > r.left + r.width / 2;
      t.classList.toggle('drop-r', after); t.classList.toggle('drop-l', !after);
    });
    t.addEventListener('dragleave', () => t.classList.remove('drop-l', 'drop-r'));
    t.addEventListener('drop', ev => {
      if (!dragTab) return;
      ev.preventDefault(); ev.stopPropagation();
      const r = t.getBoundingClientRect(), after = ev.clientX > r.left + r.width / 2, moving = dragTab;
      if (moving === id) return;
      const arr = S.tabs.filter(x => x !== moving);
      arr.splice(arr.indexOf(id) + (after ? 1 : 0), 0, moving);
      S.tabs = arr;
      api.settings.set({ tabs: S.tabs }).catch(() => {});
      B.renderTabs();
    });
    t.addEventListener('contextmenu', ev => { ev.preventDefault(); B.openMenuAt(ev.clientX, ev.clientY, B.boardEntries(b, true)); });
    box.appendChild(t);
  }
};
B.boardEntries = (b, isTab) => [
  { label: 'Open', fn: () => B.openBoard(b.id) },
  { label: 'Open in new window', fn: () => B.openInWindow(b.id) },
  { label: 'Duplicate', fn: () => B.duplicateBoard(b.id) },
  ...(S.web ? [] : [{ label: 'Show in folder', fn: () => api.boards.reveal(b.id) }]),
  '-',
  isTab ? { label: 'Close tab', key: 'Ctrl W', fn: () => B.closeTab(b.id) } : null,
  { label: 'Delete board', danger: true, fn: () => B.deleteBoard(b.id) }
];
B.renderSidebar = () => {
  const list = $('#boardList');
  if (!list) return;
  const q = ($('#boardSearch').value || '').trim().toLowerCase();
  list.innerHTML = '';
  const arr = S.boards.filter(b => !q || b.name.toLowerCase().includes(q));
  if (!arr.length) list.appendChild(el('div', 'sb-empty', q ? 'No board matches' : 'No boards yet'));
  for (const b of arr){
    const row = el('div', 'sb-item' + (S.board && S.board.id === b.id ? ' on' : '')), main = el('div', 'sb-main');
    const nm = el('div', 'sb-name');
    if (b.locked) nm.insertAdjacentHTML('beforeend', svg('lock'));
    nm.appendChild(el('span', '', b.name));
    main.appendChild(nm);
    const d = new Date(b.updated || Date.now());
    const bits = [b.locked && !b.unlocked ? 'Locked' : (b.items || 0) + (b.items === 1 ? ' item' : ' items'), fmtSize(S.sizes[b.id]), d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })].filter(Boolean);
    main.appendChild(el('div', 'sb-meta', bits.join('  ·  ')));
    row.appendChild(main);
    row.appendChild(ib('menu', '', 'small ghost', ev => B.openMenuAt(ev.clientX, ev.clientY, B.boardEntries(b, false))));
    row.addEventListener('click', () => { if (!S.board || S.board.id !== b.id) B.openBoard(b.id); });
    row.addEventListener('contextmenu', ev => { ev.preventDefault(); B.openMenuAt(ev.clientX, ev.clientY, B.boardEntries(b, false)); });
    list.appendChild(row);
  }
};

/* ---------- context toolbar ---------- */
const C = {};
const first = fn => B.selected().find(fn);
B.textSel = () => B.selected().filter(i => B.isTexty(i) || i.t === 'table');
B.applyText = (k, v) => {
  const items = B.textSel();
  items.forEach(i => { if (v === null || v === false || v === undefined) delete i[k]; else i[k] = v; if (i.t === 'text') B.measureText(i); if (i.t === 'table') B.fitTable(i); });
  if (items.length) B.commit();
  B.refocusEditor();
};
B.sizeOf = it => it.t === 'text' ? it.size : it.t === 'table' ? (it.fs || 14) : (it.fs && it.fs !== 'auto' ? +it.fs : B.layout(it).size);
B.setTextSize = n => {
  n = B.clamp(Math.round(n), 6, 800);
  const items = B.textSel();
  items.forEach(i => { if (i.t === 'text'){ i.size = n; B.measureText(i); } else { i.fs = n; if (i.t === 'table') B.fitTable(i); } });
  if (items.length) B.commit();
  B.refocusEditor();
};
function swatches(colors, cur, pick, opts){
  const box = el('div', 'sws' + (opts && opts.cls ? ' ' + opts.cls : ''));
  for (const c of colors){
    const key = typeof c === 'string' ? c : c.k, hex = typeof c === 'string' ? c : (c.hex || null);
    const b = el('button', 'sw' + (key === cur ? ' on' : '') + (!hex ? ' auto' : ''));
    b.type = 'button'; b.title = typeof c === 'string' ? c : c.name;
    if (hex) b.style.background = hex;
    b.addEventListener('click', ev => { ev.stopPropagation(); pick(key); });
    box.appendChild(b);
  }
  return box;
}
B.swatches = swatches;
function colorPop(title, colors, getCur, pick, noneLabel){
  return p => {
    p.appendChild(el('div', 'pop-h', title));
    const render = () => { const old = p.querySelector('.sws'); const sw = swatches(colors, getCur(), k => { pick(k); render(); }, { cls: 'wrap' }); if (old) old.replaceWith(sw); else p.appendChild(sw); };
    render();
    if (noneLabel){ const b = el('button', 'chip', noneLabel); b.style.marginTop = '10px'; b.addEventListener('click', () => { pick(null); render(); }); p.appendChild(b); }
  };
}
function buildCtx(){
  const bar = $('#ctx');
  const add = (key, node) => { C[key] = node; bar.appendChild(node); return node; };
  const dot = el('button', 'ib'); dot.type = 'button'; dot.innerHTML = '<span class="dot"></span>'; dot.dataset.tip = 'Colour';
  dot.addEventListener('click', e => { e.stopPropagation(); const notes = noteCtx(); openPop(dot, colorPop(notes ? 'Note colour' : 'Colour', notes ? B.NOTE_COLORS : B.PALETTE, curColor, B.setColor)); });
  add('color', dot);
  add('fill', ib('rect', 'Fill', '', B.cycleFill));
  add('width', ib('<path d="M4 7h16" stroke-width="1.2"/><path d="M4 12h16" stroke-width="2.6"/><path d="M4 18h16" stroke-width="4.4"/>', 'Line weight', '', e => openPop(e.currentTarget, p => {
    p.appendChild(el('div', 'pop-h', 'Line weight'));
    const row = el('div', 'pop-row');
    for (const v of [1, 2, 3, 5, 8, 14]){ const b = el('button', 'chip' + (curSW() === v ? ' on' : ''), String(v)); b.addEventListener('click', () => { B.setSW(v); B.closePopups(); }); row.appendChild(b); }
    p.appendChild(row);
  })));
  add('dash', ib('<path d="M4 12h4M11 12h2M16 12h4"/>', 'Dashes', '', B.cycleDash));
  add('arrow', ib('arrow', 'Arrowheads', '', e => openPop(e.currentTarget, p => {
    p.appendChild(el('div', 'pop-h', 'Arrowheads'));
    const row = el('div', 'pop-row');
    for (const [k, label] of [['a1', 'Start'], ['a2', 'End']]){
      const cur = () => { const l = first(B.isLine); return l ? !!l[k] : !!S.style[k]; };
      const b = el('button', 'chip' + (cur() ? ' on' : ''), label);
      b.addEventListener('click', () => { const v = !cur(); S.style[k] = v; const s = B.selected().filter(B.isLine); s.forEach(i => i[k] = v); if (s.length) B.commit(); b.classList.toggle('on', v); });
      row.appendChild(b);
    }
    p.appendChild(row);
  })));
  add('s1', vsep());
  const font = el('select', 'inp font'); font.id = 'fontSel'; font.title = 'Font';
  font.addEventListener('change', () => B.applyText('font', font.value || null));
  add('font', font);
  const size = el('input', 'inp size'); size.id = 'sizeInp'; size.type = 'text'; size.inputMode = 'numeric'; size.title = 'Text size. Type a number and press Enter.';
  const applySize = () => { const n = parseFloat(size.value); if (n > 0) B.setTextSize(n); else B.refreshUI(); };
  size.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter'){ e.preventDefault(); applySize(); } else if (e.key === 'Escape'){ B.refreshUI(); B.refocusEditor(); } else if (e.key === 'ArrowUp'){ e.preventDefault(); B.setTextSize((parseFloat(size.value) || 14) + 1); size.focus(); } else if (e.key === 'ArrowDown'){ e.preventDefault(); B.setTextSize((parseFloat(size.value) || 14) - 1); size.focus(); } });
  size.addEventListener('change', applySize);
  size.addEventListener('focus', () => size.select());
  add('size', size);
  const tog = (key, icon, tip, prop) => add(key, ib(icon, tip, '', () => { const it = B.textSel()[0]; B.applyText(prop, !(it && it[prop])); }));
  tog('bold', 'bold', 'Bold', 'bold'); tog('italic', 'italic', 'Italic', 'italic'); tog('under', 'under', 'Underline', 'underline'); tog('strike', 'strike', 'Strikethrough', 'strike');
  add('align', ib('alignL', 'Alignment', '', () => { const it = B.textSel()[0]; if (!it) return; const o = ['left', 'center', 'right'], n = o[(o.indexOf(B.alignOf(it)) + 1) % 3]; B.applyText('align', n); }));
  add('list', ib('list', 'List: bullets, numbers, checklist', '', () => { const it = B.textSel().find(B.isTexty); if (!it) return; const o = [undefined, 'bullet', 'number', 'check'], n = o[(o.indexOf(it.list) + 1) % 4]; B.textSel().filter(B.isTexty).forEach(i => { if (n) i.list = n; else delete i.list; if (i.t === 'text') B.measureText(i); }); B.commit(); B.refocusEditor(); }));
  add('link', ib('link', 'Link', '', B.editLink));
  add('tcolor', ib('textColor', 'Text colour', '', e => openPop(e.currentTarget, colorPop('Text colour', B.PALETTE.filter(p => p.hex), () => { const it = B.textSel()[0]; return it && it.tcolor; }, k => B.applyText('tcolor', k), 'Default'))));
  add('hl', ib('marker', 'Highlighter', '', e => openPop(e.currentTarget, colorPop('Highlighter', B.HL_COLORS, () => { const it = B.textSel()[0]; return it && it.hl; }, k => B.applyText('hl', k), 'None'))));
  add('s2', vsep());
  add('crop', ib('crop', 'Crop', '', () => B.startCrop(first(i => i.t === 'image'))));
  add('mask', ib('mask', 'Shape and corners', '', e => openPop(e.currentTarget, buildMaskPop)));
  add('shadow', ib('shadow', 'Soft shadow', '', () => picToggle('shadow')));
  add('outline', ib('outline', 'Outline', '', () => picToggle('outline')));
  add('flipH', ib('flipH', 'Flip horizontal', '', () => B.flip('x')));
  add('flipV', ib('flipV', 'Flip vertical', '', () => B.flip('y')));
  add('gray', ib('gray', 'Black and white', '', () => picToggle('gray')));
  add('play', ib('play', 'Play video  Enter', '', () => { const v = first(i => i.t === 'video'); if (v) B.playVideo(v); }));
  add('open', ib('external', 'Open viewer  Enter', '', () => { const v = first(i => i.t === 'doc' || i.t === 'model'); if (v) B.openViewer(v); }));
  add('pages', ib('doc', 'Place all pages on the board', '', () => { const v = first(i => i.t === 'doc'); if (v) B.pagesToBoard(v); }));
  add('rowAdd', ib('rowAdd', 'Add row', '', () => tableAdd('rowBelow')));
  add('colAdd', ib('colAdd', 'Add column', '', () => tableAdd('colRight')));
  add('frameBg', ib('<rect x="4" y="4" width="16" height="16" rx="2" fill="currentColor" fill-opacity=".25"/>', 'Frame colour', '', e => openPop(e.currentTarget, colorPop('Frame colour', ['#ffffff', '#f3f3f1', '#fdf6e3', '#e7f0ff', '#e6f4ea', '#fbe9ef', '#2c2d30', '#111827'], () => { const f = first(i => i.t === 'frame'); return f && (f.bg || '#ffffff'); }, k => { B.selected().filter(i => i.t === 'frame').forEach(i => i.bg = k); B.commit(); }))));
  add('cropDone', (() => { const b = el('button', 'btn accent', 'Apply crop'); b.addEventListener('click', B.applyCrop); return b; })());
  add('cropReset', (() => { const b = el('button', 'btn', 'Reset'); b.addEventListener('click', B.resetCrop); return b; })());
  add('cropCancel', (() => { const b = el('button', 'btn', 'Cancel'); b.addEventListener('click', B.cancelCrop); return b; })());
  add('s3', vsep());
  add('opa', ib('opacity', 'Transparency', '', e => openPop(e.currentTarget, p => {
    p.appendChild(el('div', 'pop-h', 'Transparency'));
    const sel = B.selected(), cur = sel.length ? Math.round((sel[0].op === undefined ? 1 : sel[0].op) * 100) : 100;
    const row = el('div', 'pop-row'), sl = el('input', 'slider');
    sl.type = 'range'; sl.min = '10'; sl.max = '100'; sl.value = String(cur);
    const lab = el('span', 'pop-val', cur + '%');
    sl.addEventListener('input', () => { lab.textContent = sl.value + '%'; B.selected().forEach(i => { if (+sl.value >= 100) delete i.op; else i.op = +sl.value / 100; }); B.draw(); });
    sl.addEventListener('change', () => B.commit());
    row.append(sl, lab); p.appendChild(row);
  })));
  add('lock', ib('lock', 'Lock  Ctrl L', '', () => B.lockSel(true)));
  add('del', ib('trash', 'Delete', '', B.deleteSel));
  add('more', ib('menu', 'More', '', e => B.openMenu(e.currentTarget, moreMenu(), 'up')));
}
const noteCtx = () => { const sel = B.selected().filter(i => i.color !== undefined || i.t === 'note'); return sel.length ? sel.every(i => i.t === 'note') : S.tool === 'note'; };
const curColor = () => { const f = first(i => i.color !== undefined); return f ? f.color : (S.tool === 'note' ? S.style.noteColor : S.style.color); };
const curSW = () => { const f = first(i => i.sw !== undefined); return f ? f.sw : S.style.sw; };
function picToggle(k){
  const sel = B.selected().filter(B.isPic);
  if (!sel.length) return;
  const v = !sel[0][k];
  sel.forEach(i => { if (v) i[k] = true; else delete i[k]; });
  B.commit();
}
function tableAdd(op){ const t = first(i => i.t === 'table'); if (!t) return; B.tableOp(t, op, t.rows - 1, t.cols - 1); B.commit(); }
function buildMaskPop(p){
  p.appendChild(el('div', 'pop-h', 'Picture shape'));
  const row = el('div', 'pop-row');
  const cur = () => { const i = first(B.isPic); return i ? (i.mask || 'rect') : 'rect'; };
  for (const [k, icon] of [['rect', 'rect'], ['ellipse', 'ellipse'], ['diamond', 'diamond'], ['triangle', 'triangle']]){
    const b = ib(icon, '', 'tile' + (cur() === k ? ' on' : ''), () => { B.selected().filter(B.isPic).forEach(i => { if (k === 'rect') delete i.mask; else i.mask = k; }); B.commit(); [...row.children].forEach(c => c.classList.remove('on')); b.classList.add('on'); });
    row.appendChild(b);
  }
  p.appendChild(row);
  p.appendChild(el('div', 'pop-h2', 'Rounded corners'));
  const r2 = el('div', 'pop-row'), sl = el('input', 'slider'), it = first(B.isPic);
  const maxR = it ? Math.min(it.w, it.h) / 2 : 100;
  sl.type = 'range'; sl.min = '0'; sl.max = '100'; sl.value = String(it && it.radius ? Math.round(it.radius / maxR * 100) : 0);
  sl.addEventListener('input', () => { B.selected().filter(B.isPic).forEach(i => { const r = Math.min(i.w, i.h) / 2 * (+sl.value / 100); if (r > 0.5) i.radius = r; else delete i.radius; }); B.draw(); });
  sl.addEventListener('change', () => B.commit());
  r2.appendChild(sl); p.appendChild(r2);
  p.appendChild(el('div', 'pop-h2', 'Outline colour'));
  p.appendChild(swatches(B.PALETTE, it && (it.oc || 'ink'), k => { B.selected().filter(B.isPic).forEach(i => { i.outline = true; i.oc = k; }); B.commit(); }, { cls: 'wrap' }));
}
function moreMenu(){
  const sel = B.selected(), n = sel.filter(B.selectable).length, one = sel.length === 1 ? sel[0] : null;
  return [
    { label: 'Duplicate', key: 'Ctrl D', fn: () => B.duplicateSel(24, 24, true) },
    { label: 'Copy style', key: 'Ctrl Alt C', fn: () => { if (B.copyStyle()) B.toast('Style copied'); } },
    { label: 'Paste style', key: 'Ctrl Alt V', disabled: !B.hasStyle(), fn: B.pasteStyle },
    { label: 'Copy as image', key: 'Ctrl Shift C', fn: B.copyAsImage },
    '-',
    { label: 'Bring to front', key: 'Shift ]', fn: B.toFront },
    { label: 'Send to back', key: 'Shift [', fn: B.toBack },
    '-',
    n > 1 || sel.some(i => i.g) ? { label: sel.some(i => i.g) ? 'Ungroup' : 'Group', key: 'Ctrl G', fn: () => { if (sel.some(i => i.g)){ if (B.ungroupSel()) B.commit(); } else if (B.groupSel()) B.commit(); } } : null,
    n > 1 ? { label: 'Align left', fn: () => B.align('left') } : null,
    n > 1 ? { label: 'Align centre', fn: () => B.align('cx') } : null,
    n > 1 ? { label: 'Align right', fn: () => B.align('right') } : null,
    n > 1 ? { label: 'Align top', fn: () => B.align('top') } : null,
    n > 1 ? { label: 'Align middle', fn: () => B.align('cy') } : null,
    n > 1 ? { label: 'Align bottom', fn: () => B.align('bottom') } : null,
    n > 2 ? { label: 'Space evenly across', fn: () => B.distribute('x') } : null,
    n > 2 ? { label: 'Space evenly down', fn: () => B.distribute('y') } : null,
    n > 1 ? { label: 'Tidy into a grid', fn: B.tidyGrid } : null,
    '-',
    sel.some(B.hasText) ? { label: 'Fit text size automatically', fn: () => { sel.filter(B.hasText).forEach(i => i.fs = 'auto'); B.commit(); } } : null,
    one && B.isPic(one) && one.nw ? { label: 'Original size', fn: B.resetSize } : null,
    one && one.file ? { label: 'Show file in folder', fn: () => api.media.showItem(S.board.id, one.file) } : null,
    one && one.t === 'frame' ? { label: 'Rename frame', fn: () => B.renameFrame(one) } : null,
    one && one.t === 'frame' ? { label: 'Export frame as PNG', fn: () => B.exportFrame(one) } : null
  ];
}
B.editLink = async () => {
  const items = B.selected();
  if (!items.length) return;
  const v = await B.dialog({ title: 'Link', text: 'Hold Ctrl and click the item to open its link.', fields: [{ id: 'url', label: 'Web address', value: items[0].link || 'https://' }], extra: items[0].link ? [{ label: 'Remove link', value: { url: '' } }] : [] });
  if (!v) return;
  const url = v.url.trim();
  items.forEach(i => { if (url && url !== 'https://') i.link = /^[a-z]+:/i.test(url) ? url : 'https://' + url; else delete i.link; });
  B.commit();
};
B.renameFrame = async it => { const v = await B.prompt('Frame name', it.name || 'Frame', 'Name'); if (v === null) return; it.name = v.trim() || 'Frame'; B.commit(); };

/* ---------- video and viewer bars ---------- */
function buildVideoBar(){
  const bar = $('#vbar');
  const play = ib('play', 'Play or pause', '', () => { const v = B.videoEl; if (v.paused) v.play().catch(() => {}); else v.pause(); }); play.id = 'vPlay';
  const prev = ib('prev', 'Previous frame', '', () => { B.videoEl.pause(); B.videoEl.currentTime = Math.max(0, B.videoEl.currentTime - 1 / 25); });
  const next = ib('next', 'Next frame', '', () => { B.videoEl.pause(); B.videoEl.currentTime = Math.min(B.videoEl.duration || 0, B.videoEl.currentTime + 1 / 25); });
  const seek = el('input', 'slider seek'); seek.id = 'vSeek'; seek.type = 'range'; seek.min = '0'; seek.max = '1000'; seek.value = '0';
  seek.addEventListener('input', () => { const v = B.videoEl; if (v.duration) v.currentTime = (+seek.value / 1000) * v.duration; });
  const time = el('span', 'vtime', '0:00'); time.id = 'vTime';
  const rate = el('button', 'chip', '1x'); rate.id = 'vRate';
  rate.addEventListener('click', () => { const steps = [0.25, 0.5, 1, 1.5, 2], v = B.videoEl, n = steps[(steps.indexOf(v.playbackRate) + 1) % steps.length] || 1; v.playbackRate = n; if (B.playing) B.playing.it.rate = n; rate.textContent = n + 'x'; });
  const grab = el('button', 'btn accent'); grab.innerHTML = svg('camera') + '<span>Grab frame</span>'; grab.addEventListener('click', B.grabFrame);
  bar.append(play, prev, next, seek, time, rate, grab, ib('close', 'Close  Esc', '', B.stopVideo));
}
const fmt = t => { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
B.updateVideoBar = () => {
  const bar = $('#vbar');
  if (!B.playing){ bar.hidden = true; return; }
  bar.hidden = false;
  const v = B.videoEl;
  $('#vPlay').innerHTML = svg(v.paused ? 'play' : 'pause');
  $('#vTime').textContent = fmt(v.currentTime) + ' / ' + fmt(v.duration);
  const s = $('#vSeek');
  if (document.activeElement !== s && v.duration) s.value = String(Math.round(v.currentTime / v.duration * 1000));
  $('#vRate').textContent = (v.playbackRate || 1) + 'x';
};
const W = {};
function buildViewerBar(){
  const bar = $('#wbar');
  const add = (k, n) => { W[k] = n; bar.appendChild(n); return n; };
  add('prev', ib('prev', 'Previous page', '', () => B.viewing.go(B.viewing.page - 1)));
  add('page', el('span', 'vtime', ''));
  add('next', ib('next', 'Next page', '', () => B.viewing.go(B.viewing.page + 1)));
  add('cover', (() => { const b = el('button', 'btn', 'Show this page on the board'); b.addEventListener('click', B.docSetCover); return b; })());
  add('all', (() => { const b = el('button', 'btn', 'Place all pages'); b.addEventListener('click', () => B.pagesToBoard(B.viewing.it)); return b; })());
  add('wire', ib('wire', 'Wireframe', '', () => B.modelSet('wire', !B.viewing.it.vw)));
  add('flat', ib('cube', 'Flat shading', '', () => B.modelSet('flat', !B.viewing.it.vf)));
  add('grid', ib('grid', 'Grid', '', () => B.modelSet('grid', B.viewing.it.vg === false)));
  add('bg', swatches(['#2b2c30', '#6b6f76', '#c9ccd1', '#ffffff'], null, k => B.modelSet('bg', k)));
  add('reset', ib('reset', 'Reset view', '', () => B.viewing.viewer && B.viewing.viewer.resetView()));
  add('shot', (() => { const b = el('button', 'btn accent'); b.innerHTML = svg('camera') + '<span>Screenshot</span>'; b.addEventListener('click', B.modelShot); return b; })());
  add('stats', el('span', 'vtime', ''));
  add('close', ib('close', 'Close  Esc', '', B.closeViewer));
}
const num = v => { const a = Math.abs(v); return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : v.toFixed(2); };
B.updateViewerBar = () => {
  const bar = $('#wbar'), v = B.viewing;
  if (!v){ bar.hidden = true; return; }
  bar.hidden = false;
  const doc = v.kind === 'doc';
  for (const k of ['prev', 'page', 'next', 'cover', 'all']) W[k].hidden = !doc;
  for (const k of ['wire', 'flat', 'grid', 'bg', 'reset', 'shot', 'stats']) W[k].hidden = doc;
  if (doc) W.page.textContent = (v.page + 1) + ' / ' + (v.it.pages || 1);
  else {
    const it = v.it;
    W.wire.classList.toggle('on', !!it.vw); W.flat.classList.toggle('on', !!it.vf); W.grid.classList.toggle('on', it.vg !== false);
    [...W.bg.children].forEach(b => b.classList.toggle('on', b.title === (it.vbg || '#2b2c30')));
    const st = v.stats || (it.tris ? { tris: it.tris, size: { x: it.dims[0], y: it.dims[1], z: it.dims[2] } } : null);
    W.stats.textContent = st ? `${st.tris.toLocaleString('en-US')} triangles   ${num(st.size.x)} × ${num(st.size.y)} × ${num(st.size.z)}` : 'Loading model';
  }
};

/* ---------- help ---------- */
const KEYS = [
  ['Pan the canvas', 'Space + drag'], ['Zoom', 'Mouse wheel'], ['Fit everything', 'Shift 1'], ['Zoom to 100%', 'Ctrl 0'],
  ['Find any command', 'Ctrl K'], ['Undo, redo', 'Ctrl Z, Ctrl Y'], ['Copy, paste', 'Ctrl C, Ctrl V'], ['Duplicate', 'Ctrl D or Alt + drag'],
  ['Copy as image', 'Ctrl Shift C'], ['Copy style, paste style', 'Ctrl Alt C, Ctrl Alt V'], ['Select all', 'Ctrl A'],
  ['Group, ungroup', 'Ctrl G, Ctrl Shift G'], ['Lock, unlock all', 'Ctrl L, Ctrl Shift L'], ['Delete', 'Delete'],
  ['Forward, backward', '], ['], ['To front, to back', 'Shift ], Shift ['], ['Edit text', 'Double click or Enter'], ['Finish editing', 'Esc'],
  ['Next table cell', 'Tab'], ['New board, close tab', 'Ctrl T, Ctrl W'], ['Sidebar', 'Ctrl B'], ['Rulers, minimap', 'U, M'],
  ['Add a guide', 'Drag from a ruler'], ['Remove a guide', 'Drag it back to the ruler'], ['Add files', 'I'],
  ['Save board file', 'Ctrl S'], ['Export PNG, print', 'Ctrl E, Ctrl P'], ['Keep proportions', 'Shift + drag'], ['Move without snapping', 'Ctrl + drag'],
  ['Open a link', 'Ctrl + click']
];
function buildHelp(){
  const h = $('#help');
  h.appendChild(el('h2', '', 'Keyboard shortcuts'));
  const dl = el('dl');
  for (const [a, b] of KEYS){ dl.appendChild(el('dt', '', a)); dl.appendChild(el('dd', '', b)); }
  h.appendChild(dl);
  const p = el('p', '', ''); p.id = 'helpFoot';
  h.appendChild(p);
}
B.toggleHelp = () => {
  const h = $('#help'), was = h.hidden;
  B.closePopups();
  if (was){ h.hidden = false; $('#helpFoot').textContent = 'Everything saves by itself into your data folder. Screenshot to board from anywhere: ' + (B.hotkey || 'not set') + '.'; }
};

/* ---------- command palette ---------- */
function commands(){
  const sel = B.selected().length, c = [];
  const add = (label, hint, fn, on) => c.push({ label, hint, fn, on });
  add('New board', 'Ctrl T', B.newBoard);
  add('Add files', 'I', B.pickFiles);
  add('Insert table', '', () => B.insertTable());
  add('Insert checklist', '', () => B.insertChecklist());
  add('Take a screenshot', B.hotkey || '', () => api.snip.start());
  for (const t of B.TEMPLATES) add('Template: ' + t.name, '', () => B.applyTemplate(t.id));
  add('Export as PNG', 'Ctrl E', () => B.exportImage('png'));
  add('Export as JPEG', '', () => B.exportImage('jpg'));
  add('Export as PDF', '', () => B.exportPDF());
  add('Print', 'Ctrl P', () => B.printBoard());
  add('Copy as image', 'Ctrl Shift C', B.copyAsImage);
  add('Save board file', 'Ctrl S', B.exportBoardFile);
  add('Open board file', '', B.openBoardFile);
  add('Board colour', '', () => B.openBoardColor());
  add('Version history', '', () => B.openHistory());
  if (!S.web) add('Lock board with a password', '', () => B.passwordFlow());
  add('Open this board in a new window', '', () => B.openInWindow(S.board.id));
  add('Preferences', '', () => B.openPrefs());
  if (!S.web) add('Open data folder', '', () => api.boards.reveal(null));
  add('Move unused files aside', '', B.cleanupMedia);
  add('Clear all guides', '', () => { S.guides = []; B.scheduleSave(); B.draw(); });
  add('Always on top', '', () => B.setUI('alwaysOnTop', !S.ui.alwaysOnTop), S.ui.alwaysOnTop);
  add('Rulers and guides', 'U', () => B.setUI('ruler', !S.ui.ruler), S.ui.ruler);
  add('Minimap', 'M', () => B.setUI('minimap', !S.ui.minimap), S.ui.minimap);
  add('Snapping', '', () => B.setUI('snap', !S.ui.snap), S.ui.snap);
  add('Sidebar', 'Ctrl B', B.toggleSidebar, S.ui.sidebar);
  add('Light or dark theme', '', () => B.setTheme(S.theme === 'dark' ? 'light' : 'dark'));
  add('Fit everything', 'Shift 1', () => B.fitView());
  add('Select all', 'Ctrl A', B.selectAll);
  add('Unlock everything', 'Ctrl Shift L', B.unlockAll);
  add('Keyboard shortcuts', 'Shift /', B.toggleHelp);
  if (sel){
    add('Group', 'Ctrl G', () => { if (B.groupSel()) B.commit(); });
    add('Ungroup', 'Ctrl Shift G', () => { if (B.ungroupSel()) B.commit(); });
    add('Lock', 'Ctrl L', () => B.lockSel(true));
    add('Duplicate', 'Ctrl D', () => B.duplicateSel(24, 24, true));
    add('Tidy into a grid', '', B.tidyGrid);
  }
  for (const b of S.boards.slice(0, 60)) add('Board: ' + b.name, '', () => B.openBoard(b.id));
  return c;
}
let palItems = [], palIdx = 0;
B.openPalette = () => { const p = $('#palette'); B.closePopups(); p.hidden = false; const inp = $('#paletteInput'); inp.value = ''; renderPalette(''); inp.focus(); };
function renderPalette(q){
  const list = $('#paletteList');
  list.innerHTML = '';
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  palItems = commands().filter(c => words.every(w => c.label.toLowerCase().includes(w))).slice(0, 80);
  palIdx = 0;
  palItems.forEach((c, i) => {
    const b = el('button', 'pal-item' + (i === 0 ? ' on' : ''));
    b.type = 'button';
    b.appendChild(el('span', 'pal-label', c.label));
    if (c.on) b.appendChild(el('span', 'pal-on', 'On'));
    if (c.hint) b.appendChild(el('span', 'mkey', c.hint));
    b.addEventListener('click', () => { B.closePopups(); c.fn(); });
    b.addEventListener('pointermove', () => { if (palIdx !== i){ palIdx = i; syncPal(); } });
    list.appendChild(b);
  });
  if (!palItems.length) list.appendChild(el('div', 'sb-empty', 'Nothing matches'));
}
function syncPal(){ const list = $('#paletteList'); [...list.children].forEach((c, i) => c.classList.toggle('on', i === palIdx)); const n = list.children[palIdx]; if (n && n.scrollIntoView) n.scrollIntoView({ block: 'nearest' }); }
function initPalette(){
  const inp = $('#paletteInput');
  inp.addEventListener('input', () => renderPalette(inp.value));
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown'){ e.preventDefault(); palIdx = Math.min(palItems.length - 1, palIdx + 1); syncPal(); }
    else if (e.key === 'ArrowUp'){ e.preventDefault(); palIdx = Math.max(0, palIdx - 1); syncPal(); }
    else if (e.key === 'Enter'){ e.preventDefault(); const c = palItems[palIdx]; if (c){ B.closePopups(); c.fn(); } }
    else if (e.key === 'Escape'){ e.preventDefault(); B.closePopups(); }
    e.stopPropagation();
  });
  $('#palette').addEventListener('pointerdown', e => { if (e.target.id === 'palette') B.closePopups(); });
}

/* ---------- context menu ---------- */
B.openContextMenu = (s, w) => {
  const hitAny = B.hitTop(w.x, w.y, true);
  if (hitAny && !hitAny.locked && !S.sel.has(hitAny.id)){ B.selectItem(hitAny, false); B.refreshUI(); B.draw(); }
  if (!hitAny && S.sel.size){ S.sel.clear(); B.refreshUI(); B.draw(); }
  const sel = B.selected(), e = [];
  if (hitAny && hitAny.locked && !sel.length){
    e.push({ label: 'Unlock', fn: () => { delete hitAny.locked; B.commit(); } }, { label: 'Unlock everything', fn: B.unlockAll });
  } else if (sel.length){
    const one = sel.length === 1 ? sel[0] : null;
    if (one && one.t === 'table'){
      const c = B.cellAt(one, w.x, w.y) || { r: one.rows - 1, c: one.cols - 1 };
      const op = (label, name) => ({ label, fn: () => { B.tableOp(one, name, c.r, c.c); B.commit(); } });
      e.push({ label: 'Edit cell', fn: () => B.startEdit(one, false, c) }, op('Insert row above', 'rowAbove'), op('Insert row below', 'rowBelow'), op('Insert column left', 'colLeft'), op('Insert column right', 'colRight'),
        { ...op('Delete row', 'delRow'), disabled: one.rows < 2 }, { ...op('Delete column', 'delCol'), disabled: one.cols < 2 },
        { label: 'Header row', check: one.header !== false, fn: () => { one.header = one.header === false; B.fitTable(one); B.commit(); } }, '-');
    }
    if (one && B.isTexty(one)) e.push({ label: 'Edit text', key: 'Enter', fn: () => B.startEdit(one, false) });
    if (one && one.t === 'video') e.push({ label: 'Play video', key: 'Enter', fn: () => B.playVideo(one) });
    if (one && (one.t === 'doc' || one.t === 'model')) e.push({ label: one.t === 'doc' ? 'Open document' : 'Open 3D viewer', key: 'Enter', fn: () => B.openViewer(one) });
    if (one && one.t === 'doc') e.push({ label: 'Place all pages on the board', fn: () => B.pagesToBoard(one) });
    if (one && one.t === 'image') e.push({ label: 'Crop', fn: () => B.startCrop(one) });
    if (one && one.link) e.push({ label: 'Open link', key: 'Ctrl click', fn: () => api.shell.open(one.link) });
    e.push({ label: 'Copy', key: 'Ctrl C', fn: () => document.execCommand('copy') }, { label: 'Lock', key: 'Ctrl L', fn: () => B.lockSel(true) }, '-', ...moreMenu(), '-', { label: 'Delete', key: 'Delete', danger: true, fn: B.deleteSel });
  } else {
    e.push({ label: 'Paste', key: 'Ctrl V', fn: () => document.execCommand('paste') },
      { label: 'Add files', key: 'I', fn: B.pickFiles },
      { label: 'Sticky note here', key: 'N', fn: () => { const it = { id: B.uid(), t:'note', x: w.x - 100, y: w.y - 100, w: 200, h: 200, text: '', color: S.style.noteColor }; S.items.push(it); B.setTool('select'); B.startEdit(it, true); } },
      { label: 'Table here', fn: () => B.insertTable(w) }, { label: 'Checklist here', fn: () => B.insertChecklist(w) }, '-',
      { label: 'Select all', key: 'Ctrl A', fn: B.selectAll }, { label: 'Fit everything', key: 'Shift 1', fn: () => B.fitView() }, { label: 'Unlock everything', key: 'Ctrl Shift L', fn: B.unlockAll }, '-',
      { label: 'Board colour', fn: () => B.openBoardColor() },
      { label: 'Rulers and guides', key: 'U', check: S.ui.ruler, fn: () => B.setUI('ruler', !S.ui.ruler) },
      S.guides.length ? { label: 'Clear all guides', fn: () => { S.guides = []; B.scheduleSave(); B.draw(); } } : null,
      { label: 'Minimap', key: 'M', check: S.ui.minimap, fn: () => B.setUI('minimap', !S.ui.minimap) },
      { label: 'Snapping', check: S.ui.snap, fn: () => B.setUI('snap', !S.ui.snap) });
  }
  B.openMenuAt(s.x, s.y, e);
};

/* ---------- actions ---------- */
B.setColor = k => {
  const sel = B.selected().filter(i => i.color !== undefined || i.t === 'note');
  if (noteCtx()) S.style.noteColor = k; else S.style.color = k;
  if (sel.length){ sel.forEach(i => i.color = k); B.commit(); } else B.refreshUI();
  B.refocusEditor();
};
B.cycleFill = () => { const sel = B.selected().filter(B.isShape), v = ((sel.length ? sel[0].fill : S.style.fill) + 1) % 3; S.style.fill = v; if (sel.length){ sel.forEach(i => i.fill = v); B.commit(); } else B.refreshUI(); };
B.cycleDash = () => { const sel = B.selected().filter(i => B.isShape(i) || B.isLine(i)), v = ((sel.length ? (sel[0].dash || 0) : S.style.dash) + 1) % 3; S.style.dash = v; if (sel.length){ sel.forEach(i => i.dash = v); B.commit(); } else B.refreshUI(); };
B.setSW = v => { S.style.sw = v; const sel = B.selected().filter(B.hasStroke); if (sel.length){ sel.forEach(i => i.sw = v); B.commit(); } else B.refreshUI(); };
B.flip = axis => { const sel = B.selected().filter(B.isPic); if (!sel.length) return; sel.forEach(i => { if (axis === 'x') i.flipX = !i.flipX; else i.flipY = !i.flipY; }); B.commit(); };
B.resetSize = () => { const sel = B.selected().filter(i => B.isPic(i) && i.nw); sel.forEach(i => { const c = i.crop || { l: 0, t: 0, r: 1, b: 1 }, cx = i.x + i.w / 2, cy = i.y + i.h / 2; i.w = i.nw * (c.r - c.l); i.h = i.nh * (c.b - c.t); i.x = cx - i.w / 2; i.y = cy - i.h / 2; }); if (sel.length) B.commit(); };
B.setTool = t => {
  if (B.editing) B.finishEdit();
  if (B.crop) B.applyCrop();
  S.tool = t;
  if (SHAPES.some(s => s[0] === t)) lastShape = t;
  if (t !== 'select' && t !== 'hand') S.sel.clear();
  B.setCursor(); B.refreshUI(); B.draw();
};
B.setTheme = t => { S.theme = t; document.documentElement.dataset.theme = t; api.settings.set({ theme: t }).catch(() => {}); B.refreshUI(); B.draw(); };
B.setUI = (k, v) => {
  S.ui[k] = v;
  if (k === 'alwaysOnTop') api.win.alwaysOnTop(v).catch(() => {}); else api.settings.set({ [k]: v }).catch(() => {});
  B.refreshUI(); B.draw();
};
B.fonts = ['Segoe UI', 'Arial', 'Calibri', 'Georgia', 'Times New Roman', 'Courier New', 'Consolas', 'Verdana', 'Tahoma', 'Impact', 'Comic Sans MS', 'Nirmala UI', 'Hind Siliguri', 'Noto Sans Bengali', 'SolaimanLipi', 'Kalpurush', 'Siyam Rupali'];
B.loadFonts = async () => {
  try {
    if (window.queryLocalFonts){
      const all = await window.queryLocalFonts();
      const fam = [...new Set(all.map(f => f.family))].sort((a, b) => a.localeCompare(b));
      if (fam.length > 8) B.fonts = fam;
    }
  } catch (e){}
  B.fillFonts();
};
B.fillFonts = () => {
  const sel = $('#fontSel');
  if (!sel) return;
  sel.innerHTML = '';
  const d = el('option', '', 'Default font'); d.value = ''; sel.appendChild(d);
  for (const f of B.fonts){ const o = el('option', '', f); o.value = f; o.style.fontFamily = `"${f}"`; sel.appendChild(o); }
};

/* ---------- refresh ---------- */
const FILL_SVG = v => v === 0 ? svg('rect') : `<svg viewBox="0 0 24 24"><rect x="3.5" y="5.5" width="17" height="13" rx="1.5" fill="currentColor" fill-opacity="${v === 1 ? '.3' : '1'}"/></svg>`;
B.refreshUI = () => {
  document.querySelectorAll('#tools .ib').forEach(b => {
    const on = b.dataset.tool === S.tool || (b.dataset.tools && b.dataset.tools.split(',').includes(S.tool));
    b.classList.toggle('on', !!on);
  });
  const sb = $('#shapeBtn');
  if (sb) sb.innerHTML = svg(SHAPES.some(s => s[0] === S.tool) ? S.tool : 'shapes');
  const ub = $('#undoBtn'), rb = $('#redoBtn');
  if (ub) ub.disabled = !B.canUndo();
  if (rb) rb.disabled = !B.canRedo();
  const lkb = $('#lockNowBtn'); if (lkb) lkb.style.display = S.board && S.board.locked ? '' : 'none';
  $('#pinBtn').classList.toggle('on', !!S.ui.alwaysOnTop);
  $('#ghostBtn').classList.toggle('on', S.ui.opacity < 1);
  document.body.classList.toggle('no-sidebar', !S.ui.sidebar || S.solo);
  document.body.classList.toggle('no-ruler', !S.ui.ruler);
  const empty = $('#empty');
  if (empty) empty.hidden = S.items.length > 0 || !!B.editing || !S.board;
  B.updateVideoBar(); B.updateViewerBar();

  const sel = B.selected(), bar = $('#ctx');
  const TOOLS_WITH_STYLE = ['note', 'text', 'rect', 'ellipse', 'diamond', 'triangle', 'arrow', 'line', 'pen'];
  const ts = sel.length ? [...new Set(sel.map(i => i.t))] : (TOOLS_WITH_STYLE.includes(S.tool) ? [S.tool] : []);
  if (!ts.length){ bar.hidden = true; return; }
  bar.hidden = false;
  const has = (...t) => ts.some(x => t.includes(x));
  const cropping = !!B.crop, live = sel.length > 0;
  const shapes = has('rect', 'ellipse', 'diamond', 'triangle'), lines = has('line', 'arrow'), strokes = shapes || lines || has('pen');
  const texty = live && (has('note', 'text', 'table') || shapes), pics = live && has('image', 'video');
  const colorable = has('note', 'text', 'icon', 'pen') || shapes || lines;
  const show = (k, v) => { C[k].hidden = cropping ? !['cropDone', 'cropReset', 'cropCancel'].includes(k) : !v; };
  show('color', colorable); show('fill', shapes); show('width', strokes); show('dash', shapes || lines); show('arrow', lines);
  show('font', texty); show('size', texty); show('bold', texty); show('italic', texty); show('under', texty); show('strike', texty);
  show('align', texty && !has('table')); show('list', live && (has('note', 'text') || shapes)); show('link', live); show('tcolor', texty); show('hl', live && (has('note', 'text') || shapes));
  show('crop', live && sel.length === 1 && has('image')); show('mask', pics); show('shadow', pics); show('outline', pics); show('flipH', pics); show('flipV', pics); show('gray', pics);
  show('play', live && sel.length === 1 && has('video')); show('open', live && sel.length === 1 && has('doc', 'model')); show('pages', live && sel.length === 1 && has('doc'));
  show('rowAdd', live && sel.length === 1 && has('table')); show('colAdd', live && sel.length === 1 && has('table')); show('frameBg', live && has('frame'));
  show('cropDone', false); show('cropReset', false); show('cropCancel', false);
  show('opa', live); show('lock', live); show('del', live); show('more', live);
  show('s1', colorable && texty); show('s2', texty && pics); show('s3', live);
  if (cropping) return;
  if (colorable){
    const cur = curColor(), d = C.color.querySelector('.dot');
    const hex = noteCtx() ? B.noteFill(cur) : B.col(cur);
    d.style.background = hex; d.classList.toggle('auto', !noteCtx() && (!cur || cur === 'ink'));
  }
  if (shapes){ const f = first(B.isShape); C.fill.innerHTML = FILL_SVG(f ? f.fill : S.style.fill); }
  if (shapes || lines){ const f = first(i => i.dash !== undefined); C.dash.classList.toggle('on', (f ? f.dash || 0 : S.style.dash) > 0); }
  if (texty){
    const it = B.textSel()[0];
    if (document.activeElement !== C.size) C.size.value = String(Math.round(B.sizeOf(it)));
    C.size.classList.toggle('auto', B.hasText(it) && (!it.fs || it.fs === 'auto'));
    if (document.activeElement !== C.font){ const f = it.font || ''; if (f && ![...C.font.options].some(o => o.value === f)){ const o = el('option', '', f); o.value = f; C.font.appendChild(o); } C.font.value = f; }
    C.bold.classList.toggle('on', !!it.bold); C.italic.classList.toggle('on', !!it.italic); C.under.classList.toggle('on', !!it.underline); C.strike.classList.toggle('on', !!it.strike);
    const al = B.alignOf(it);
    C.align.innerHTML = svg(al === 'left' ? 'alignL' : al === 'right' ? 'alignR' : 'alignC');
    C.list.innerHTML = svg(it.list === 'number' ? 'listNum' : it.list === 'check' ? 'listCheck' : 'list'); C.list.classList.toggle('on', !!it.list);
    C.tcolor.classList.toggle('on', !!it.tcolor); C.hl.classList.toggle('on', !!it.hl);
  }
  if (live) C.link.classList.toggle('on', sel.some(i => i.link));
  if (pics){ const p = first(B.isPic); C.shadow.classList.toggle('on', !!p.shadow); C.outline.classList.toggle('on', !!p.outline); C.gray.classList.toggle('on', !!p.gray); C.mask.classList.toggle('on', !!(p.mask || p.radius)); }
  if (live) C.opa.classList.toggle('on', sel.some(i => i.op !== undefined && i.op < 1));
};
B.refreshLists = () => { B.renderTabs(); B.renderSidebar(); };
B.buildUI = () => { buildChrome(); initPalette(); B.fillFonts(); };
})();
