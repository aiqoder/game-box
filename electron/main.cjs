const { app, BrowserWindow, dialog, nativeImage, net, protocol, shell } = require('electron')
const fs = require('node:fs/promises')
const { existsSync } = require('node:fs')
const path = require('node:path')
const { Library } = require('./library.cjs')
const { launch, restrict, running } = require('./runner.cjs')

protocol.registerSchemesAsPrivileged([{
  scheme: 'pixel', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
}])

const iconFile = path.join(__dirname, '../build/icon.png')

function openLibrary() {
  const library = new Library(path.join(app.getPath('userData'), 'packages'), (url, options) => net.fetch(url, options))
  const win = new BrowserWindow({
    title: 'gamebox', width: 1280, height: 860, minWidth: 880, minHeight: 620,
    backgroundColor: '#101116', autoHideMenuBar: true,
    icon: existsSync(iconFile) ? iconFile : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false, sandbox: true, contextIsolation: true,
    },
  })
  restrict(win)
  const ipc = win.webContents.ipc
  async function choose(title) {
    const { filePaths } = await dialog.showOpenDialog(win, { title, properties: ['openDirectory'] })
    return filePaths[0]
  }
  ipc.handle('box:list', () => library.list())
  ipc.handle('box:github', (_event, repo) => library.install({ repo }))
  ipc.handle('box:local', async () => {
    const local = await choose('选择包含 game.json 的游戏目录')
    return local ? library.install({ local }) : null
  })
  ipc.handle('box:template', async () => {
    const folder = await choose('选择存放模板的父目录')
    if (!folder) return null
    const dest = await fs.mkdtemp(path.join(folder, 'gamebox-game-'))
    await fs.cp(path.join(__dirname, '..', 'starter'), dest, { recursive: true })
    shell.showItemInFolder(dest)
    return dest
  })
  ipc.handle('box:remove', async (_event, id) => {
    if (running.has(id)) throw Error('请先关闭游戏窗口')
    await fs.rm(library.directory(id), { recursive: true })
  })
  ipc.handle('box:launch', (_event, id) => launch(win, library, id))
  const url = !app.isPackaged && process.argv.find(arg => arg.startsWith('--renderer='))?.slice(11)
  if (url && /^http:\/\/127\.0\.0\.1:\d+\/$/.test(url)) win.loadURL(url)
  else win.loadFile(path.join(__dirname, '../dist/index.html'))
}

app.whenReady().then(() => {
  if (process.platform === 'darwin' && app.dock && existsSync(iconFile)) {
    app.dock.setIcon(nativeImage.createFromPath(iconFile))
  }
  openLibrary()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === running.size) openLibrary()
  })
})
app.on('window-all-closed', () => app.quit())
