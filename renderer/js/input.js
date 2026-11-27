'use strict';
/* input: editing, pointer gestures, guides, crop, keyboard, drop, clipboard */
(() => {
const B = window.B, S = B.S, api = window.api;
const canvas = B.canvas, ed = document.getElementById('ed');
let spaceDown = false, pinch = null, clip = null;
const touches = new Map();
let lastPt = { x: 0, y: 0, has: false };
B.g = null; B.editing = null; B.crop = null; B.hoverGuide = null;
B.lastPointer = () => lastPt.has ? B.toWorld(lastPt.x, lastPt.y) : B.viewCenter();
B.viewCenter = () => B.toWorld((innerWidth + B.leftEdge()) / 2, (innerHeight + B.TOP) / 2);

/* ---------- text editor ---------- */
B.positionEditor = () => {
  const e = B.editing, it = e.it, z = S.view.z;
  ed.style.fontFamily = B.fontFamily(it);
  ed.style.fontStyle = it.italic ? 'italic' : 'normal';
  ed.style.textDecoration = [it.underline ? 'underline' : '', it.strike ? 'line-through' : ''].join(' ').trim() || 'none';
  ed.style.background = 'transparent';
  if (e.cell){
    const r = B.cellRect(it, e.cell.r, e.cell.c), g = B.tableGeom(it);
    ed.style.transform = `translate(${r.x * z + S.view.x}px,${r.y * z + S.view.y}px) scale(${z})`;
    ed.style.width = r.w + 'px'; ed.style.height = r.h + 'px';
    ed.style.padding = `${g.pad}px`;
    ed.style.fontSize = g.size + 'px';
    ed.style.fontWeight = it.header !== false && e.cell.r === 0 ? '700' : '400';
    ed.style.textAlign = 'left'; ed.style.whiteSpace = 'pre-wrap';
    ed.style.color = it.tcolor ? B.col(it.tcolor) : '#1d1f22';
    ed.style.background = it.header !== false && e.cell.r === 0 ? '#eef0f3' : '#ffffff';
    return;
  }
  const g = B.textGeom(it), align = it.list ? 'left' : g.align;
  ed.style.transform = `translate(${it.x * z + S.view.x}px,${it.y * z + S.view.y}px) scale(${z})`;
  ed.style.fontWeight = it.bold ? '700' : '400';
  ed.style.fontSize = g.size + 'px';
  ed.style.textAlign = align;
  if (it.t === 'text'){
    ed.style.width = (align === 'left' ? it.w + g.size * 8 : it.w) + 'px';
    ed.style.height = (it.h + 4) + 'px';
    ed.style.padding = `0 3px 0 ${3 + g.indent}px`;
    ed.style.whiteSpace = 'pre';
    ed.style.color = it.tcolor ? B.col(it.tcolor) : B.col(it.color);
  } else {
    const tb = g.box, th = g.lines.length * g.lh;
    ed.style.width = it.w + 'px'; ed.style.height = it.h + 'px';
    ed.style.padding = `${tb.py + Math.max(0, (tb.h - th) / 2)}px ${tb.px}px 0 ${tb.px + g.indent}px`;
    ed.style.whiteSpace = 'pre-wrap';
    ed.style.color = it.tcolor ? B.col(it.tcolor) : it.t === 'note' ? B.contrast(B.noteFill(it.color)) : (it.fill === 2 ? B.contrast(B.col(it.color)) : B.inkColor());
  }
};
B.startEdit = (it, isNew, cell) => {
  if (B.editing) B.finishEdit();
  if (it.locked) return;
  B.closeOverlays(); B.cancelCrop();
  const orig = cell ? (it.cells[cell.r][cell.c] || '') : (it.text || '');
  B.editing = { it, isNew, orig, cell: cell || null };
  S.sel = new Set([it.id]);
  ed.value = orig;
  if (!cell && it.list === 'check' && !orig){ ed.value = '[ ] '; it.text = ed.value; if (it.t === 'text') B.measureText(it); }
  ed.style.display = 'block';
  B.positionEditor();
  ed.focus({ preventScroll: true });
  ed.setSelectionRange(ed.value.length, ed.value.length);
  B.refreshUI(); B.draw();
};
B.finishEdit = () => {
  if (!B.editing) return;
  const { it, isNew, orig, cell } = B.editing;
  B.editing = null;
  ed.style.display = 'none';
  if (document.activeElement === ed) ed.blur();
  if (cell){
    it.cells[cell.r][cell.c] = ed.value;
    B.fitTable(it);
    if (ed.value !== orig) B.commit(); else { B.refreshUI(); B.draw(); }
    return;
  }
  it.text = ed.value;
  if (it.t === 'text'){
    if (!it.text.trim() || it.text.trim() === '[ ]'){
      const i = S.items.indexOf(it);
      if (i >= 0) S.items.splice(i, 1);
      S.sel.delete(it.id);
      if (!isNew) B.commit(); else { B.refreshUI(); B.draw(); }
      return;
    }
    B.measureText(it);
  }
  if (isNew || it.text !== orig) B.commit(); else { B.refreshUI(); B.draw(); }
};
B.refocusEditor = () => { if (B.editing){ B.positionEditor(); ed.focus({ preventScroll: true }); } };
ed.addEventListener('input', () => {
  if (!B.editing) return;
  const { it, cell } = B.editing;
  if (cell){ it.cells[cell.r][cell.c] = ed.value; B.fitTable(it); }
  else { it.text = ed.value; if (it.t === 'text') B.measureText(it); }
  B.draw();
});
ed.addEventListener('blur', () => setTimeout(() => {
  if (!B.editing) return;
  const a = document.activeElement;
  if (a === ed || (a && a.closest && a.closest('#ctx,#pop,#menu'))) return;
  B.finishEdit();
}, 0));
function moveCell(dr, dc){
  const { it, cell } = B.editing;
  let r = cell.r + dr, c = cell.c + dc;
  if (c >= it.cols){ c = 0; r++; }
  if (c < 0){ c = it.cols - 1; r--; }
  if (r < 0) return;
  B.finishEdit();
  if (r >= it.rows){ B.tableOp(it, 'rowBelow', it.rows - 1, 0); B.commit(); }
  B.startEdit(it, false, { r, c });
}
ed.addEventListener('keydown', e => {
  e.stopPropagation();
  if (!B.editing) return;
  if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))){ e.preventDefault(); B.finishEdit(); return; }
  if (B.editing.cell){
    if (e.key === 'Tab'){ e.preventDefault(); moveCell(0, e.shiftKey ? -1 : 1); }
    else if (e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); moveCell(1, 0); }
    return;
  }
  if (e.key === 'Enter' && B.editing.it.list === 'check'){
    e.preventDefault();
    const s = ed.selectionStart;
    ed.value = ed.value.slice(0, s) + '\n[ ] ' + ed.value.slice(ed.selectionEnd);
    ed.setSelectionRange(s + 5, s + 5);
    ed.dispatchEvent(new Event('input'));
  }
});

