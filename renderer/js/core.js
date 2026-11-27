'use strict';
/* core: state, colours, geometry, text and table layout, history */
window.B = window.B || {};
(() => {
const B = window.B;

B.FONT = '"BB Digits","Noto Sans Bengali","Hind Siliguri","Segoe UI","Nirmala UI",system-ui,sans-serif,"Segoe UI Emoji","Noto Color Emoji"';
B.LH = 1.32;
B.uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
B.clamp = (v, a, b) => Math.min(b, Math.max(a, v));

B.PALETTE = [
  { k:'ink', hex:null, name:'Automatic' }, { k:'black', hex:'#1d1f22', name:'Black' }, { k:'gray', hex:'#8a8f98', name:'Gray' },
  { k:'red', hex:'#e5484d', name:'Red' }, { k:'orange', hex:'#f08c1b', name:'Orange' }, { k:'yellow', hex:'#f2c200', name:'Yellow' },
  { k:'green', hex:'#30a46c', name:'Green' }, { k:'teal', hex:'#12a594', name:'Teal' }, { k:'blue', hex:'#3e7bfa', name:'Blue' },
  { k:'purple', hex:'#8e4ec6', name:'Purple' }, { k:'pink', hex:'#e54f9b', name:'Pink' }, { k:'white', hex:'#ffffff', name:'White' }
];
const PAL = Object.fromEntries(B.PALETTE.map(p => [p.k, p.hex]));
B.NOTE_COLORS = ['#fff6a1','#fde36b','#ffb77a','#ff9c9c','#ffcee6','#f99be0','#c3ccff','#b39dff','#a6e3ff','#8fb0ff','#8fe8d8','#7ee08a','#d6f29a','#b7ee62','#f1f2f5','#1c1c1e'];
const LEGACY_NOTE = { ink:'#f3f2ee', gray:'#d9dcdf', red:'#ffb1a6', orange:'#ffc98c', yellow:'#ffe57a', green:'#b4e6ae', teal:'#a6e7ee', blue:'#a8cfff', purple:'#d3beff', pink:'#ffb9dd' };
B.HL_COLORS = ['#fff3a3','#ffd6a5','#ffc2c2','#f9c6ea','#d9c8ff','#bcd7ff','#b8f0e6','#c6efb4'];
B.BOARD_COLORS = ['#ffffff','#f3f3f1','#e8e9eb','#fdf6e3','#e7f0ff','#e6f4ea','#fbe9ef','#3a3c40','#2c2d30','#1c1d1f','#111827','#16241c'];
B.THEMES = {
  light: { bg:'#e8e9eb', acc:'#e8590c', ruler:'#f7f7f6', rulerLine:'#b9bcc1', rulerInk:'#6a6e74', ph:'#d5d7da' },
  dark:  { bg:'#2c2d30', acc:'#ff9a2e', ruler:'#232426', rulerLine:'#4a4d52', rulerInk:'#8b9097', ph:'#3a3c40' }
};

const S = B.S = {
  boards: [], sizes: {}, tabs: [], board: null, items: [], view: { x:0, y:0, z:1 }, guides: [], bg: null,
  tool: 'select', sel: new Set(), theme: 'light', font: '', solo: false,
  style: { color:'ink', noteColor:'#fff6a1', sw:3, fill:0, dash:0, a1:false, a2:true },
  ui: { ruler:true, minimap:true, sidebar:true, snap:true, alwaysOnTop:false, opacity:1 }
};

B.T = () => B.THEMES[S.theme];
B.lum = hex => { const n = parseInt(String(hex).slice(1, 7), 16); return ((n >> 16 & 255) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1000; };
B.contrast = hex => B.lum(hex) > 150 ? '#1d1f22' : '#ffffff';
B.bgColor = () => S.bg || B.T().bg;
B.darkBoard = () => B.lum(B.bgColor()) < 128;
B.inkColor = () => B.darkBoard() ? '#ececea' : '#1d1f22';
B.col = k => (!k || k === 'ink') ? B.inkColor() : (k[0] === '#' ? k : (PAL[k] || B.inkColor()));
B.noteFill = c => (c && c[0] === '#') ? c : (LEGACY_NOTE[c] || '#fff6a1');
B.hlFill = c => (c && c[0] === '#') ? c : (LEGACY_NOTE[c] || '#fff3a3');
B.fontFamily = it => { const f = (it && it.font) || S.font; return (f ? '"' + String(f).replace(/"/g, '') + '",' : '') + B.FONT; };
B.font = (size, it, bold) => `${it && it.italic ? 'italic ' : ''}${(bold !== undefined ? bold : (it && it.bold)) ? '700 ' : '400 '}${size}px ${B.fontFamily(it)}`;

/* ---------- predicates ---------- */
B.isLine = it => it.t === 'line' || it.t === 'arrow';
B.isShape = it => it.t === 'rect' || it.t === 'ellipse' || it.t === 'diamond' || it.t === 'triangle';
B.isPic = it => it.t === 'image' || it.t === 'video';
B.isMedia = it => it.t === 'image' || it.t === 'video' || it.t === 'doc' || it.t === 'model';
B.hasText = it => it.t === 'note' || B.isShape(it);
B.isTexty = it => it.t === 'text' || B.hasText(it);
B.hasStroke = it => B.isShape(it) || B.isLine(it) || it.t === 'pen';
B.keepsAspect = it => B.isMedia(it) || it.t === 'icon' || it.t === 'text';
B.clone = it => JSON.parse(JSON.stringify(it));
B.cloneAll = a => a.map(B.clone);
B.byId = id => S.items.find(i => i.id === id);
B.selected = () => S.items.filter(i => S.sel.has(i.id));
B.selectable = it => !it.locked;
B.alignOf = it => it.align || (it.t === 'text' || it.t === 'table' ? 'left' : 'center');

/* ---------- geometry ---------- */
const penBox = new WeakMap();
B.bbox = it => {
  if (B.isLine(it)) return { x: Math.min(it.x1, it.x2), y: Math.min(it.y1, it.y2), w: Math.abs(it.x2 - it.x1), h: Math.abs(it.y2 - it.y1) };
  if (it.t === 'pen'){
    const p = it.pts; let c = penBox.get(p);
    if (!c || c.n !== p.length){
      let a = Infinity, b = Infinity, d = -Infinity, e = -Infinity;
      for (let i = 0; i < p.length; i += 2){ if (p[i] < a) a = p[i]; if (p[i] > d) d = p[i]; if (p[i+1] < b) b = p[i+1]; if (p[i+1] > e) e = p[i+1]; }
      c = { n: p.length, x: a, y: b, w: d - a, h: e - b }; penBox.set(p, c);
    }
    return c;
  }
  return { x: it.x, y: it.y, w: it.w, h: it.h };
};
B.rawBounds = items => {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const it of items){ const q = B.bbox(it); a = Math.min(a, q.x); b = Math.min(b, q.y); c = Math.max(c, q.x + q.w); d = Math.max(d, q.y + q.h); }
  return { x: a, y: b, w: c - a, h: d - b };
};
B.boundsOf = items => {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const it of items){ const q = B.bbox(it), m = (it.sw || 0) / 2 + (it.t === 'frame' ? 0 : 0);
    a = Math.min(a, q.x - m); b = Math.min(b, q.y - m); c = Math.max(c, q.x + q.w + m); d = Math.max(d, q.y + q.h + m); }
  return { x: a, y: b, w: c - a, h: d - b };
};
B.setFrom = (it, o, dx, dy) => {
  if (B.isLine(it)){ it.x1 = o.x1 + dx; it.y1 = o.y1 + dy; it.x2 = o.x2 + dx; it.y2 = o.y2 + dy; }
  else if (it.t === 'pen') it.pts = o.pts.map((v, i) => v + (i & 1 ? dy : dx));
  else { it.x = o.x + dx; it.y = o.y + dy; }
};
B.translate = (it, dx, dy) => B.setFrom(it, it, dx, dy);
B.toWorld = (sx, sy) => ({ x: (sx - S.view.x) / S.view.z, y: (sy - S.view.y) / S.view.z });
B.toScreen = (wx, wy) => ({ x: wx * S.view.z + S.view.x, y: wy * S.view.z + S.view.y });
B.clampZ = z => B.clamp(z, 0.03, 12);

const mc = document.createElement('canvas').getContext('2d');
B.mc = mc;
B.frameLabelW = it => { mc.font = `600 12px ${B.FONT}`; return mc.measureText(it.name || 'Frame').width + 4; };
const distSeg = (px, py, x1, y1, x2, y2) => {
  const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy;
  let t = l ? ((px - x1) * dx + (py - y1) * dy) / l : 0; t = B.clamp(t, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
};
B.hit = (it, x, y, tol) => {
  if (B.isLine(it)) return distSeg(x, y, it.x1, it.y1, it.x2, it.y2) <= tol + it.sw / 2;
  if (it.t === 'pen'){
    const b = B.bbox(it), m = tol + it.sw;
    if (x < b.x - m || x > b.x + b.w + m || y < b.y - m || y > b.y + b.h + m) return false;
    const p = it.pts;
    if (p.length === 2) return Math.hypot(x - p[0], y - p[1]) <= tol + it.sw / 2;
    for (let i = 0; i < p.length - 2; i += 2) if (distSeg(x, y, p[i], p[i+1], p[i+2], p[i+3]) <= tol + it.sw / 2) return true;
    return false;
  }
  if (it.t === 'frame'){
    const z = S.view.z, lw = B.frameLabelW(it) / z, lh = 22 / z;
    if (x >= it.x && x <= it.x + lw && y >= it.y - lh && y <= it.y) return true;
    const out = x >= it.x - tol && x <= it.x + it.w + tol && y >= it.y - tol && y <= it.y + it.h + tol;
    const inn = x > it.x + tol && x < it.x + it.w - tol && y > it.y + tol && y < it.y + it.h - tol;
    return out && !inn;
  }
  if (x < it.x || x > it.x + it.w || y < it.y || y > it.y + it.h) return false;
  const shape = it.t === 'image' || it.t === 'video' ? it.mask : it.t;
  if (shape === 'ellipse'){ const rx = it.w / 2 || 1, ry = it.h / 2 || 1, dx = (x - it.x - rx) / rx, dy = (y - it.y - ry) / ry; return dx * dx + dy * dy <= 1; }
  if (shape === 'diamond'){ const rx = it.w / 2 || 1, ry = it.h / 2 || 1; return Math.abs(x - it.x - rx) / rx + Math.abs(y - it.y - ry) / ry <= 1; }
  if (shape === 'triangle'){ const rx = it.w / 2 || 1, u = (y - it.y) / (it.h || 1); return Math.abs(x - it.x - rx) <= rx * u + 0.001; }
  return true;
};
B.hitTop = (x, y, includeLocked) => {
  const tol = 6 / S.view.z;
  for (let i = S.items.length - 1; i >= 0; i--){
    const it = S.items[i];
    if (!includeLocked && it.locked) continue;
    if (B.hit(it, x, y, tol)) return it;
  }
  return null;
};
B.inFrame = (frame, it) => { const b = B.bbox(it), cx = b.x + b.w / 2, cy = b.y + b.h / 2; return cx >= frame.x && cx <= frame.x + frame.w && cy >= frame.y && cy <= frame.y + frame.h; };

/* ---------- groups ---------- */
B.expandGroup = it => it.g ? S.items.filter(i => i.g === it.g && !i.locked) : [it];
B.selectItem = (it, add) => { const set = add ? S.sel : new Set(); for (const m of B.expandGroup(it)) set.add(m.id); S.sel = set; };
B.groupSel = () => { const sel = B.selected().filter(B.selectable); if (sel.length < 2) return false; const g = B.uid(); sel.forEach(i => i.g = g); return true; };
B.ungroupSel = () => { const sel = B.selected().filter(i => i.g); if (!sel.length) return false; sel.forEach(i => delete i.g); return true; };

/* ---------- text ---------- */
const segmenter = (typeof Intl !== 'undefined' && Intl.Segmenter) ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const graphemes = s => segmenter ? [...segmenter.segment(s)].map(x => x.segment) : [...s];
function wrapPara(para, maxW){
  const mw = s => mc.measureText(s).width, out = [];
  let line = '';
  for (const tok of para.split(/(\s+)/)){
    if (tok === '') continue;
    if (mw(line + tok) <= maxW){ line += tok; continue; }
    if (/^\s+$/.test(tok)) continue;
    if (line.trim() !== '') out.push(line.replace(/\s+$/, ''));
    line = '';
    if (mw(tok) <= maxW){ line = tok; continue; }
    for (const ch of graphemes(tok)){ if (line !== '' && mw(line + ch) > maxW){ out.push(line); line = ch; } else line += ch; }
  }
  out.push(line.replace(/\s+$/, ''));
  return out;
}
B.wrapText = (text, maxW, size, it, bold) => { mc.font = B.font(size, it, bold); const out = []; for (const p of String(text).split('\n')) out.push(...wrapPara(p, maxW)); return out; };
B.paras = it => String(it.text || '').split('\n').map(line => {
  if (it.list === 'check'){ const m = /^\[( |x|X)\]\s?/.exec(line); if (m) return { s: line.slice(m[0].length), done: m[1] !== ' ' }; }
  return { s: line, done: false };
});
B.indentOf = (it, size) => it.list ? size * 1.5 : 0;
function buildLines(it, maxW, size){
  mc.font = B.font(size, it);
  const indent = B.indentOf(it, size), out = [];
  B.paras(it).forEach((p, i) => {
    const rows = maxW === Infinity ? [p.s] : wrapPara(p.s, Math.max(4, maxW - indent));
    rows.forEach((s, j) => out.push({ s, p: i, first: j === 0, done: p.done }));
  });
  return out;
}
B.textBox = it => {
  let px, py;
  if (it.t === 'note') px = py = Math.min(16, it.w * 0.08);
  else if (it.t === 'rect') px = py = 10;
  else if (it.t === 'ellipse'){ px = it.w * 0.15; py = it.h * 0.15; }
  else if (it.t === 'triangle'){ px = it.w * 0.25; py = it.h * 0.3; }
  else { px = it.w * 0.25; py = it.h * 0.25; }
  px = Math.max(0, Math.min(px, it.w / 2 - 2)); py = Math.max(0, Math.min(py, it.h / 2 - 2));
  return { x: it.x + px, y: it.y + py, w: Math.max(it.w - px * 2, 4), h: Math.max(it.h - py * 2, 4), px, py };
};
const layCache = new WeakMap();
B.layout = it => {
  const tb = B.textBox(it);
  const sig = [it.text || '', tb.w, tb.h, it.fs, it.bold, it.italic, it.list, it.font, S.font].join('\u0001');
  let c = layCache.get(it);
  if (c && c.sig === sig) return c;
  let size, lines;
  if (it.fs && it.fs !== 'auto'){ size = +it.fs; lines = buildLines(it, tb.w, size); }
  else {
    size = it.t === 'note' ? Math.max(14, Math.min(44, Math.round(Math.min(it.w, it.h) / 8))) : 18;
    for (;;){
      lines = buildLines(it, tb.w, size);
      if (lines.length * size * B.LH <= tb.h || size <= 7) break;
      size = Math.max(7, size > 20 ? size - 2 : size - 1);
    }
  }
  c = { sig, size, lines };
  layCache.set(it, c);
  return c;
};
B.measureText = it => {
  mc.font = B.font(it.size, it);
  const ps = B.paras(it);
  let w = 0;
  for (const p of ps) w = Math.max(w, mc.measureText(p.s).width);
  it.w = Math.max(w, it.size * 0.5) + B.indentOf(it, it.size) + 6;
  it.h = ps.length * it.size * B.LH;
};
/* one geometry for drawing, editing and checkbox hits */
B.textGeom = it => {
  if (it.t === 'text'){
    const size = it.size, lh = size * B.LH;
    return { box: { x: it.x + 3, y: it.y, w: it.w - 6, h: it.h }, size, lh, lines: buildLines(it, Infinity, size), indent: B.indentOf(it, size), y0: it.y, align: B.alignOf(it) };
  }
  const tb = B.textBox(it), L = B.layout(it), lh = L.size * B.LH;
  return { box: tb, size: L.size, lh, lines: L.lines, indent: B.indentOf(it, L.size), y0: tb.y + (tb.h - L.lines.length * lh) / 2, align: B.alignOf(it) };
};
B.checkAt = (it, wx, wy) => {
  if (it.list !== 'check' || !B.isTexty(it)) return -1;
  const g = B.textGeom(it);
  for (let i = 0; i < g.lines.length; i++){
    const ln = g.lines[i];
    if (!ln.first) continue;
    const y = g.y0 + i * g.lh;
    if (wx >= g.box.x - 2 && wx <= g.box.x + g.indent && wy >= y && wy <= y + g.lh) return ln.p;
  }
  return -1;
};
B.toggleCheck = (it, p) => {
  const lines = String(it.text || '').split('\n');
  if (p < 0 || p >= lines.length) return;
  const m = /^\[( |x|X)\]\s?/.exec(lines[p]);
  lines[p] = m ? (m[1] === ' ' ? '[x] ' : '[ ] ') + lines[p].slice(m[0].length) : '[x] ' + lines[p];
  it.text = lines.join('\n');
  if (it.t === 'text') B.measureText(it);
};

/* ---------- tables ---------- */
const tableCache = new WeakMap();
B.tableGeom = it => {
  const size = it.fs || 14, pad = Math.round(size * 0.55), lh = size * B.LH;
  const sig = it.w + '|' + size + '|' + it.colW.join(',') + '|' + (it.font || '') + S.font + '|' + it.cells.map(r => r.join('\u0002')).join('\u0003');
  let c = tableCache.get(it);
  if (c && c.sig === sig) return c;
  const colX = [0], colWpx = [];
  for (let i = 0; i < it.cols; i++){ colWpx.push(it.colW[i] * it.w); colX.push(colX[i] + colWpx[i]); }
  const rowY = [0], rowH = [], lines = [];
  for (let r = 0; r < it.rows; r++){
    let n = 1; lines.push([]);
    for (let col = 0; col < it.cols; col++){
      const txt = (it.cells[r] && it.cells[r][col]) || '';
      const ls = txt ? B.wrapText(txt, Math.max(8, colWpx[col] - pad * 2), size, it, it.header !== false && r === 0) : [''];
      lines[r].push(ls);
      n = Math.max(n, ls.length);
    }
    rowH.push(Math.max(size * 2.3, n * lh + pad * 2));
    rowY.push(rowY[r] + rowH[r]);
  }
  c = { sig, size, pad, lh, colX, colWpx, rowY, rowH, lines, h: rowY[it.rows] };
  tableCache.set(it, c);
  return c;
};
B.fitTable = it => { it.h = B.tableGeom(it).h; };
B.newTable = (x, y, rows, cols) => {
  const it = { id: B.uid(), t:'table', x, y, w: cols * 160, h: 0, rows, cols, fs: 14, header: true,
    cells: Array.from({ length: rows }, () => Array(cols).fill('')), colW: Array(cols).fill(1 / cols) };
  B.fitTable(it);
  return it;
};
B.cellAt = (it, wx, wy) => {
  const g = B.tableGeom(it), lx = wx - it.x, ly = wy - it.y;
  if (lx < 0 || ly < 0 || lx > it.w || ly > g.h) return null;
  let c = 0, r = 0;
  while (c < it.cols - 1 && lx > g.colX[c + 1]) c++;
  while (r < it.rows - 1 && ly > g.rowY[r + 1]) r++;
  return { r, c };
};
B.cellRect = (it, r, c) => { const g = B.tableGeom(it); return { x: it.x + g.colX[c], y: it.y + g.rowY[r], w: g.colWpx[c], h: g.rowH[r] }; };
B.colEdgeAt = (it, wx, wy, tol) => {
  if (wy < it.y || wy > it.y + it.h) return -1;
  const g = B.tableGeom(it);
  for (let c = 1; c < it.cols; c++) if (Math.abs(wx - (it.x + g.colX[c])) <= tol) return c;
  return -1;
};
B.tableOp = (it, op, r, c) => {
  if (op === 'rowAbove' || op === 'rowBelow'){ it.cells.splice(op === 'rowAbove' ? r : r + 1, 0, Array(it.cols).fill('')); it.rows++; }
  else if (op === 'colLeft' || op === 'colRight'){
    const at = op === 'colLeft' ? c : c + 1, add = it.w / it.cols;
    it.cells.forEach(row => row.splice(at, 0, ''));
    const px = it.colW.map(f => f * it.w); px.splice(at, 0, add);
    it.cols++; it.w += add; it.colW = px.map(v => v / it.w);
  } else if (op === 'delRow' && it.rows > 1){ it.cells.splice(r, 1); it.rows--; }
  else if (op === 'delCol' && it.cols > 1){
    const px = it.colW.map(f => f * it.w), gone = px.splice(c, 1)[0];
    it.cells.forEach(row => row.splice(c, 1));
    it.cols--; it.w -= gone; it.colW = px.map(v => v / it.w);
  }
  B.fitTable(it);
};

/* ---------- new items ---------- */
B.newItem = (t, w) => {
  if (t === 'line' || t === 'arrow')
    return { id: B.uid(), t, x1: w.x, y1: w.y, x2: w.x, y2: w.y, color: S.style.color, sw: S.style.sw, dash: S.style.dash, a1: S.style.a1, a2: t === 'arrow' };
  if (t === 'note') return { id: B.uid(), t, x: w.x, y: w.y, w: 0, h: 0, text: '', color: S.style.noteColor };
  if (t === 'frame') return { id: B.uid(), t, x: w.x, y: w.y, w: 0, h: 0, name: 'Frame', bg: '#ffffff' };
  return { id: B.uid(), t, x: w.x, y: w.y, w: 0, h: 0, text: '', color: S.style.color, fill: S.style.fill, sw: S.style.sw, dash: S.style.dash };
};
B.newText = (x, y, text) => {
  const it = { id: B.uid(), t:'text', x, y, w: 10, h: 10, text: text || '', color: S.style.color, size: 22 };
  B.measureText(it);
  return it;
};

/* ---------- history ---------- */
let hist = [], fut = [], snap = [];
B.resetHistory = () => { hist = []; fut = []; snap = B.cloneAll(S.items); };
B.canUndo = () => hist.length > 0;
B.canRedo = () => fut.length > 0;
B.commit = () => { hist.push(snap); if (hist.length > 200) hist.shift(); snap = B.cloneAll(S.items); fut = []; B.afterChange(); };
const pruneSel = () => { const ids = new Set(S.items.map(i => i.id)); for (const id of [...S.sel]) if (!ids.has(id)) S.sel.delete(id); };
B.undo = () => { B.endModes && B.endModes(); if (!hist.length) return false; fut.push(snap); snap = hist.pop(); S.items = B.cloneAll(snap); pruneSel(); B.afterChange(); return true; };
B.redo = () => { B.endModes && B.endModes(); if (!fut.length) return false; hist.push(snap); snap = fut.pop(); S.items = B.cloneAll(snap); pruneSel(); B.afterChange(); return true; };
B.afterChange = () => { B.scheduleSave && B.scheduleSave(); B.refreshUI && B.refreshUI(); B.draw && B.draw(); };

/* ---------- order, align ---------- */
B.toFront = () => { const s = B.selected(); if (!s.length) return; S.items = S.items.filter(i => !S.sel.has(i.id)).concat(s); B.commit(); };
B.toBack = () => { const s = B.selected(); if (!s.length) return; S.items = s.concat(S.items.filter(i => !S.sel.has(i.id))); B.commit(); };
B.forward = () => {
  const idx = S.items.map((it, i) => [it, i]).filter(([it]) => S.sel.has(it.id)).map(([, i]) => i);
  for (let k = idx.length - 1; k >= 0; k--){ const i = idx[k]; if (i < S.items.length - 1 && !S.sel.has(S.items[i+1].id)){ const t = S.items[i]; S.items[i] = S.items[i+1]; S.items[i+1] = t; } }
  B.commit();
};
B.backward = () => {
  const idx = S.items.map((it, i) => [it, i]).filter(([it]) => S.sel.has(it.id)).map(([, i]) => i);
  for (const i of idx){ if (i > 0 && !S.sel.has(S.items[i-1].id)){ const t = S.items[i]; S.items[i] = S.items[i-1]; S.items[i-1] = t; } }
  B.commit();
};
B.align = how => {
  const sel = B.selected().filter(B.selectable);
  if (sel.length < 2) return;
  const B0 = B.rawBounds(sel);
  for (const it of sel){
    const b = B.bbox(it); let dx = 0, dy = 0;
    if (how === 'left') dx = B0.x - b.x; else if (how === 'right') dx = (B0.x + B0.w) - (b.x + b.w);
    else if (how === 'cx') dx = (B0.x + B0.w / 2) - (b.x + b.w / 2); else if (how === 'top') dy = B0.y - b.y;
    else if (how === 'bottom') dy = (B0.y + B0.h) - (b.y + b.h); else if (how === 'cy') dy = (B0.y + B0.h / 2) - (b.y + b.h / 2);
    B.translate(it, dx, dy);
  }
  B.commit();
};
B.distribute = axis => {
  const sel = B.selected().filter(B.selectable);
  if (sel.length < 3) return;
  const key = axis === 'x' ? 'x' : 'y', size = axis === 'x' ? 'w' : 'h';
  const arr = sel.map(it => ({ it, b: B.bbox(it) })).sort((a, b) => a.b[key] - b.b[key]);
  const first = arr[0].b, last = arr[arr.length - 1].b;
  const gap = (((last[key] + last[size]) - first[key]) - arr.reduce((s, o) => s + o.b[size], 0)) / (arr.length - 1);
  let pos = first[key];
  for (const o of arr){ const d = pos - o.b[key]; B.translate(o.it, axis === 'x' ? d : 0, axis === 'x' ? 0 : d); pos += o.b[size] + gap; }
  B.commit();
};
B.tidyGrid = () => {
  const sel = B.selected().filter(B.selectable);
  if (sel.length < 2) return;
  const b0 = B.rawBounds(sel), cols = Math.max(1, Math.round(Math.sqrt(sel.length * 1.4))), gap = 24;
  const colW = Math.max(...sel.map(i => B.bbox(i).w)) + gap, rowH = Math.max(...sel.map(i => B.bbox(i).h)) + gap;
  sel.forEach((it, i) => { const b = B.bbox(it); B.translate(it, b0.x + (i % cols) * colW + (colW - gap - b.w) / 2 - b.x, b0.y + Math.floor(i / cols) * rowH - b.y); });
  B.commit();
};

/* ---------- resize ---------- */
B.resizeBox = (ob, h, dx, dy, keep) => {
  const MIN = 8;
  let l = ob.x, t = ob.y, r = ob.x + ob.w, b = ob.y + ob.h;
  if (h.includes('w')) l = Math.min(l + dx, r - MIN);
  if (h.includes('e')) r = Math.max(r + dx, l + MIN);
  if (h.includes('n')) t = Math.min(t + dy, b - MIN);
  if (h.includes('s')) b = Math.max(b + dy, t + MIN);
  let w = r - l, hh = b - t;
  if (keep && h.length === 2 && ob.w > 0 && ob.h > 0){
    const s = Math.max(w / ob.w, hh / ob.h); w = ob.w * s; hh = ob.h * s;
    if (h.includes('w')) l = r - w; else r = l + w;
    if (h.includes('n')) t = b - hh; else b = t + hh;
  }
  return { x: l, y: t, w, h: hh };
};
B.applyBox = (it, o, ob, nb, h) => {
  if (it.t === 'pen'){
    const sx = ob.w > 0 ? nb.w / ob.w : 1, sy = ob.h > 0 ? nb.h / ob.h : 1;
    it.pts = o.pts.map((v, i) => i & 1 ? nb.y + (v - ob.y) * sy : nb.x + (v - ob.x) * sx);
    return;
  }
  if (it.t === 'text'){
    it.size = B.clamp(o.size * (nb.w / ob.w), 6, 800);
    B.measureText(it);
    it.x = h.includes('w') ? ob.x + ob.w - it.w : ob.x;
    it.y = h.includes('n') ? ob.y + ob.h - it.h : ob.y;
    return;
  }
  if (it.t === 'table'){ it.x = nb.x; it.w = Math.max(it.cols * 40, nb.w); B.fitTable(it); return; }
  it.x = nb.x; it.y = nb.y; it.w = nb.w; it.h = nb.h;
};
B.scaleGroup = (items, orig, ob, nb) => {
  const sx = ob.w > 0 ? nb.w / ob.w : 1, sy = ob.h > 0 ? nb.h / ob.h : 1;
  for (const it of items){
    const o = orig.get(it.id); if (!o) continue;
    if (it.t === 'pen'){ it.pts = o.pts.map((v, i) => i & 1 ? nb.y + (v - ob.y) * sy : nb.x + (v - ob.x) * sx); continue; }
    if (B.isLine(it)){ it.x1 = nb.x + (o.x1 - ob.x) * sx; it.y1 = nb.y + (o.y1 - ob.y) * sy; it.x2 = nb.x + (o.x2 - ob.x) * sx; it.y2 = nb.y + (o.y2 - ob.y) * sy; continue; }
    it.x = nb.x + (o.x - ob.x) * sx; it.y = nb.y + (o.y - ob.y) * sy; it.w = o.w * sx; it.h = o.h * sy;
    if (it.t === 'text'){ it.size = B.clamp(o.size * Math.min(sx, sy), 6, 800); B.measureText(it); }
    if (it.t === 'table') B.fitTable(it);
  }
};

/* ---------- snapping ---------- */
B.snapMove = (movers, dx, dy) => {
  if (!S.ui.snap) return { dx, dy, guides: [] };
  const tol = 7 / S.view.z, ids = new Set(movers.map(i => i.id)), mb = B.rawBounds(movers);
  const src = { x: mb.x + dx, y: mb.y + dy, w: mb.w, h: mb.h };
  const vLines = [], hLines = [];
  const view = { x: -S.view.x / S.view.z, y: -S.view.y / S.view.z, w: innerWidth / S.view.z, h: innerHeight / S.view.z };
  for (const it of S.items){
    if (ids.has(it.id)) continue;
    const b = B.bbox(it);
    if (b.x > view.x + view.w || b.x + b.w < view.x || b.y > view.y + view.h || b.y + b.h < view.y) continue;
    vLines.push([b.x, b], [b.x + b.w / 2, b], [b.x + b.w, b]);
    hLines.push([b.y, b], [b.y + b.h / 2, b], [b.y + b.h, b]);
  }
  if (S.ui.ruler) for (const g of S.guides){
    if (g.axis === 'v') vLines.push([g.pos, { x: g.pos, y: src.y, w: 0, h: src.h }]);
    else hLines.push([g.pos, { x: src.x, y: g.pos, w: src.w, h: 0 }]);
  }
  let bx = null, by = null;
  for (const [v, b] of vLines) for (const m of [src.x, src.x + src.w / 2, src.x + src.w]){ const d = v - m; if (Math.abs(d) < tol && (!bx || Math.abs(d) < Math.abs(bx.d))) bx = { d, v, b }; }
  for (const [v, b] of hLines) for (const m of [src.y, src.y + src.h / 2, src.y + src.h]){ const d = v - m; if (Math.abs(d) < tol && (!by || Math.abs(d) < Math.abs(by.d))) by = { d, v, b }; }
  const guides = [];
  if (bx){ dx += bx.d; guides.push({ axis:'v', at: bx.v, a: Math.min(bx.b.y, src.y), b: Math.max(bx.b.y + bx.b.h, src.y + src.h) }); }
  if (by){ dy += by.d; guides.push({ axis:'h', at: by.v, a: Math.min(by.b.x, src.x), b: Math.max(by.b.x + by.b.w, src.x + src.w) }); }
  return { dx, dy, guides };
};

/* ---------- copy and paste style ---------- */
const TEXT_KEYS = ['fs','font','bold','italic','underline','strike','align','tcolor','hl','list'];
const STROKE_KEYS = ['color','sw','dash'];
const PIC_KEYS = ['shadow','outline','oc','radius','mask','gray'];
let styleClip = null;
B.copyStyle = () => {
  const it = B.selected()[0];
  if (!it) return false;
  styleClip = { from: it.t };
  for (const k of [...TEXT_KEYS, ...STROKE_KEYS, ...PIC_KEYS, 'fill', 'op', 'a1', 'a2', 'bg']) if (it[k] !== undefined) styleClip[k] = it[k];
  if (it.t === 'text') styleClip.size = it.size;
  return true;
};
B.hasStyle = () => !!styleClip;
B.pasteStyle = () => {
  if (!styleClip) return false;
  const sel = B.selected().filter(B.selectable);
  if (!sel.length) return false;
  for (const it of sel){
    const set = k => { if (styleClip[k] !== undefined) it[k] = styleClip[k]; else delete it[k]; };
    if (B.isTexty(it) || it.t === 'table') TEXT_KEYS.forEach(k => { if (k === 'fs' && it.t === 'text') return; set(k); });
    if (it.t === 'text' && styleClip.size) it.size = styleClip.size;
    if (it.t === 'text' && styleClip.from !== 'text' && typeof styleClip.fs === 'number') it.size = styleClip.fs;
    if (B.hasStroke(it) || it.t === 'text' || it.t === 'note' || it.t === 'icon'){ if (styleClip.color !== undefined && (it.t === 'note') === (styleClip.from === 'note')) it.color = styleClip.color; }
    if (B.hasStroke(it)) ['sw', 'dash'].forEach(k => { if (styleClip[k] !== undefined) it[k] = styleClip[k]; });
    if (B.isShape(it) && styleClip.fill !== undefined) it.fill = styleClip.fill;
    if (B.isLine(it)) ['a1', 'a2'].forEach(k => { if (styleClip[k] !== undefined) it[k] = styleClip[k]; });
    if (B.isPic(it) && B.isPic({ t: styleClip.from })) PIC_KEYS.forEach(set);
    if (styleClip.op !== undefined) it.op = styleClip.op; else delete it.op;
    if (it.t === 'text') B.measureText(it);
    if (it.t === 'table') B.fitTable(it);
  }
  B.commit();
  return true;
};
})();
