'use strict';
/* render: canvas painting, rulers and guides, minimap, overlays, export */
(() => {
const B = window.B, S = B.S;
const canvas = document.getElementById('c'), ctx = canvas.getContext('2d');
B.canvas = canvas; B.ctx = ctx;
B.snapGuides = [];
B.RULER = 22;
B.TOP = 40;
B.leftEdge = () => S.ui.sidebar && !S.solo ? 244 : 0;
B.ICONS = {};

let raf = 0;
B.draw = () => { if (!raf) raf = requestAnimationFrame(paint); };

function rr(c, x, y, w, h, r){
  c.beginPath();
  if (c.roundRect) c.roundRect(x, y, w, h, r);
  else { c.moveTo(x+r,y); c.arcTo(x+w,y,x+w,y+h,r); c.arcTo(x+w,y+h,x,y+h,r); c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.closePath(); }
}
B.rr = rr;
function shapePath(c, t, x, y, w, h, radius){
  if (t === 'ellipse'){ c.beginPath(); c.ellipse(x + w/2, y + h/2, w/2, h/2, 0, 0, Math.PI*2); }
  else if (t === 'triangle'){ c.beginPath(); c.moveTo(x + w/2, y); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.closePath(); }
  else if (t === 'diamond'){ c.beginPath(); c.moveTo(x + w/2, y); c.lineTo(x + w, y + h/2); c.lineTo(x + w/2, y + h); c.lineTo(x, y + h/2); c.closePath(); }
  else rr(c, x, y, w, h, Math.max(0, Math.min(radius || 0, w / 2, h / 2)));
}
const dashOf = it => it.dash === 1 ? [10, 7].map(v => v * it.sw / 3) : it.dash === 2 ? [2, 6].map(v => v * it.sw / 3) : [];

/* ---------- icons ---------- */
const iconCache = new Map();
B.iconImage = (name, color, sw) => {
  const key = name + '|' + color + '|' + (sw || 2);
  let e = iconCache.get(key);
  if (e) return e;
  const def = B.ICONS[name];
  const img = new Image();
  e = { img, ok: false };
  if (def){
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${sw || 2}" stroke-linecap="round" stroke-linejoin="round">${def[0]}</svg>`;
    img.onload = () => { e.ok = true; B.draw(); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  iconCache.set(key, e);
  return e;
};

/* ---------- text ---------- */
function drawText(c, it, baseColor){
  if (!it.text) return;
  const g = B.textGeom(it), size = g.size, lh = g.lh, box = g.box;
  const col = it.tcolor ? B.col(it.tcolor) : baseColor;
  const list = it.list, align = list ? 'left' : g.align, alpha = c.globalAlpha;
  c.font = B.font(size, it);
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  for (let i = 0; i < g.lines.length; i++){
    const ln = g.lines[i], y = g.y0 + i * lh + lh / 2;
    const w = c.measureText(ln.s).width;
    const tx = align === 'left' ? box.x + g.indent : align === 'right' ? box.x + box.w - w : box.x + box.w / 2 - w / 2;
    if (it.hl && ln.s.trim()){
      c.globalAlpha = alpha * 0.9; c.fillStyle = B.hlFill(it.hl);
      c.fillRect(tx - size * 0.1, y - lh * 0.43, w + size * 0.2, lh * 0.86);
      c.globalAlpha = alpha;
    }
    if (list && ln.first){
      c.fillStyle = col;
      if (list === 'bullet'){ c.beginPath(); c.arc(box.x + size * 0.5, y, size * 0.15, 0, Math.PI * 2); c.fill(); }
      else if (list === 'number'){ c.textAlign = 'right'; c.fillText((ln.p + 1) + '.', box.x + g.indent - size * 0.32, y); c.textAlign = 'left'; }
      else if (list === 'check'){
        const s = size * 0.82, bx = box.x + size * 0.1, by = y - s / 2;
        rr(c, bx, by, s, s, s * 0.2);
        if (ln.done){
          c.fillStyle = B.T().acc; c.fill();
          c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1, s * 0.13); c.lineCap = 'round'; c.lineJoin = 'round';
          c.beginPath(); c.moveTo(bx + s * 0.24, by + s * 0.53); c.lineTo(bx + s * 0.43, by + s * 0.72); c.lineTo(bx + s * 0.77, by + s * 0.3); c.stroke();
        } else { c.strokeStyle = col; c.globalAlpha = alpha * 0.6; c.lineWidth = Math.max(1, s * 0.09); c.stroke(); c.globalAlpha = alpha; }
      }
    }
    c.globalAlpha = ln.done ? alpha * 0.5 : alpha;
    c.fillStyle = col;
    c.fillText(ln.s, tx, y);
    if (it.underline && ln.s.trim()) c.fillRect(tx, y + size * 0.42, w, Math.max(1, size * 0.06));
    if ((it.strike || ln.done) && ln.s.trim()) c.fillRect(tx, y - size * 0.02, w, Math.max(1, size * 0.06));
    c.globalAlpha = alpha;
  }
}
const editingText = it => B.editing && B.editing.it === it && !B.editing.cell;

/* ---------- pictures ---------- */
function picPath(c, it, x, y, w, h){ shapePath(c, it.mask || 'rect', x, y, w, h, it.radius || 0); }
function softShadow(c, it, k){
  const BIG = 30000;
  c.save();
  c.shadowColor = 'rgba(0,0,0,.38)'; c.shadowBlur = 18 * k; c.shadowOffsetX = BIG; c.shadowOffsetY = 6 * k;
  c.translate(-BIG / k, 0);
  picPath(c, it, it.x, it.y, it.w, it.h);
  c.fillStyle = '#000'; c.fill();
  c.restore();
}
function drawSource(c, it, img, sx, sy, sw, sh, x, y, w, h){
  c.imageSmoothingQuality = 'high';
  const fx = it.flipX ? -1 : 1, fy = it.flipY ? -1 : 1;
  if (fx < 0 || fy < 0){
    c.save(); c.translate(x + w / 2, y + h / 2); c.scale(fx, fy);
    c.drawImage(img, sx, sy, sw, sh, -w / 2, -h / 2, w, h); c.restore();
  } else c.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}
function drawPic(c, it, img, k){
  const nw = img.naturalWidth || img.videoWidth || img.width, nh = img.naturalHeight || img.videoHeight || img.height;
  if (!nw || !nh) return;
  const cr = it.crop || { l: 0, t: 0, r: 1, b: 1 };
  if (it.shadow) softShadow(c, it, k);
  c.save();
  if (it.mask || it.radius > 0){ picPath(c, it, it.x, it.y, it.w, it.h); c.clip(); }
  if (it.gray) c.filter = 'grayscale(1)';
  drawSource(c, it, img, cr.l * nw, cr.t * nh, (cr.r - cr.l) * nw, (cr.b - cr.t) * nh, it.x, it.y, it.w, it.h);
  c.restore();
  if (it.outline){
    picPath(c, it, it.x, it.y, it.w, it.h);
    c.lineWidth = it.ow || 3; c.lineJoin = 'round'; c.strokeStyle = B.col(it.oc || 'ink'); c.stroke();
  }
}
function placeholder(c, it, label){
  const t = B.T();
  c.fillStyle = t.ph; c.fillRect(it.x, it.y, it.w, it.h);
  const s = Math.max(9, Math.min(15, it.w / 14));
  c.font = B.font(s, null); c.fillStyle = B.contrast(t.ph); c.globalAlpha *= 0.6;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(label, it.x + it.w / 2, it.y + it.h / 2);
}

function drawTable(c, it){
  const g = B.tableGeom(it);
  c.save();
  rr(c, it.x, it.y, it.w, g.h, 4); c.fillStyle = '#ffffff'; c.fill();
  c.save(); rr(c, it.x, it.y, it.w, g.h, 4); c.clip();
  if (it.header !== false){ c.fillStyle = '#eef0f3'; c.fillRect(it.x, it.y, it.w, g.rowH[0]); }
  c.textBaseline = 'middle'; c.textAlign = 'left';
  const ec = B.editing && B.editing.it === it ? B.editing.cell : null;
  for (let r = 0; r < it.rows; r++){
    const head = it.header !== false && r === 0;
    c.font = B.font(g.size, it, head);
    c.fillStyle = it.tcolor ? B.col(it.tcolor) : '#1d1f22';
    for (let col = 0; col < it.cols; col++){
      if (ec && ec.r === r && ec.c === col) continue;
      const ls = g.lines[r][col];
      c.save(); c.beginPath(); c.rect(it.x + g.colX[col], it.y + g.rowY[r], g.colWpx[col], g.rowH[r]); c.clip();
      let y = it.y + g.rowY[r] + g.pad + g.lh / 2;
      for (const s of ls){ c.fillText(s, it.x + g.colX[col] + g.pad, y); y += g.lh; }
      c.restore();
    }
  }
  c.restore();
  c.strokeStyle = '#c4c8cf'; c.lineWidth = 1;
  c.beginPath();
  for (let i = 1; i < it.cols; i++){ c.moveTo(it.x + g.colX[i], it.y); c.lineTo(it.x + g.colX[i], it.y + g.h); }
  for (let i = 1; i < it.rows; i++){ c.moveTo(it.x, it.y + g.rowY[i]); c.lineTo(it.x + it.w, it.y + g.rowY[i]); }
  c.stroke();
  rr(c, it.x, it.y, it.w, g.h, 4); c.strokeStyle = '#aeb3bb'; c.stroke();
  c.restore();
}

function drawItem(c, it, k, live){
  const op = it.op === undefined ? 1 : it.op;
  if (op <= 0.01) return;
  c.save();
  c.globalAlpha = op;
  switch (it.t){
    case 'frame': {
      c.save(); c.shadowColor = 'rgba(0,0,0,.18)'; c.shadowBlur = 10 * k; c.shadowOffsetY = 2 * k;
      c.fillStyle = it.bg || '#ffffff'; c.fillRect(it.x, it.y, it.w, it.h); c.restore();
      c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 1 / Math.max(k, 0.0001) * (window.devicePixelRatio || 1); c.strokeRect(it.x, it.y, it.w, it.h);
      break;
    }
    case 'note': {
      const fill = B.noteFill(it.color);
      c.save(); c.shadowColor = 'rgba(0,0,0,.28)'; c.shadowBlur = 9 * k; c.shadowOffsetY = 3 * k;
      c.fillStyle = fill; rr(c, it.x, it.y, it.w, it.h, 2); c.fill(); c.restore();
      if (!(live && editingText(it))) drawText(c, it, B.contrast(fill));
      break;
    }
    case 'rect': case 'ellipse': case 'diamond': case 'triangle': {
      if (it.w <= 0 || it.h <= 0) break;
      const col = B.col(it.color);
      shapePath(c, it.t, it.x, it.y, it.w, it.h, 6);
      if (it.fill === 2){ c.fillStyle = col; c.fill(); }
      else if (it.fill === 1){ c.save(); c.globalAlpha = op * 0.2; c.fillStyle = col; c.fill(); c.restore(); }
      if (it.sw > 0){ c.setLineDash(dashOf(it)); c.lineWidth = it.sw; c.strokeStyle = col; c.lineJoin = 'round'; c.stroke(); c.setLineDash([]); }
      if (!(live && editingText(it))) drawText(c, it, it.fill === 2 ? B.contrast(col) : B.inkColor());
      break;
    }
    case 'text': if (!(live && editingText(it))) drawText(c, it, B.col(it.color)); break;
    case 'line': case 'arrow': {
      const col = B.col(it.color);
      c.strokeStyle = col; c.lineWidth = it.sw; c.lineCap = 'round'; c.lineJoin = 'round';
      c.setLineDash(dashOf(it));
      c.beginPath(); c.moveTo(it.x1, it.y1); c.lineTo(it.x2, it.y2); c.stroke();
      c.setLineDash([]);
      const head = (x, y, a) => {
        const L = Math.max(10, it.sw * 4);
        c.beginPath(); c.moveTo(x - L * Math.cos(a - 0.45), y - L * Math.sin(a - 0.45)); c.lineTo(x, y); c.lineTo(x - L * Math.cos(a + 0.45), y - L * Math.sin(a + 0.45)); c.stroke();
      };
      if (it.x1 !== it.x2 || it.y1 !== it.y2){
        const a = Math.atan2(it.y2 - it.y1, it.x2 - it.x1);
        if (it.a2) head(it.x2, it.y2, a);
        if (it.a1) head(it.x1, it.y1, a + Math.PI);
      }
      break;
    }
    case 'pen': {
      const col = B.col(it.color), p = it.pts;
      if (p.length === 2){ c.beginPath(); c.arc(p[0], p[1], it.sw / 2, 0, Math.PI * 2); c.fillStyle = col; c.fill(); break; }
      c.strokeStyle = col; c.lineWidth = it.sw; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length - 2; i += 2) c.quadraticCurveTo(p[i], p[i+1], (p[i] + p[i+2]) / 2, (p[i+1] + p[i+3]) / 2);
      c.lineTo(p[p.length-2], p[p.length-1]); c.stroke();
      break;
    }
    case 'icon': {
      const e = B.iconImage(it.name, B.col(it.color), it.isw);
      if (e.ok) c.drawImage(e.img, it.x, it.y, it.w, it.h);
      break;
    }
    case 'table': drawTable(c, it); break;
    case 'image': case 'video': {
      const a = B.asset(it.t === 'video' ? it.poster : it.file);
      const hidden = live && it.t === 'video' && B.playing && B.playing.it === it;
      if (hidden) break;
      if (a && a.ok) drawPic(c, it, a.img, k);
      else placeholder(c, it, a && a.err ? 'File not found' : 'Loading');
      if (it.t === 'video'){
        const r = Math.max(13, Math.min(30, Math.min(it.w, it.h) * 0.11)), cx = it.x + it.w / 2, cy = it.y + it.h / 2;
        c.globalAlpha = op * 0.82;
        c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fillStyle = 'rgba(12,12,14,.72)'; c.fill();
        c.beginPath(); c.moveTo(cx - r * 0.3, cy - r * 0.42); c.lineTo(cx + r * 0.48, cy); c.lineTo(cx - r * 0.3, cy + r * 0.42); c.closePath(); c.fillStyle = '#fff'; c.fill();
      }
      break;
    }
    case 'doc': case 'model': {
      if (live && B.viewing && B.viewing.it === it) break;
      const a = it.t === 'doc' ? B.docImage(it) : B.asset(it.poster);
      c.save(); c.shadowColor = 'rgba(0,0,0,.25)'; c.shadowBlur = 10 * k; c.shadowOffsetY = 3 * k;
      c.fillStyle = it.t === 'doc' ? '#ffffff' : '#2b2c30'; c.fillRect(it.x, it.y, it.w, it.h); c.restore();
      if (a && a.ok){ c.imageSmoothingQuality = 'high'; c.drawImage(a.img, it.x, it.y, it.w, it.h); }
      else { c.fillStyle = '#9aa0a8'; c.font = B.font(Math.max(10, Math.min(18, it.w / 12)), null); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(a && a.err ? 'File not found' : 'Loading', it.x + it.w / 2, it.y + it.h / 2); }
      break;
    }
  }
  c.restore();
}
B.drawItem = drawItem;

function drawGrid(W, H){
  const { x: ox, y: oy, z } = S.view, dark = B.darkBoard();
  let step = 24;
  while (step * z < 15) step *= 2;
  while (step * z > 60) step /= 2;
  const s = step * z;
  const i0 = Math.floor(-ox / s), j0 = Math.floor(-oy / s), i1 = Math.ceil((W - ox) / s), j1 = Math.ceil((H - oy) / s);
  const mod5 = n => ((n % 5) + 5) % 5 === 0;
  ctx.fillStyle = dark ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.13)';
  for (let i = i0; i <= i1; i++){
    const x = Math.round(i * s + ox);
    for (let j = j0; j <= j1; j++){ if (mod5(i) && mod5(j)) continue; ctx.fillRect(x - 1, Math.round(j * s + oy) - 1, 2, 2); }
  }
  ctx.fillStyle = dark ? 'rgba(255,255,255,.2)' : 'rgba(0,0,0,.26)';
  for (let i = Math.ceil(i0 / 5) * 5; i <= i1; i += 5){
    const x = Math.round(i * s + ox);
    for (let j = Math.ceil(j0 / 5) * 5; j <= j1; j += 5){ const y = Math.round(j * s + oy); ctx.fillRect(x - 4, y - 0.5, 9, 1); ctx.fillRect(x - 0.5, y - 4, 1, 9); }
  }
}

/* ---------- handles ---------- */
B.CUR = { nw:'nwse-resize', se:'nwse-resize', ne:'nesw-resize', sw:'nesw-resize', n:'ns-resize', s:'ns-resize', e:'ew-resize', w:'ew-resize', p1:'crosshair', p2:'crosshair' };
B.boxHandles = (b, withEdges) => {
  const { x: ox, y: oy, z } = S.view;
  const l = b.x * z + ox, t = b.y * z + oy, r = l + b.w * z, bt = t + b.h * z, cx = (l + r) / 2, cy = (t + bt) / 2;
  const hs = [{ n:'nw', x:l, y:t }, { n:'ne', x:r, y:t }, { n:'se', x:r, y:bt }, { n:'sw', x:l, y:bt }];
  if (withEdges){
    if (r - l > 44) hs.push({ n:'n', x:cx, y:t }, { n:'s', x:cx, y:bt });
    if (bt - t > 44) hs.push({ n:'e', x:r, y:cy }, { n:'w', x:l, y:cy });
  }
  return hs;
};
B.handlesOf = it => {
  const { x: ox, y: oy, z } = S.view;
  if (B.isLine(it)) return [{ n:'p1', x: it.x1 * z + ox, y: it.y1 * z + oy }, { n:'p2', x: it.x2 * z + ox, y: it.y2 * z + oy }];
  if (it.t === 'table'){ const cy = (it.y + it.h / 2) * z + oy; return [{ n:'e', x: (it.x + it.w) * z + ox, y: cy }, { n:'w', x: it.x * z + ox, y: cy }]; }
  return B.boxHandles(B.bbox(it), !B.keepsAspect(it));
};
B.handleAt = (hs, sx, sy) => { for (const h of hs) if (Math.abs(sx - h.x) <= 9 && Math.abs(sy - h.y) <= 9) return h.n; return null; };
B.activeHandles = () => {
  const sel = B.selected().filter(B.selectable);
  if (B.editing || B.crop || !sel.length) return null;
  if (B.g && B.g.k === 'move' && B.g.moved) return null;
  if (sel.length === 1) return { items: sel, hs: B.handlesOf(sel[0]), single: sel[0] };
  return { items: sel, hs: B.boxHandles(B.boundsOf(sel), false), single: null };
};

function pill(text, x, y, alignRight){
  ctx.font = `600 11px ${B.FONT}`;
  const w = ctx.measureText(text).width + 12;
  const px = alignRight ? x - w : x;
  ctx.fillStyle = 'rgba(20,20,22,.78)'; rr(ctx, px, y, w, 18, 9); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, px + 6, y + 9.5);
}
function drawOverlay(W, H){
  const sel = B.selected(), t = B.T(), { x: ox, y: oy, z } = S.view, ink = B.inkColor();
  // frame names and media badges
  for (const it of S.items){
    if (it.t === 'frame'){
      const x = it.x * z + ox, y = it.y * z + oy;
      if (x > W || y > H + 20 || x + it.w * z < 0) continue;
      ctx.font = `600 12px ${B.FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.globalAlpha = S.sel.has(it.id) ? 1 : 0.7; ctx.fillStyle = S.sel.has(it.id) ? t.acc : ink;
      ctx.fillText(it.name || 'Frame', x + 1, y - 7); ctx.globalAlpha = 1;
    } else if ((it.t === 'doc' || it.t === 'model') && !(B.viewing && B.viewing.it === it)){
      const r = (it.x + it.w) * z + ox - 6, b = (it.y + it.h) * z + oy - 24;
      if (it.w * z > 70) pill(it.t === 'doc' ? `${(it.kind || 'pdf').toUpperCase()}  ${(it.page || 0) + 1} / ${it.pages || 1}` : '3D', r, b, true);
    }
  }
  // user guides
  if (S.ui.ruler && S.guides.length){
    ctx.save(); ctx.lineWidth = 1;
    for (const g of S.guides){
      ctx.strokeStyle = (B.g && B.g.k === 'guide' && B.g.guide === g) || B.hoverGuide === g ? t.acc : '#19b5fe';
      ctx.beginPath();
      if (g.axis === 'v'){ const x = Math.round(g.pos * z + ox) + 0.5; ctx.moveTo(x, B.TOP); ctx.lineTo(x, H); }
      else { const y = Math.round(g.pos * z + oy) + 0.5; ctx.moveTo(B.leftEdge(), y); ctx.lineTo(W, y); }
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.strokeStyle = t.acc; ctx.lineWidth = 1.5; ctx.lineCap = 'butt';
  if (!B.crop) for (const it of sel){
    if (B.isLine(it)){ ctx.save(); ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.moveTo(it.x1 * z + ox, it.y1 * z + oy); ctx.lineTo(it.x2 * z + ox, it.y2 * z + oy); ctx.stroke(); ctx.restore(); }
    else { const b = B.bbox(it); ctx.strokeRect(b.x * z + ox, b.y * z + oy, b.w * z, b.h * z); }
  }
  if (sel.length > 1){
    const b = B.boundsOf(sel);
    ctx.save(); ctx.setLineDash([5, 4]); ctx.globalAlpha = 0.75; ctx.strokeRect(b.x * z + ox - 6, b.y * z + oy - 6, b.w * z + 12, b.h * z + 12); ctx.restore();
  }
  const ec = B.editing && B.editing.cell ? B.editing : null;
  if (ec){ const r = B.cellRect(ec.it, ec.cell.r, ec.cell.c); ctx.save(); ctx.lineWidth = 2; ctx.strokeRect(r.x * z + ox, r.y * z + oy, r.w * z, r.h * z); ctx.restore(); }
  const ah = B.activeHandles();
  const knob = (hs, round) => { ctx.fillStyle = '#ffffff'; ctx.strokeStyle = t.acc; ctx.lineWidth = 1.5; for (const h of hs){ ctx.beginPath(); if (round) ctx.arc(h.x, h.y, 5, 0, Math.PI * 2); else ctx.rect(h.x - 4.5, h.y - 4.5, 9, 9); ctx.fill(); ctx.stroke(); } };
  if (ah) knob(ah.hs, ah.single && B.isLine(ah.single));
  if (B.crop){
    const r = B.crop.rect;
    ctx.save(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.strokeRect(r.x * z + ox, r.y * z + oy, r.w * z, r.h * z);
    ctx.globalAlpha = 0.5; ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 1; i < 3; i++){
      ctx.moveTo((r.x + r.w * i / 3) * z + ox, r.y * z + oy); ctx.lineTo((r.x + r.w * i / 3) * z + ox, (r.y + r.h) * z + oy);
      ctx.moveTo(r.x * z + ox, (r.y + r.h * i / 3) * z + oy); ctx.lineTo((r.x + r.w) * z + ox, (r.y + r.h * i / 3) * z + oy);
    }
    ctx.stroke(); ctx.restore();
    knob(B.boxHandles(r, true), false);
  }
  for (const it of S.items){
    if (!it.locked) continue;
    const b = B.bbox(it), x = b.x * z + ox, y = b.y * z + oy;
    ctx.save(); ctx.globalAlpha = 0.55; ctx.strokeStyle = ink; ctx.lineWidth = 1.3;
    ctx.strokeRect(x + 3.5, y + 6.5, 7, 5); ctx.beginPath(); ctx.arc(x + 7, y + 6.5, 2.4, Math.PI, 0); ctx.stroke(); ctx.restore();
  }
  if (B.g && B.g.k === 'marquee'){
    const x = Math.min(B.g.s0.x, B.g.s1.x), y = Math.min(B.g.s0.y, B.g.s1.y), w = Math.abs(B.g.s1.x - B.g.s0.x), h = Math.abs(B.g.s1.y - B.g.s0.y);
    ctx.save(); ctx.globalAlpha = 0.12; ctx.fillStyle = t.acc; ctx.fillRect(x, y, w, h); ctx.restore();
    ctx.strokeStyle = t.acc; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  }
  if (B.snapGuides.length){
    ctx.save(); ctx.strokeStyle = t.acc; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    for (const g of B.snapGuides){
      ctx.beginPath();
      if (g.axis === 'v'){ const x = Math.round(g.at * z + ox) + 0.5; ctx.moveTo(x, g.a * z + oy - 20); ctx.lineTo(x, g.b * z + oy + 20); }
      else { const y = Math.round(g.at * z + oy) + 0.5; ctx.moveTo(g.a * z + ox - 20, y); ctx.lineTo(g.b * z + ox + 20, y); }
      ctx.stroke();
    }
    ctx.restore();
  }
}
function drawCropWorld(c, k){
  const { it, full, rect } = B.crop, a = B.asset(it.file);
  if (!a || !a.ok) return;
  const img = a.img, nw = img.naturalWidth, nh = img.naturalHeight;
  const whole = () => { c.save(); if (it.gray) c.filter = 'grayscale(1)'; drawSource(c, it, img, 0, 0, nw, nh, full.x, full.y, full.w, full.h); c.restore(); };
  c.save(); c.globalAlpha = 0.3; whole(); c.restore();
  c.save(); c.beginPath(); c.rect(rect.x, rect.y, rect.w, rect.h); c.clip(); whole(); c.restore();
}

function drawRuler(W, H){
  const t = B.T(), R = B.RULER, TOP = B.TOP, { x: ox, y: oy, z } = S.view;
  const RB = TOP + R, L = B.leftEdge(), RL = L + R;
  ctx.save();
  ctx.fillStyle = t.ruler;
  ctx.fillRect(L, TOP, W - L, R); ctx.fillRect(L, TOP, R, H - TOP);
  ctx.strokeStyle = t.rulerLine; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(L, RB + 0.5); ctx.lineTo(W, RB + 0.5); ctx.moveTo(RL + 0.5, TOP); ctx.lineTo(RL + 0.5, H); ctx.stroke();
  let step = 10;
  while (step * z < 7) step *= 5;
  while (step * z > 70) step /= 5;
  const major = step * 10;
  ctx.fillStyle = t.rulerInk; ctx.font = `9px "Segoe UI",system-ui,sans-serif`; ctx.textBaseline = 'top';
  const i0 = Math.floor((RL - ox) / (step * z)), i1 = Math.ceil((W - ox) / (step * z));
  ctx.beginPath(); ctx.textAlign = 'left';
  for (let i = i0; i <= i1; i++){
    const wv = i * step, x = Math.round(wv * z + ox) + 0.5;
    if (x < RL) continue;
    const isMaj = Math.abs(wv % major) < 1e-6;
    ctx.moveTo(x, isMaj ? RB - 9 : RB - 4); ctx.lineTo(x, RB);
    if (isMaj) ctx.fillText(String(Math.round(wv)), x + 2, TOP + 2);
  }
  const j0 = Math.floor((RB - oy) / (step * z)), j1 = Math.ceil((H - oy) / (step * z));
  for (let j = j0; j <= j1; j++){
    const wv = j * step, y = Math.round(wv * z + oy) + 0.5;
    if (y < RB) continue;
    const isMaj = Math.abs(wv % major) < 1e-6;
    ctx.moveTo(RL - (isMaj ? 9 : 4), y); ctx.lineTo(RL, y);
    if (isMaj){ ctx.save(); ctx.translate(L + 2, y + 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'right'; ctx.fillText(String(Math.round(wv)), 0, 0); ctx.restore(); }
  }
  ctx.stroke();
  const sel = B.selected();
  if (sel.length){
    const b = B.boundsOf(sel);
    ctx.fillStyle = t.acc; ctx.globalAlpha = 0.3;
    ctx.fillRect(Math.max(RL, b.x * z + ox), TOP, b.w * z, R);
    ctx.fillRect(L, Math.max(RB, b.y * z + oy), R, b.h * z);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = t.ruler; ctx.fillRect(L, TOP, R, R);
  ctx.strokeStyle = t.rulerLine;
  ctx.beginPath(); ctx.moveTo(L, RB + 0.5); ctx.lineTo(RL, RB + 0.5); ctx.moveTo(RL + 0.5, TOP); ctx.lineTo(RL + 0.5, RB); ctx.stroke();
  ctx.restore();
}
/* which ruler strip (if any) is under a screen point */
B.rulerAt = (sx, sy) => {
  if (!S.ui.ruler) return null;
  const L = B.leftEdge();
  if (sx < L) return null;
  if (sy >= B.TOP && sy <= B.TOP + B.RULER && sx > L + B.RULER) return 'h';
  if (sx <= L + B.RULER && sy > B.TOP + B.RULER) return 'v';
  if (sx <= L + B.RULER && sy <= B.TOP + B.RULER && sy >= B.TOP) return 'corner';
  return null;
};
B.guideAt = (sx, sy) => {
  if (!S.ui.ruler) return null;
  const { x: ox, y: oy, z } = S.view;
  for (let i = S.guides.length - 1; i >= 0; i--){
    const g = S.guides[i];
    if (g.axis === 'v' ? Math.abs(sx - (g.pos * z + ox)) <= 4 : Math.abs(sy - (g.pos * z + oy)) <= 4) return g;
  }
  return null;
};

const MM = { w: 190, h: 130 };
B.minimapRect = () => {
  const el = document.getElementById('ctx');
  const bottom = 14 + (el && !el.hidden ? 58 : 0);
  return { x: B.leftEdge() + 66, y: innerHeight - MM.h - bottom, w: MM.w, h: MM.h };
};
function drawMinimap(){
  B._mm = null;
  if (!S.ui.minimap || !S.items.length) return;
  const t = B.T(), r = B.minimapRect();
  if (r.y < 200) return;
  const b = B.boundsOf(S.items);
  const vw = innerWidth / S.view.z, vh = innerHeight / S.view.z, vx = -S.view.x / S.view.z, vy = -S.view.y / S.view.z;
  const all = { x: Math.min(b.x, vx), y: Math.min(b.y, vy), w: Math.max(b.x + b.w, vx + vw) - Math.min(b.x, vx), h: Math.max(b.y + b.h, vy + vh) - Math.min(b.y, vy) };
  const pad = 8, k = Math.min((r.w - pad * 2) / Math.max(all.w, 1), (r.h - pad * 2) / Math.max(all.h, 1));
  const px = r.x + pad + ((r.w - pad * 2) - all.w * k) / 2 - all.x * k, py = r.y + pad + ((r.h - pad * 2) - all.h * k) / 2 - all.y * k;
  ctx.save();
  ctx.fillStyle = S.theme === 'dark' ? 'rgba(28,29,31,.94)' : 'rgba(251,251,250,.96)';
  ctx.strokeStyle = S.theme === 'dark' ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.14)';
  rr(ctx, r.x + 0.5, r.y + 0.5, r.w, r.h, 9); ctx.fill(); ctx.stroke();
  rr(ctx, r.x, r.y, r.w, r.h, 9); ctx.clip();
  for (const it of S.items){
    const q = B.bbox(it);
    ctx.fillStyle = it.t === 'note' ? B.noteFill(it.color) : it.t === 'frame' ? 'rgba(140,140,150,.25)' : (B.isMedia(it) || it.t === 'table') ? '#8a8f98' : B.col(it.color || 'gray');
    ctx.globalAlpha = 0.85;
    ctx.fillRect(px + q.x * k, py + q.y * k, Math.max(1.5, q.w * k), Math.max(1.5, q.h * k));
  }
  ctx.globalAlpha = 1; ctx.strokeStyle = t.acc; ctx.lineWidth = 1.5;
  ctx.strokeRect(px + vx * k, py + vy * k, vw * k, vh * k);
  ctx.restore();
  B._mm = { k, px, py, r };
}

function paint(){
  raf = 0;
  const dpr = window.devicePixelRatio || 1, W = canvas.clientWidth, H = canvas.clientHeight;
  const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
  if (canvas.width !== cw || canvas.height !== ch){ canvas.width = cw; canvas.height = ch; }
  const { x: ox, y: oy, z } = S.view;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = B.bgColor(); ctx.fillRect(0, 0, W, H);
  drawGrid(W, H);
  ctx.save();
  ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * ox, dpr * oy);
  const vx = -ox / z, vy = -oy / z, vw = W / z, vh = H / z, m = 40 / z;
  for (const it of S.items){
    if (B.crop && B.crop.it === it) continue;
    const b = B.bbox(it);
    if (b.x > vx + vw + m || b.x + b.w < vx - m || b.y > vy + vh + m || b.y + b.h < vy - m) continue;
    drawItem(ctx, it, z * dpr, true);
  }
  if (B.crop) drawCropWorld(ctx, z * dpr);
  ctx.restore();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawOverlay(W, H);
  if (B.drawLive) B.drawLive(ctx, W, H);
  if (S.ui.ruler) drawRuler(W, H);
  drawMinimap();
  if (B.editing) B.positionEditor();
  if (B.playing || B.viewing) B.positionOverlays();
  const zl = document.getElementById('zoomLabel');
  if (zl) zl.textContent = Math.round(z * 100) + '%';
  if (B.live && B.live.tick) B.live.tick();
}
B.paintNow = paint;

/* board or selection to a canvas, for PNG, JPEG, PDF, print and clipboard */
B.renderCanvas = (items, opts) => {
  opts = opts || {};
  if (!items.length) return null;
  const b = opts.bounds || B.boundsOf(items), pad = opts.pad === undefined ? 40 : opts.pad;
  const W = b.w + pad * 2, H = b.h + pad * 2;
  const scale = Math.min(opts.scale || 2, 12000 / Math.max(W, H));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(W * scale)); cv.height = Math.max(1, Math.ceil(H * scale));
  const c = cv.getContext('2d');
  if (!opts.transparent){ c.fillStyle = opts.bg || B.bgColor(); c.fillRect(0, 0, cv.width, cv.height); }
  c.setTransform(scale, 0, 0, scale, (pad - b.x) * scale, (pad - b.y) * scale);
  for (const it of items) drawItem(c, it, scale, false);
  return cv;
};
})();