/* ---------- crop ---------- */
const dispCrop = it => { const c = it.crop || { l: 0, t: 0, r: 1, b: 1 }; return { l: it.flipX ? 1 - c.r : c.l, r: it.flipX ? 1 - c.l : c.r, t: it.flipY ? 1 - c.b : c.t, b: it.flipY ? 1 - c.t : c.b }; };
B.startCrop = it => {
  if (!it || it.t !== 'image') return;
  B.finishEdit(); B.closeOverlays();
  const c = dispCrop(it), fw = it.w / (c.r - c.l), fh = it.h / (c.b - c.t);
  B.crop = { it, full: { x: it.x - c.l * fw, y: it.y - c.t * fh, w: fw, h: fh }, rect: { x: it.x, y: it.y, w: it.w, h: it.h } };
  S.sel = new Set([it.id]);
  B.refreshUI(); B.draw();
};
B.applyCrop = () => {
  if (!B.crop) return;
  const { it, full, rect } = B.crop;
  B.crop = null;
  const d = { l: (rect.x - full.x) / full.w, r: (rect.x + rect.w - full.x) / full.w, t: (rect.y - full.y) / full.h, b: (rect.y + rect.h - full.y) / full.h };
  const c = { l: it.flipX ? 1 - d.r : d.l, r: it.flipX ? 1 - d.l : d.r, t: it.flipY ? 1 - d.b : d.t, b: it.flipY ? 1 - d.t : d.b };
  for (const k in c) c[k] = B.clamp(c[k], 0, 1);
  if (c.l < 0.002 && c.t < 0.002 && c.r > 0.998 && c.b > 0.998) delete it.crop; else it.crop = c;
  it.x = rect.x; it.y = rect.y; it.w = rect.w; it.h = rect.h;
  B.commit();
};
B.cancelCrop = () => { if (!B.crop) return; B.crop = null; B.refreshUI(); B.draw(); };
B.resetCrop = () => { if (!B.crop) return; B.crop.rect = { ...B.crop.full }; B.draw(); };
B.endModes = () => { B.finishEdit(); B.crop = null; B.closeOverlays(); };

