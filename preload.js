'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const call = (ch, ...a) => ipcRenderer.invoke(ch, ...a).then(r => {
  if (r && r.ok) return r.value;
  throw new Error((r && r.error) || 'Unknown error');
});
const enc = rel => String(rel).split('/').map(encodeURIComponent).join('/');
const listeners = new Set();
ipcRenderer.on('bb:event', (e, payload) => { for (const fn of listeners) { try { fn(payload); } catch (err){} } });

contextBridge.exposeInMainWorld('api', {
  on: fn => { listeners.add(fn); },
  settings: { get: () => call('settings:get'), set: p => call('settings:set', p) },
  root: { info: () => call('root:info'), pick: () => call('root:pick'), set: p => call('root:set', p) },
  boards: {
    list: rescan => call('boards:list', !!rescan),
    sizes: () => call('boards:sizes'),
    create: name => call('boards:create', name),
    read: id => call('boards:read', id),
    write: (id, data) => call('boards:write', id, data),
    claim: id => call('boards:claim', id),
    remove: id => call('boards:delete', id),
    duplicate: id => call('boards:duplicate', id),
    reveal: id => call('boards:reveal', id),
    cleanup: (id, used) => call('boards:cleanup', id, used),
    unlock: (id, pw) => call('boards:unlock', id, pw),
    lockNow: id => call('boards:lockNow', id),
    setPassword: (id, pw) => call('boards:setPassword', id, pw),
    removePassword: (id, pw) => call('boards:removePassword', id, pw)
  },
  history: { list: id => call('history:list', id), restore: (id, ts) => call('history:restore', id, ts), snapshot: id => call('history:snapshot', id) },
  media: {
    importPath: (id, p) => call('media:importPath', id, p),
    importModel: (id, p) => call('media:importModel', id, p),
    importBuffer: (id, buf, ext) => call('media:importBuffer', id, buf, ext),
    importUrl: (id, url) => call('media:importUrl', id, url),
    toPdf: (id, p) => call('media:toPdf', id, p),
    showItem: (id, rel) => call('media:showItem', id, rel),
    url: (id, rel) => `app://local/media/${id}/${enc(rel)}`,
    pathOf: f => { try { return webUtils.getPathForFile(f) || null; } catch (e){ return null; } }
  },
  live: {
    host: room => call('live:host', room), unhost: room => call('live:unhost', room), find: room => call('live:find', room), direct: addr => call('live:direct', addr),
    addresses: () => call('live:addresses'), has: (id, rel) => call('live:has', id, rel), put: (id, rel, buf) => call('live:put', id, rel, buf),
    list: (id, rel) => call('live:list', id, rel)
  },
  file: { read: p => call('file:read', p), temp: (buf, ext) => call('file:temp', buf, ext) },
  dialog: {
    openFiles: () => call('dialog:openFiles'),
    openBoardFile: () => call('dialog:openBoardFile'),
    save: (name, data, kind) => call('dialog:save', name, data, kind || 'text')
  },
  shell: { open: url => call('shell:open', url) },
  clipboard: { image: dataUrl => call('clipboard:image', dataUrl) },
  print: { image: dataUrl => call('print:image', dataUrl) },
  win: { alwaysOnTop: v => call('win:alwaysOnTop', v), opacity: v => call('win:opacity', v), open: id => call('win:new', id) },
  hotkey: { set: k => call('hotkey:set', k) },
  snip: { start: () => call('snip:start'), get: () => call('snip:get'), done: d => call('snip:done', d) },
  convert: { job: () => call('convert:job'), done: info => call('convert:done', info) }
});
