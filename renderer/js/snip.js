'use strict';
(async () => {
  const api = window.api, img = document.getElementById('shot'), sel = document.getElementById('sel'), veil = document.getElementById('veil');
  let data = null, start = null, rect = null, sent = false;
  try { data = await api.snip.get(); } catch (e){}
  if (!data){ api.snip.done(null); return; }
  img.src = data;
  const finish = r => {
    if (sent) return; sent = true;
    if (!r){ api.snip.done(null); return; }
    const kx = img.naturalWidth / innerWidth, ky = img.naturalHeight / innerHeight;
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(r.w * kx)); cv.height = Math.max(1, Math.round(r.h * ky));
    cv.getContext('2d').drawImage(img, r.x * kx, r.y * ky, r.w * kx, r.h * ky, 0, 0, cv.width, cv.height);
    api.snip.done(cv.toDataURL('image/png'));
  };
  addEventListener('pointerdown', e => { if (e.button !== 0){ finish(null); return; } start = { x: e.clientX, y: e.clientY }; veil.style.display = 'none'; sel.style.display = 'block'; });
  addEventListener('pointermove', e => {
    if (!start) return;
    rect = { x: Math.min(start.x, e.clientX), y: Math.min(start.y, e.clientY), w: Math.abs(e.clientX - start.x), h: Math.abs(e.clientY - start.y) };
    Object.assign(sel.style, { left: rect.x + 'px', top: rect.y + 'px', width: rect.w + 'px', height: rect.h + 'px' });
  });
  addEventListener('pointerup', () => { if (!start) return; start = null; if (rect && rect.w > 6 && rect.h > 6) finish(rect); else { sel.style.display = 'none'; veil.style.display = 'block'; rect = null; } });
  addEventListener('keydown', e => { if (e.key === 'Escape') finish(null); else if (e.key === 'Enter') finish({ x: 0, y: 0, w: innerWidth, h: innerHeight }); });
  addEventListener('contextmenu', e => { e.preventDefault(); finish(null); });
})();