/* ---------- helpers ---------- */
const sp = e => ({ x: e.clientX, y: e.clientY });
B.setCursor = hover => {
  let c = 'default';
  if (B.g && B.g.k === 'pan') c = 'grabbing';
  else if (spaceDown || S.tool === 'hand') c = 'grab';
  else if (hover) c = hover;
  else if (S.tool === 'select') c = 'default';
  else if (S.tool === 'text') c = 'text';
  else if (S.tool === 'eraser') c = 'cell';
  else c = 'crosshair';
  canvas.style.cursor = c;
};
B.addText = (txt, pt) => {
  txt = String(txt).replace(/\r/g, '').trim();
  if (!txt) return;
  let it;
  if (txt.length > 90 || txt.split('\n').length > 6) it = { id: B.uid(), t:'note', x: pt.x - 140, y: pt.y - 140, w: 280, h: 280, text: txt, color: S.style.noteColor };
  else { it = B.newText(pt.x, pt.y, txt); it.x -= it.w / 2; it.y -= it.h / 2; if (/^https?:\/\/\S+$/.test(txt)) it.link = txt; }
  S.items.push(it); S.sel = new Set([it.id]); B.setTool('select'); B.commit();
};
B.place = (it, center) => {
  const c = center || B.viewCenter(), b = B.bbox(it);
  B.translate(it, c.x - (b.x + b.w / 2), c.y - (b.y + b.h / 2));
  if (it.t === 'frame') S.items.unshift(it); else S.items.push(it);
  S.sel = new Set([it.id]);
  B.setTool('select');
  B.commit();
  return it;
};
B.duplicateSel = (dx, dy, doCommit) => {
  const sel = B.selected().filter(B.selectable), gmap = new Map();
  const copies = sel.map(it => {
    const c = B.clone(it); c.id = B.uid();
    if (c.g){ if (!gmap.has(c.g)) gmap.set(c.g, B.uid()); c.g = gmap.get(c.g); }
    B.translate(c, dx, dy);
    return c;
  });
  if (!copies.length) return [];
  S.items.push(...copies);
  S.sel = new Set(copies.map(c => c.id));
  if (doCommit) B.commit();
  return copies;
};
B.deleteSel = () => {
  const ids = new Set(B.selected().filter(B.selectable).map(i => i.id));
  if (!ids.size) return;
  B.endModes();
  S.items = S.items.filter(i => !ids.has(i.id));
  S.sel.clear();
  B.commit();
};
B.lockSel = v => { const sel = B.selected(); if (!sel.length) return; sel.forEach(i => { if (v) i.locked = true; else delete i.locked; }); if (v) S.sel.clear(); B.commit(); };
B.unlockAll = () => { let n = 0; S.items.forEach(i => { if (i.locked){ delete i.locked; n++; } }); if (n) B.commit(); B.toast(n ? n + ' unlocked' : 'Nothing is locked'); };
B.selectAll = () => { B.setTool('select'); S.sel = new Set(S.items.filter(B.selectable).map(i => i.id)); B.refreshUI(); B.draw(); };
B.zoomAt = (sx, sy, nz) => { nz = B.clampZ(nz); const w = B.toWorld(sx, sy); S.view.z = nz; S.view.x = sx - w.x * nz; S.view.y = sy - w.y * nz; B.draw(); B.scheduleSave(); };
B.zoomCenter = z => B.zoomAt((innerWidth + B.leftEdge()) / 2, innerHeight / 2, z);
B.fitView = itemsIn => {
  const sel = itemsIn || (S.sel.size ? B.selected() : S.items), W = innerWidth, H = innerHeight, left = B.leftEdge() + 70;
  if (!sel.length){ S.view = { x: (left + W) / 2, y: (H + B.TOP) / 2, z: 1 }; B.draw(); B.scheduleSave(); return; }
  const b = B.boundsOf(sel), pad = 70;
  const z = B.clampZ(Math.min((W - left - pad * 2) / Math.max(b.w, 1), (H - 210) / Math.max(b.h, 1), 2));
  S.view = { z, x: (left + W) / 2 - (b.x + b.w / 2) * z, y: (H + B.TOP + 20) / 2 - (b.y + b.h / 2) * z };
  B.draw(); B.scheduleSave();
};

function cancelGesture(){
  if (!B.g) return;
  const G = B.g; B.g = null; B.snapGuides = [];
  if (G.k === 'draw' || G.k === 'pen'){ const i = S.items.indexOf(G.it); if (i >= 0) S.items.splice(i, 1); }
  else if (G.k === 'move' && G.moved){ for (const [id, o] of G.o){ const it = B.byId(id); if (it) B.setFrom(it, o, 0, 0); } }
  else if (G.k === 'resize'){ for (const it of G.items){ const o = G.o.get(it.id); if (o) Object.assign(it, B.clone(o)); } }
  else if (G.k === 'guide'){ if (G.isNew) S.guides = S.guides.filter(x => x !== G.guide); else G.guide.pos = G.orig; }
  else if (G.k === 'col'){ G.it.colW = G.orig; B.fitTable(G.it); }
  else if (G.k === 'erase' && G.n) B.commit();
  B.draw();
}
B.cancelGesture = cancelGesture;
const eraseAt = w => { const it = B.hitTop(w.x, w.y); if (it){ S.items.splice(S.items.indexOf(it), 1); S.sel.delete(it.id); B.g.n++; B.draw(); } };
const inMinimap = (x, y) => { if (!B._mm) return false; const r = B._mm.r; return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; };
const minimapGo = (x, y) => { const { k, px, py } = B._mm; S.view.x = innerWidth / 2 - ((x - px) / k) * S.view.z; S.view.y = innerHeight / 2 - ((y - py) / k) * S.view.z; B.draw(); B.scheduleSave(); };
const newTextAt = w => { const it = B.newText(w.x, w.y, ''); it.y = w.y - it.size * B.LH / 2; it.h = it.size * B.LH; S.items.push(it); B.setTool('select'); B.startEdit(it, true); };

