const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('orbita', {
  invoke: (ch, ...a) => ipcRenderer.invoke(ch, ...a),
  send: (ch, ...a) => ipcRenderer.send(ch, ...a),
  on: (ch, cb) => ipcRenderer.on(ch, (_e, ...a) => cb(...a)),
  pathOf: (file) => webUtils.getPathForFile(file),
});
