'use strict';
/* boot: settings, first run, boards */
(async () => {
const B = window.B, S = B.S, api = window.api;
const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
S.solo = params.get('solo') === '1';

let st = {};
try { st = await api.settings.get(); } catch (e){}
S.theme = st.theme === 'dark' ? 'dark' : 'light';
document.documentElement.dataset.theme = S.theme;
S.ui.ruler = st.ruler !== false; S.ui.minimap = st.minimap !== false; S.ui.sidebar = st.sidebar !== false; S.ui.snap = st.snap !== false;
S.ui.alwaysOnTop = !!st.alwaysOnTop; S.ui.opacity = typeof st.opacity === 'number' ? st.opacity : 1;
S.font = st.font || '';
S.liveName = st.liveName || '';
S.relay = st.relay || (st.web && /^https?:$/.test(location.protocol) ? location.origin : '');
B.hotkey = st.hotkey || '';
document.body.classList.toggle('solo', S.solo);
S.web = !!st.web; B.web = S.web;
document.body.classList.toggle('web', S.web);
S.mac = st.platform === 'darwin';
B.mac = S.mac;
document.body.classList.toggle('mac', S.mac);
if (S.mac){
  /* show shortcuts the Mac way: Ctrl becomes Command, Alt becomes Option */
  const keys = t => t.replace(/\bCtrl\s?/g, '\u2318').replace(/\bAlt\s?/g, '\u2325').replace(/\bShift\s?/g, '\u21E7');
  const fixTip = el => { const v = el.getAttribute('data-tip'); if (!v) return; const i = v.indexOf('  '); if (i < 0) return; const n = v.slice(0, i) + '  ' + keys(v.slice(i + 2)); if (n !== v) el.setAttribute('data-tip', n); };
  const fixText = el => { if (/Ctrl|Alt|Shift/.test(el.textContent)) el.textContent = keys(el.textContent); };
  const sweep = root => {
    if (root.nodeType !== 1) return;
    if (root.hasAttribute('data-tip')) fixTip(root);
    if (root.matches('.mkey, kbd')) fixText(root);
    root.querySelectorAll('[data-tip]').forEach(fixTip);
    root.querySelectorAll('.mkey, kbd').forEach(fixText);
  };
  new MutationObserver(ms => { for (const m of ms){ if (m.type === 'attributes') fixTip(m.target); else m.addedNodes.forEach(sweep); } })
    .observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-tip'] });
}

B.buildUI();
B.buildTemplateRow();
try { B.ICONS = await (await fetch('vendor/icons.json')).json(); } catch (e){ B.ICONS = {}; }
B.loadFonts();
try { document.fonts.load('16px "BB Digits"', '0123456789').then(() => B.draw(), () => {}); } catch (e){}

const nameEl = $('#boardName');
nameEl.addEventListener('change', () => B.renameBoard(nameEl.value));
nameEl.addEventListener('blur', () => B.renameBoard(nameEl.value));
nameEl.addEventListener('keydown', e => {
  if (e.key === 'Enter') nameEl.blur();
  if (e.key === 'Escape'){ nameEl.value = S.board ? S.board.name : ''; nameEl.blur(); }
  e.stopPropagation();
});

B.refreshUI(); B.draw();
if (!st.hasRoot) await B.setupRoot();
await B.refreshBoards(true);
if (!S.boards.length){
  try { S.boards = [await api.boards.create('My first board')]; } catch (e){ B.toast('The data folder cannot be written to. Choose another one in Preferences.'); }
}
const have = new Set(S.boards.map(b => b.id));
if (S.solo){
  const id = params.get('board');
  S.tabs = [];
  if (!have.has(id) || !(await B.openBoard(id, true, true))){ B.toast('That board could not be opened'); setTimeout(() => window.close(), 1500); }
} else {
  S.tabs = (Array.isArray(st.tabs) ? st.tabs : []).filter(id => have.has(id));
  await B.openAny([st.lastBoard, ...S.tabs].filter(id => have.has(id)));
}
B.refreshUI(); B.draw();

window.addEventListener('beforeunload', () => { if (S.board) B.saveNow(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) B.saveNow(); });
/* opened from an invite link: join that board */
const inv = /[#&]join=([A-Za-z0-9-]+)/.exec(location.hash);
if (inv && !S.solo){ const full = location.origin + '/#join=' + inv[1]; try { history.replaceState(null, '', location.pathname + location.search); } catch (e){} B.live.join(full, true); }
window.__ready = true;
})();