/* ---------- pointer ---------- */
canvas.addEventListener('mousedown', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  B.closePopups();
  if (B.editing) B.finishEdit();
  const ae = document.activeElement;
  if (ae && ae !== document.body && ae.blur) ae.blur();
  const s = sp(e), w = B.toWorld(s.x, s.y);
  lastPt = { x: s.x, y: s.y, has: true };
  if (e.pointerType === 'touch'){
    touches.set(e.pointerId, s);
    if (touches.size === 2){ cancelGesture(); const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, v: { ...S.view } }; return; }
    if (touches.size > 2) return;
  }
  if (B.g) return;
  const id = e.pointerId;
  const cap = () => { try { canvas.setPointerCapture(id); } catch (err){} };
  if (e.button === 2){ if (B.crop) B.applyCrop(); B.openContextMenu(s, w); return; }
  if (e.button === 1 || spaceDown || S.tool === 'hand'){ cap(); B.g = { k:'pan', id, s0: s, vx: S.view.x, vy: S.view.y }; B.setCursor(); return; }
  if (e.button !== 0) return;
  cap();
  if ((S.tool === 'select') && inMinimap(s.x, s.y)){ B.g = { k:'mini', id }; minimapGo(s.x, s.y); return; }
  const strip = B.rulerAt(s.x, s.y);
  if (strip === 'h' || strip === 'v'){
    const guide = { id: B.uid(), axis: strip, pos: strip === 'h' ? w.y : w.x };
    S.guides.push(guide);
    B.g = { k:'guide', id, guide, isNew: true };
    B.draw();
    return;
  }
  if (strip === 'corner') return;
  if (B.crop){
    const r = B.crop.rect, h = B.handleAt(B.boxHandles(r, true), s.x, s.y);
    if (h){ B.g = { k:'crop', id, h, w0: w, o: { ...r } }; return; }
    if (w.x >= r.x && w.x <= r.x + r.w && w.y >= r.y && w.y <= r.y + r.h){ B.g = { k:'crop', id, h: 'move', w0: w, o: { ...r } }; return; }
    B.applyCrop();
    return;
  }
  const tool = S.tool;
  if (tool === 'select'){
    const ah = B.activeHandles();
    if (ah){
      const h = B.handleAt(ah.hs, s.x, s.y);
      if (h){
        B.closeOverlays();
        B.g = { k:'resize', id, h, items: ah.items, single: ah.single, w0: w, o: new Map(ah.items.map(i => [i.id, B.clone(i)])),
                ob: { ...(ah.single ? B.bbox(ah.single) : B.boundsOf(ah.items)) }, changed: false };
        return;
      }
      if (ah.single && ah.single.t === 'table'){
        const c = B.colEdgeAt(ah.single, w.x, w.y, 5 / S.view.z);
        if (c > 0){ B.g = { k:'col', id, it: ah.single, c, orig: ah.single.colW.slice(), x0: w.x }; return; }
      }
    }
    const it = B.hitTop(w.x, w.y);
    if (it){
      if ((e.ctrlKey || e.metaKey) && it.link){ api.shell.open(it.link); return; }
      const wasSel = S.sel.has(it.id);
      const chk = B.isTexty(it) ? B.checkAt(it, w.x, w.y) : -1;
      if (e.shiftKey){
        if (wasSel) B.expandGroup(it).forEach(m => S.sel.delete(m.id)); else B.selectItem(it, true);
        B.refreshUI(); B.draw();
        if (wasSel) return;
      } else if (!wasSel) B.selectItem(it, false);
      if (B.playing && B.playing.it !== it) B.stopVideo();
      if (B.viewing && B.viewing.it !== it) B.closeViewer();
      const movers = new Map(B.selected().map(i => [i.id, B.clone(i)]));
      for (const f of B.selected()) if (f.t === 'frame') for (const k of S.items) if (!k.locked && k.t !== 'frame' && !movers.has(k.id) && B.inFrame(f, k)) movers.set(k.id, B.clone(k));
      B.g = { k:'move', id, w0: w, s0: s, moved: false, clicked: it.id, wasSel, shift: e.shiftKey, dup: e.altKey, o: movers, chk };
      B.refreshUI(); B.draw();
      return;
    }
    const guide = B.guideAt(s.x, s.y);
    if (guide){ B.g = { k:'guide', id, guide, isNew: false, orig: guide.pos }; B.draw(); return; }
    B.closeOverlays();
    if (!e.shiftKey) S.sel.clear();
    B.g = { k:'marquee', id, s0: s, s1: s, base: new Set(S.sel) };
    B.refreshUI(); B.draw();
    return;
  }
  B.closeOverlays();
  if (tool === 'note' || tool === 'text'){ B.g = { k:'place', id, tool, w }; return; }
  if (tool === 'pen'){
    const it = { id: B.uid(), t:'pen', pts: [w.x, w.y], color: S.style.color, sw: S.style.sw };
    S.items.push(it); S.sel.clear();
    B.g = { k:'pen', id, it, last: s };
    B.draw();
    return;
  }
  if (tool === 'eraser'){ B.g = { k:'erase', id, n: 0 }; eraseAt(w); return; }
  const it = B.newItem(tool, w);
  if (tool === 'frame') S.items.unshift(it); else S.items.push(it);
  S.sel.clear();
  B.g = { k:'draw', id, it, w0: w, s0: s, moved: false };
});

