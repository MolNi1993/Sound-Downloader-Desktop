const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('app', {
  call: (name, ...args) => ipcRenderer.invoke('call', name, ...args),
  onMessage: (listener) => ipcRenderer.on('message', (_, message) => listener(message)),
  pathOf: (file) => webUtils.getPathForFile(file),
});
