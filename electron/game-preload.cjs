const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('pixelport', {
  send: value => ipcRenderer.send('game:send', value),
  onMessage(callback) {
    const listener = (_event, value) => callback(value)
    ipcRenderer.on('game:receive', listener)
    return () => ipcRenderer.off('game:receive', listener)
  },
})