canvas.addEventListener('pointermove', e => {
  const s = sp(e), w = B.toWorld(s.x, s.y);
  lastPt = { x: s.x, y: s.y, has: true };
  if (e.pointerType === 'touch' && touches.has(e.pointerId)) touches.set(e.pointerId, s);
  if (pinch){
    if (touches.size < 2) return;
    const [a, b] = [...touches.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, z = B.clampZ(pinch.v.z * d / pinch.d);
    S.view = { z, x: cx - ((pinch.cx - pinch.v.x) / pinch.v.z) * z, y: cy - ((pinch.cy - pinch.v.y) / pinch.v.z) * z };
    B.draw();
    return;
  }
  const G = B.g;
  if (!G){
    let c = null, hg = null;
    const strip = B.rulerAt(s.x, s.y);
    if (strip === 'h') c = 'ns-resize'; else if (strip === 'v') c = 'ew-resize';
    else if (B.crop){ const h = B.handleAt(B.boxHandles(B.crop.rect, true), s.x, s.y); c = h ? B.CUR[h] : 'move'; }
    else if (S.tool === 'select'){
      const ah = B.activeHandles();
      if (ah){
        const h = B.handleAt(ah.hs, s.x, s.y);
        if (h) c = B.CUR[h];
        else if (ah.single && ah.single.t === 'table' && B.colEdgeAt(ah.single, w.x, w.y, 5 / S.view.z) > 0) c = 'col-resize';
      }
      if (!c && inMinimap(s.x, s.y)) c = 'pointer';
      if (!c){
        const it = B.hitTop(w.x, w.y);
        if (it) c = (B.isTexty(it) && B.checkAt(it, w.x, w.y) >= 0) || (it.link && (e.ctrlKey || e.metaKey)) ? 'pointer' : 'move';
        else { hg = B.guideAt(s.x, s.y); if (hg) c = hg.axis === 'h' ? 'ns-resize' : 'ew-resize'; }
      }
    }
    if (hg !== B.hoverGuide){ B.hoverGuide = hg; B.draw(); }
    B.setCursor(c);
    return;
  }
  if (G.id !== e.pointerId) return;
  switch (G.k){
    case 'mini': minimapGo(s.x, s.y); break;
    case 'pan': S.view.x = G.vx + s.x - G.s0.x; S.view.y = G.vy + s.y - G.s0.y; B.draw(); break;
    case 'guide': G.guide.pos = Math.round(G.guide.axis === 'h' ? w.y : w.x); B.draw(); break;
    case 'col': {
      const it = G.it, px = G.orig.map(f => f * it.w), d = B.clamp(w.x - G.x0, 30 - px[G.c - 1], px[G.c] - 30);
      px[G.c - 1] += d; px[G.c] -= d;
      it.colW = px.map(v => v / it.w); B.fitTable(it); G.changed = true; B.draw();
      break;
    }
    case 'crop': {
      const f = B.crop.full, o = G.o, dx = w.x - G.w0.x, dy = w.y - G.w0.y;
      let r;
      if (G.h === 'move') r = { x: B.clamp(o.x + dx, f.x, f.x + f.w - o.w), y: B.clamp(o.y + dy, f.y, f.y + f.h - o.h), w: o.w, h: o.h };
      else {
        r = B.resizeBox(o, G.h, dx, dy, e.shiftKey);
        const x1 = Math.max(f.x, r.x), y1 = Math.max(f.y, r.y), x2 = Math.min(f.x + f.w, r.x + r.w), y2 = Math.min(f.y + f.h, r.y + r.h);
        r = { x: x1, y: y1, w: Math.max(8, x2 - x1), h: Math.max(8, y2 - y1) };
      }
      B.crop.rect = r; B.draw();
      break;
    }
    case 'move': {
      if (!G.moved){
        if (Math.hypot(s.x - G.s0.x, s.y - G.s0.y) < 4) return;
        G.moved = true;
        if (G.dup){ B.duplicateSel(0, 0, false); G.o = new Map(B.selected().map(i => [i.id, B.clone(i)])); B.refreshUI(); }
      }
      let dx = w.x - G.w0.x, dy = w.y - G.w0.y;
      if (e.shiftKey){ if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const base = [...G.o.values()];
      const snapped = e.ctrlKey || e.metaKey || e.shiftKey ? { dx, dy, guides: [] } : B.snapMove(base, dx, dy);
      B.snapGuides = snapped.guides;
      for (const [iid, o] of G.o){ const it = B.byId(iid); if (it) B.setFrom(it, o, snapped.dx, snapped.dy); }
      B.draw();
      break;
    }
    case 'resize': {
      G.changed = true;
      const dx = w.x - G.w0.x, dy = w.y - G.w0.y;
      if (G.single && B.isLine(G.single)){
        const it = G.single, o = G.o.get(it.id), first = G.h === 'p1', ax = first ? o.x2 : o.x1, ay = first ? o.y2 : o.y1;
        let x = w.x, y = w.y;
        if (e.shiftKey){ const st = Math.PI / 4, a = Math.round(Math.atan2(y - ay, x - ax) / st) * st, L = Math.hypot(x - ax, y - ay); x = ax + Math.cos(a) * L; y = ay + Math.sin(a) * L; }
        if (first){ it.x1 = x; it.y1 = y; } else { it.x2 = x; it.y2 = y; }
      } else if (G.single){
        const it = G.single, o = G.o.get(it.id);
        const keep = it.t === 'text' ? true : B.keepsAspect(it) ? !e.shiftKey : e.shiftKey;
        B.applyBox(it, o, G.ob, B.resizeBox(G.ob, G.h, dx, dy, keep), G.h);
      } else B.scaleGroup(G.items, G.o, G.ob, B.resizeBox(G.ob, G.h, dx, dy, !e.shiftKey));
      B.draw();
      break;
    }
    case 'marquee': {
      G.s1 = s;
      const a = B.toWorld(Math.min(G.s0.x, s.x), Math.min(G.s0.y, s.y)), b = B.toWorld(Math.max(G.s0.x, s.x), Math.max(G.s0.y, s.y));
      S.sel = new Set(G.base);
      for (const it of S.items){
        if (it.locked) continue;
        const q = B.bbox(it);
        const hit = it.t === 'frame' ? (q.x >= a.x && q.x + q.w <= b.x && q.y >= a.y && q.y + q.h <= b.y) : (q.x <= b.x && q.x + q.w >= a.x && q.y <= b.y && q.y + q.h >= a.y);
        if (hit) B.expandGroup(it).forEach(m => S.sel.add(m.id));
      }
      B.draw();
      break;
    }
    case 'draw': {
      const it = G.it;
      if (!G.moved){ if (Math.hypot(s.x - G.s0.x, s.y - G.s0.y) < 4) return; G.moved = true; }
      if (B.isLine(it)){
        let x = w.x, y = w.y;
        if (e.shiftKey){ const st = Math.PI / 4, a = Math.round(Math.atan2(y - it.y1, x - it.x1) / st) * st, L = Math.hypot(x - it.x1, y - it.y1); x = it.x1 + Math.cos(a) * L; y = it.y1 + Math.sin(a) * L; }
        it.x2 = x; it.y2 = y;
      } else {
        let dw = w.x - G.w0.x, dh = w.y - G.w0.y;
        if (e.shiftKey){ const m = Math.max(Math.abs(dw), Math.abs(dh)); dw = Math.sign(dw || 1) * m; dh = Math.sign(dh || 1) * m; }
        it.x = Math.min(G.w0.x, G.w0.x + dw); it.y = Math.min(G.w0.y, G.w0.y + dh); it.w = Math.abs(dw); it.h = Math.abs(dh);
      }
      B.draw();
      break;
    }
    case 'pen': {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ce of (evs.length ? evs : [e])){
        const q = sp(ce);
        if (Math.hypot(q.x - G.last.x, q.y - G.last.y) < 2) continue;
        const ww = B.toWorld(q.x, q.y);
        G.it.pts.push(ww.x, ww.y); G.last = q;
      }
      B.draw();
      break;
    }
    case 'erase': eraseAt(w); break;
  }
});

function onUp(e){
  if (e.pointerType === 'touch'){ touches.delete(e.pointerId); if (pinch){ if (touches.size < 2){ pinch = null; B.scheduleSave(); } return; } }
  const G = B.g;
  if (!G || G.id !== e.pointerId) return;
  B.g = null; B.snapGuides = [];
  const s = sp(e);
  switch (G.k){
    case 'pan': B.scheduleSave(); break;
    case 'guide': {
      const g = G.guide, L = B.leftEdge();
      const back = g.axis === 'h' ? s.y <= B.TOP + B.RULER : s.x <= L + B.RULER;
      if (back) S.guides = S.guides.filter(x => x !== g);
      B.scheduleSave();
      break;
    }
    case 'col': if (G.changed) B.commit(); break;
    case 'crop': break;
    case 'move':
      if (G.moved) B.commit();
      else {
        const it = B.byId(G.clicked);
        if (it && G.chk >= 0 && !G.shift){ B.toggleCheck(it, G.chk); B.commit(); }
        else if (!G.shift && G.wasSel && S.sel.size > 1 && it){ B.selectItem(it, false); B.refreshUI(); }
      }
      break;
    case 'resize': if (G.changed) B.commit(); break;
    case 'marquee': B.refreshUI(); break;
    case 'place':
      if (G.tool === 'note'){
        const it = { id: B.uid(), t:'note', x: G.w.x - 100, y: G.w.y - 100, w: 200, h: 200, text: '', color: S.style.noteColor };
        S.items.push(it); B.setTool('select'); B.startEdit(it, true);
      } else newTextAt(G.w);
      break;
    case 'draw': {
      const it = G.it;
      if (!G.moved){
        if (B.isLine(it)) it.x2 = it.x1 + 160;
        else {
          const sz = it.t === 'frame' ? [800, 600] : it.t === 'rect' ? [180, 110] : [150, 150];
          it.x = G.w0.x - sz[0] / 2; it.y = G.w0.y - sz[1] / 2; it.w = sz[0]; it.h = sz[1];
        }
      } else if (!B.isLine(it)){ it.w = Math.max(it.w, 8); it.h = Math.max(it.h, 8); }
      S.sel = new Set([it.id]);
      B.setTool('select');
      B.commit();
      break;
    }
    case 'pen': B.commit(); break;
    case 'erase': if (G.n) B.commit(); break;
  }
  B.setCursor(); B.draw();
}
canvas.addEventListener('pointerup', onUp);
canvas.addEventListener('pointercancel', onUp);
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('dblclick', e => {
  if (S.tool !== 'select' || B.crop) return;
  if (B.rulerAt(e.clientX, e.clientY)) return;
  const w = B.toWorld(e.clientX, e.clientY), it = B.hitTop(w.x, w.y);
  if (!it){ newTextAt(w); return; }
  if (it.t === 'video') B.playVideo(it);
  else if (it.t === 'doc' || it.t === 'model') B.openViewer(it);
  else if (it.t === 'table'){ const c = B.cellAt(it, w.x, w.y); if (c) B.startEdit(it, false, c); }
  else if (it.t === 'frame') B.renameFrame(it);
  else if (B.isTexty(it)){ if (B.checkAt(it, w.x, w.y) < 0) B.startEdit(it, false); }
  else if (it.t === 'image') B.startCrop(it);
});
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  if (e.shiftKey && !e.ctrlKey && !e.metaKey){ S.view.x -= (e.deltaX || e.deltaY); B.draw(); B.scheduleSave(); return; }
  if (S.mac && !e.ctrlKey && !e.metaKey){ S.view.x -= e.deltaX; S.view.y -= e.deltaY; B.draw(); B.scheduleSave(); return; } // Mac: two fingers pan, pinch or Command zooms
  let dy = e.deltaY;
  if (e.deltaMode === 1) dy *= 32;
  B.zoomAt(e.clientX, e.clientY, S.view.z * Math.exp(-dy * (e.ctrlKey && !e.metaKey ? 0.01 : 0.0016)));
}, { passive: false });
['gesturestart', 'gesturechange'].forEach(n => document.addEventListener(n, e => e.preventDefault()));

