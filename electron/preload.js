// Sayfaya yalnızca PDF kaydetme köprüsünü açar
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('p2p', {
  savePdf: (html, name) => ipcRenderer.invoke('save-pdf', String(html), String(name))
});
