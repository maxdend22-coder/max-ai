const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('maxAiLocal', {
  getPairCode: () => ipcRenderer.invoke('max-ai:pair-code'),
  getStatus: () => ipcRenderer.invoke('max-ai:status')
});