/* ---------- keyboard ---------- */
const isTyping = () => { const t = document.activeElement; return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable); };
B.isTyping = isTyping;
const TOOLKEYS = { KeyV:'select', KeyH:'hand', KeyN:'note', KeyT:'text', KeyR:'rect', KeyO:'ellipse', KeyD:'diamond', KeyG:'triangle', KeyA:'arrow', KeyL:'line', KeyP:'pen', KeyE:'eraser', KeyF:'frame' };
window.addEventListener('keydown', e => {
  if (isTyping() || B.modalOpen()) return;
  const mod = e.ctrlKey || e.metaKey, c = e.code;
  if (c === 'Space'){ e.preventDefault(); if (!spaceDown){ spaceDown = true; B.setCursor(); } return; }
  if (mod){
    let used = true;
    if (c === 'KeyZ') e.shiftKey ? B.redo() : B.undo();
    else if (c === 'KeyY') B.redo();
    else if (c === 'KeyA') B.selectAll();
    else if (c === 'KeyD') B.duplicateSel(24, 24, true);
    else if (c === 'KeyG'){ if (e.shiftKey){ if (B.ungroupSel()) B.commit(); } else if (B.groupSel()) B.commit(); }
    else if (c === 'KeyL'){ if (e.shiftKey) B.unlockAll(); else B.lockSel(true); }
    else if (c === 'KeyK' || c === 'KeyF') B.openPalette();
    else if (c === 'KeyS') B.exportBoardFile();
    else if (c === 'KeyE') B.exportImage('png');
    else if (c === 'KeyP') B.printBoard();
    else if (c === 'KeyT') B.newBoard();
    else if (c === 'KeyW') B.closeTab(S.board && S.board.id);
    else if (c === 'KeyB') B.toggleSidebar();
    else if (c === 'KeyC' && e.shiftKey) B.copyAsImage();
    else if (c === 'KeyC' && e.altKey){ if (B.copyStyle()) B.toast('Style copied'); }
    else if (c === 'KeyV' && e.altKey){ if (!B.pasteStyle()) B.toast('Copy a style first with Ctrl Alt C'); }
    else if (c === 'Digit0') B.zoomCenter(1);
    else if (c === 'Equal') B.zoomCenter(S.view.z * 1.25);
    else if (c === 'Minus') B.zoomCenter(S.view.z / 1.25);
    else used = false;
    if (used) e.preventDefault();
    return;
  }
  if (e.altKey) return;
  if (e.shiftKey && c === 'Digit1'){ e.preventDefault(); B.fitView(); return; }
  if (c === 'Delete' || c === 'Backspace'){ e.preventDefault(); B.deleteSel(); return; }
  if (c === 'Escape'){
    if (B.popupOpen()){ B.closePopups(); return; }
    if (B.crop){ B.cancelCrop(); return; }
    cancelGesture();
    if (B.playing || B.viewing){ B.closeOverlays(); return; }
    S.sel.clear(); B.setTool('select'); B.refreshUI(); B.draw();
    return;
  }
  if (c === 'Enter'){
    if (B.crop){ e.preventDefault(); B.applyCrop(); return; }
    const s = B.selected();
    if (s.length === 1){
      const it = s[0];
      e.preventDefault();
      if (it.t === 'video') B.playVideo(it);
      else if (it.t === 'doc' || it.t === 'model') B.openViewer(it);
      else if (it.t === 'table') B.startEdit(it, false, { r: 0, c: 0 });
      else if (B.isTexty(it)) B.startEdit(it, false);
    }
    return;
  }
  if (c === 'BracketRight'){ e.shiftKey ? B.toFront() : B.forward(); return; }
  if (c === 'BracketLeft'){ e.shiftKey ? B.toBack() : B.backward(); return; }
  if (c.startsWith('Arrow') && S.sel.size){
    e.preventDefault();
    const d = e.shiftKey ? 10 : 1, dx = c === 'ArrowLeft' ? -d : c === 'ArrowRight' ? d : 0, dy = c === 'ArrowUp' ? -d : c === 'ArrowDown' ? d : 0;
    B.selected().filter(B.selectable).forEach(it => B.translate(it, dx, dy));
    B.commit();
    return;
  }
  if (!e.shiftKey && TOOLKEYS[c]){ e.preventDefault(); B.setTool(TOOLKEYS[c]); return; }
  if (c === 'KeyI'){ B.pickFiles(); return; }
  if (c === 'KeyM'){ B.setUI('minimap', !S.ui.minimap); return; }
  if (c === 'KeyU'){ B.setUI('ruler', !S.ui.ruler); return; }
  if (c === 'Slash' && e.shiftKey){ B.toggleHelp(); return; }
});
window.addEventListener('keyup', e => { if (e.code === 'Space'){ spaceDown = false; B.setCursor(); } });
window.addEventListener('blur', () => { spaceDown = false; B.setCursor(); });
window.addEventListener('resize', () => B.draw());

