// fenêtre cachée de reconnaissance de la parole : seulement recevoir un morceau de son et rendre le texte
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('asrHost', {
  onJob: cb => ipcRenderer.on('asr-job', (_e, j) => cb(j)),
  done: (id, r) => ipcRenderer.send('asr-done', id, r),
  ready: () => ipcRenderer.send('asr-ready'),
});
