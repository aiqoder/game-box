const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('box', {
  nodeVersion: process.versions.node,
  list: () => ipcRenderer.invoke('box:list'),
  github: repo => ipcRenderer.invoke('box:github', repo),
  local: () => ipcRenderer.invoke('box:local'),
  exportZip: id => ipcRenderer.invoke('box:export', id),
  remove: id => ipcRenderer.invoke('box:remove', id),
  launch: id => ipcRenderer.invoke('box:launch', id),
  template: () => ipcRenderer.invoke('box:template'),
  studio: {
    status: () => ipcRenderer.invoke('studio:status'),
    models: provider => ipcRenderer.invoke('studio:models', provider),
    refresh: () => ipcRenderer.invoke('studio:refresh'),
    prompt: text => ipcRenderer.invoke('studio:prompt', text),
    abort: () => ipcRenderer.invoke('studio:abort'),
    configure: payload => ipcRenderer.invoke('studio:configure', payload),
    reset: () => ipcRenderer.invoke('studio:reset'),
    reveal: () => ipcRenderer.invoke('studio:reveal'),
    install: () => ipcRenderer.invoke('studio:install'),
    select: id => ipcRenderer.invoke('studio:select', id),
    onEvent: handler => {
      const listener = (_event, payload) => handler(payload)
      ipcRenderer.on('studio:event', listener)
      return () => ipcRenderer.removeListener('studio:event', listener)
    },
  },
})