/* ---------- clipboard ---------- */
function copySel(e){
  const sel = B.selected();
  if (!sel.length) return false;
  clip = { token: B.uid(), board: S.board.id, items: B.cloneAll(sel), n: 0 };
  e.clipboardData.setData('text/plain', 'blackbox:' + clip.token);
  e.preventDefault();
  return true;
}
async function pasteClip(){
  const same = clip.board === S.board.id;
  clip.n++;
  const out = [], gmap = new Map();
  for (const o of clip.items){
    const c = B.clone(o); c.id = B.uid();
    if (c.g){ if (!gmap.has(c.g)) gmap.set(c.g, B.uid()); c.g = gmap.get(c.g); }
    out.push(c);
  }
  if (!same){
    for (const c of out) for (const key of ['file', 'poster']){
      if (!c[key]) continue;
      try {
        const res = await fetch(api.media.url(clip.board, c[key]));
        if (!res.ok) throw new Error('locked');
        c[key] = (await api.media.importBuffer(S.board.id, await res.arrayBuffer(), B.extOf(c[key]) || 'png')).file;
      } catch (err){ c[key] = null; }
    }
  }
  const valid = out.filter(c => !B.isMedia(c) || c.file);
  if (!valid.length) return;
  if (same) valid.forEach(c => B.translate(c, 24 * clip.n, 24 * clip.n));
  else { const b = B.boundsOf(valid), ctr = B.viewCenter(); valid.forEach(c => B.translate(c, ctr.x - (b.x + b.w / 2), ctr.y - (b.y + b.h / 2))); }
  S.items.push(...valid);
  S.sel = new Set(valid.map(c => c.id));
  B.setTool('select');
  B.commit();
}
const IMG_URL = /^https?:\/\/\S+\.(png|jpe?g|jfif|gif|webp|avif|svg|bmp)(\?\S*)?$/i;
document.addEventListener('copy', e => { if (!isTyping()) copySel(e); });
document.addEventListener('cut', e => { if (!isTyping() && copySel(e)) B.deleteSel(); });
document.addEventListener('paste', async e => {
  if (isTyping() || B.modalOpen() || !S.board) return;
  e.preventDefault();
  const cd = e.clipboardData, files = [...cd.files];
  if (files.length){ await B.addFiles(files, B.lastPointer()); return; }
  const txt = cd.getData('text/plain') || '';
  if (clip && txt === 'blackbox:' + clip.token){ await pasteClip(); return; }
  const t = txt.trim();
  if (!t){
    const m = /<img[^>]+src\s*=\s*["']([^"']+)["']/i.exec(cd.getData('text/html') || '');
    if (m){ const u = m[1].replace(/&amp;/g, '&'); if (u.startsWith('data:')) await B.addDataUrl(u, B.lastPointer()); else await B.addUrl(u, B.lastPointer()); }
    return;
  }
  if (t.startsWith('data:image/')){ await B.addDataUrl(t, B.lastPointer()); return; }
  if (IMG_URL.test(t)){ if (await B.addUrl(t, B.lastPointer())) return; }
  B.addText(txt, B.lastPointer());
});

