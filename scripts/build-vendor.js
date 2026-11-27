/* Builds the offline libraries into renderer/vendor. Run with: npm run vendor */
const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'renderer', 'vendor');
const nm = p => path.join(root, 'node_modules', p);
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
const copyDir = (from, to) => { fs.mkdirSync(to, { recursive: true }); for (const f of fs.readdirSync(from)) { const s = path.join(from, f), d = path.join(to, f); if (fs.statSync(s).isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d); } };

(async () => {
  fs.mkdirSync(out, { recursive: true });
  await esbuild.build({ entryPoints: [path.join(__dirname, 'three-viewer.entry.js')], bundle: true, minify: true, format: 'iife', globalName: 'BB3D', outfile: path.join(out, 'three-viewer.js'), logLevel: 'error' });
  await esbuild.build({ entryPoints: [nm('pdfjs-dist/build/pdf.mjs')], bundle: true, minify: true, format: 'iife', globalName: 'pdfjsLib', outfile: path.join(out, 'pdf.js'), define: { 'import.meta.url': '""' }, logLevel: 'error' });
  copy(nm('pdfjs-dist/build/pdf.worker.min.mjs'), path.join(out, 'pdf.worker.mjs'));
  copyDir(nm('pdfjs-dist/cmaps'), path.join(out, 'cmaps'));
  copyDir(nm('pdfjs-dist/standard_fonts'), path.join(out, 'standard_fonts'));
  await esbuild.build({ entryPoints: [nm('ag-psd/dist/index.js')], bundle: true, minify: true, format: 'iife', globalName: 'agPsd', outfile: path.join(out, 'psd.js'), platform: 'browser', alias: { util: path.join(__dirname, 'util-shim.js') }, logLevel: 'error' });
  copy(nm('pdf-lib/dist/pdf-lib.min.js'), path.join(out, 'pdf-lib.js'));
  await esbuild.build({ entryPoints: [nm('yjs/dist/yjs.mjs')], bundle: true, minify: true, format: 'iife', globalName: 'Y', outfile: path.join(out, 'yjs.js'), logLevel: 'error' });
  copy(nm('jszip/dist/jszip.min.js'), path.join(out, 'jszip.js'));
  copy(nm('docx-preview/dist/docx-preview.min.js'), path.join(out, 'docx-preview.js'));
  copy(nm('pptx-preview/dist/pptx-preview.umd.js'), path.join(out, 'pptx-preview.js'));
  const nodes = JSON.parse(fs.readFileSync(nm('lucide-static/icon-nodes.json'), 'utf8'));
  let tags = {};
  try { tags = JSON.parse(fs.readFileSync(nm('lucide-static/tags.json'), 'utf8')); } catch (e) {}
  const icons = {};
  for (const [name, arr] of Object.entries(nodes)) {
    const body = arr.map(([tag, attrs]) => '<' + tag + Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => ` ${k}="${v}"`).join('') + '/>').join('');
    icons[name] = [body, (tags[name] || []).join(' ')];
  }
  fs.writeFileSync(path.join(out, 'icons.json'), JSON.stringify(icons));
  const size = f => (fs.statSync(path.join(out, f)).size / 1024).toFixed(0) + ' KB';
  for (const f of ['three-viewer.js', 'pdf.js', 'pdf.worker.mjs', 'psd.js', 'pdf-lib.js', 'yjs.js', 'jszip.js', 'docx-preview.js', 'pptx-preview.js', 'icons.json']) console.log(f.padEnd(20), size(f));
  console.log('icons:', Object.keys(icons).length);
})().catch(e => { console.error(e); process.exit(1); });
