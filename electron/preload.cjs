const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('box', {
  nodeVersion: process.versions.node,
  list: () => ipcRenderer.invoke('box:list'),
  github: repo => ipcRenderer.invoke('box:github', repo),
  local: () => ipcRenderer.invoke('box:local'),
  remove: id => ipcRenderer.invoke('box:remove', id),
  launch: id => ipcRenderer.invoke('box:launch', id),
  template: () => ipcRenderer.invoke('box:template'),
})