/* ---------- drag and drop ---------- */
const dropZone = e => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; };
window.addEventListener('dragenter', dropZone);
window.addEventListener('dragover', dropZone);
window.addEventListener('drop', async e => {
  e.preventDefault();
  const dt = e.dataTransfer;
  if (!dt || !S.board || B.modalOpen()) return;
  const overCanvas = e.clientY > B.TOP && e.clientX > B.leftEdge();
  const pt = overCanvas ? B.toWorld(e.clientX, e.clientY) : B.viewCenter();
  // read everything synchronously: the DataTransfer is emptied once this handler yields
  const files = [...dt.files];
  const html = dt.getData('text/html') || '', uri = dt.getData('text/uri-list') || '', plain = dt.getData('text/plain') || '';
  if (files.length){ await B.addFiles(files, pt); return; }
  let url = null;
  const m = /<img[^>]+src\s*=\s*["']([^"']+)["']/i.exec(html);
  if (m) url = m[1].replace(/&amp;/g, '&');
  if (!url){ const first = (uri || plain).split(/\r?\n/).map(s => s.trim()).find(s => s && !s.startsWith('#')); if (first && /^(https?:\/\/|data:image\/)/i.test(first)) url = first; }
  if (url){
    if (url.startsWith('data:')){ await B.addDataUrl(url, pt); return; }
    if (await B.addUrl(url, pt)) return;
    if (!m){ B.addText(url, pt); }
    return;
  }
  if (plain.trim()) B.addText(plain, pt);
});
})();

/* Safari on a Mac: pinch on the trackpad arrives as gesture events */
(() => {
  const S = B.S; let z0 = 1;
  document.addEventListener('gesturestart', e => { e.preventDefault(); z0 = S.view.z; }, { passive: false });
  document.addEventListener('gesturechange', e => { e.preventDefault(); if (S.board) B.zoomAt(e.clientX, e.clientY, z0 * e.scale); }, { passive: false });
  document.addEventListener('gestureend', e => e.preventDefault(), { passive: false });
})();
