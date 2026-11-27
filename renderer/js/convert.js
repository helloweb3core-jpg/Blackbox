'use strict';
/* hidden page: renders a DOCX or PPTX to HTML so the main process can print it to PDF */
(async () => {
  const api = window.api, out = document.getElementById('out'), pg = document.getElementById('pg');
  try {
    const job = await api.convert.job();
    if (!job) throw new Error('no job');
    const u8 = job.data, buf = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    let n = 0;
    if (job.kind === 'docx'){
      await window.docx.renderAsync(buf, out, null, { inWrapper: false, breakPages: true, ignoreLastRenderedPageBreak: false, useBase64URL: true, experimental: true });
      const secs = [...out.querySelectorAll('section.docx')];
      if (!secs.length) throw new Error('empty document');
      const cs = getComputedStyle(secs[0]);
      const w = parseFloat(cs.width) || 794, h = parseFloat(cs.minHeight) || 1123;
      pg.textContent = `@page{size:${w}px ${h}px;margin:0} section.docx{box-shadow:none!important;margin:0!important;break-after:page} section.docx:last-child{break-after:auto}`;
      n = secs.length;
    } else {
      const W = 1280, H = 720;
      const pv = window.pptxPreview.init(out, { width: W, height: H, mode: 'list' });
      await pv.preview(buf);
      const slides = [...out.querySelectorAll('.pptx-preview-slide-wrapper')];
      if (!slides.length) throw new Error('empty presentation');
      const r = slides[0].getBoundingClientRect();
      pg.textContent = `@page{size:${Math.round(r.width)}px ${Math.round(r.height)}px;margin:0} .pptx-preview-wrapper{background:#fff!important;padding:0!important;margin:0!important;height:auto!important;overflow:visible!important;width:auto!important} .pptx-preview-slide-wrapper{margin:0!important;box-shadow:none!important;break-after:page;break-inside:avoid} .pptx-preview-wrapper-next,.pptx-preview-wrapper-pagination{display:none!important}`;
      n = slides.length;
    }
    try { await document.fonts.ready; } catch (e){}
    await Promise.all([...document.images].map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; })));
    await new Promise(r => setTimeout(r, 400));
    await api.convert.done({ pages: n });
  } catch (e){ api.convert.done({ error: String((e && e.message) || e) }); }
})();
