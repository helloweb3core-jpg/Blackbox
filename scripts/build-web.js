'use strict';
/* Copies the app into server/public so the Cloudflare server also serves Blackbox for browsers. */
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'renderer'), out = path.join(__dirname, '..', 'server', 'public');
const skip = new Set(['snip.html', 'convert.html']);
fs.rmSync(out, { recursive: true, force: true });
const copy = (a, b) => {
  fs.mkdirSync(b, { recursive: true });
  for (const e of fs.readdirSync(a, { withFileTypes: true })){
    if (skip.has(e.name) || e.name === 'snip.js' || e.name === 'convert.js' || /^(docx-preview|pptx-preview|jszip)\.js$/.test(e.name)) continue;
    const s = path.join(a, e.name), d = path.join(b, e.name);
    if (e.isDirectory()) copy(s, d); else fs.copyFileSync(s, d);
  }
};
copy(src, out);
let n = 0, bytes = 0;
const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })){ const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { n++; bytes += fs.statSync(p).size; } } };
walk(out);
console.log('web build: ' + n + ' files, ' + (bytes / 1048576).toFixed(1) + ' MB in server/public');
