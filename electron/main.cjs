const { app, BrowserWindow, dialog, nativeImage, net, protocol, session, shell } = require('electron')
const fs = require('node:fs/promises')
const { existsSync } = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { Library, resolveFile } = require('./library.cjs')
const { launch, restrict, running } = require('./runner.cjs')

const previewPolicy = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' https: wss:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
const libraryWindows = new Set()
let studioRoot = ''
let studioHost = null

function broadcastStudio(payload) {
  for (const win of libraryWindows) {
    if (!win.isDestroyed()) win.webContents.send('studio:event', payload)
  }
}

function studio() {
  if (!studioHost) {
    studioHost = import('./studio.mjs').then(({ createHost }) => createHost({
      userData: app.getPath('userData'),
      skillsDir: path.join(__dirname, '..', 'skills'),
      starterDir: path.join(__dirname, '..', 'starter'),
      onRoot(dir) { studioRoot = dir },
      broadcast: broadcastStudio,
    })).catch(error => {
      studioHost = null
      throw error
    })
  }
  return studioHost
}

function registerPreview() {
  session.defaultSession.protocol.handle('pixel', async request => {
    try {
      const url = new URL(request.url)
      if (url.host !== 'studio' || !studioRoot) return new Response('Not found', { status: 404 })
      const name = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
      const file = resolveFile(studioRoot, name)
      const [real, root] = await Promise.all([fs.realpath(file), fs.realpath(studioRoot)])
      const relative = path.relative(root, real)
      if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw Error()
      const response = await net.fetch(pathToFileURL(real).href)
      const headers = new Headers(response.headers)
      headers.set('Content-Security-Policy', previewPolicy)
      headers.set('Cache-Control', 'no-store')
      return new Response(response.body, { status: response.status, headers })
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
}

protocol.registerSchemesAsPrivileged([{
  scheme: 'pixel', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
}])

const iconFile = path.join(__dirname, '../build/icon.png')

function openLibrary() {
  const library = new Library(path.join(app.getPath('userData'), 'packages'), (url, options) => net.fetch(url, options))
  const win = new BrowserWindow({
    title: 'gamebox', width: 1280, height: 860, minWidth: 880, minHeight: 620,
    backgroundColor: '#101116', autoHideMenuBar: true,
    ...(process.platform === 'darwin' ? {
      titleBarStyle: 'hidden',
      trafficLightPosition: { x: 18, y: 30 },
    } : {}),
    icon: existsSync(iconFile) ? iconFile : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false, sandbox: true, contextIsolation: true,
    },
  })
  restrict(win)
  libraryWindows.add(win)
  win.on('closed', () => libraryWindows.delete(win))
  win.webContents.on('will-frame-navigate', details => {
    if (details.isMainFrame || details.url.startsWith('pixel://studio/') || details.url.startsWith('file:')) return
    try {
      if (new URL(details.url).origin === new URL(win.webContents.getURL()).origin) return
    } catch { /* 无法解析的地址不放行。 */ }
    details.preventDefault()
  })
  const ipc = win.webContents.ipc
  async function choose(title) {
    const { filePaths } = await dialog.showOpenDialog(win, { title, properties: ['openDirectory'] })
    return filePaths[0]
  }
  ipc.handle('box:list', () => library.list())
  ipc.handle('box:github', (_event, repo) => library.install({ repo }))
  ipc.handle('box:local', async () => {
    const { filePaths } = await dialog.showOpenDialog(win, {
      title: '选择游戏目录或 zip 包',
      properties: ['openFile', 'openDirectory'],
      filters: [
        { name: '游戏包', extensions: ['zip'] },
        { name: '全部', extensions: ['*'] },
      ],
    })
    const local = filePaths[0]
    return local ? library.install({ local }) : null
  })
  ipc.handle('box:export', async (_event, id) => {
    const game = await library.read(id)
    if (game.broken) throw Error('损坏的游戏包无法导出')
    const { filePath, canceled } = await dialog.showSaveDialog(win, {
      title: '导出游戏包',
      defaultPath: `${game.id}.zip`,
      filters: [{ name: 'ZIP', extensions: ['zip'] }],
    })
    if (canceled || !filePath) return null
    const dest = /\.zip$/i.test(filePath) ? filePath : `${filePath}.zip`
    await library.exportZip(id, dest)
    shell.showItemInFolder(dest)
    return dest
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
  ipc.handle('studio:status', async () => (await studio()).status())
  ipc.handle('studio:models', async (_event, provider) => (await studio()).models(provider))
  ipc.handle('studio:refresh', async () => (await studio()).refresh())
  ipc.handle('studio:prompt', async (_event, text) => (await studio()).prompt(text))
  ipc.handle('studio:abort', async () => (await studio()).abort())
  ipc.handle('studio:configure', async (_event, payload) => (await studio()).configure(payload))
  ipc.handle('studio:reset', async () => (await studio()).reset())
  ipc.handle('studio:reveal', async () => {
    const dir = (await studio()).project()
    if (!dir) return false
    shell.showItemInFolder(dir)
    return true
  })
  ipc.handle('studio:install', async () => {
    const dir = (await studio()).project()
    if (!dir) throw Error('还没有打开游戏')
    return library.install({ local: dir })
  })
  ipc.handle('studio:select', async (_event, id) => (await studio()).select(id))
  const url = !app.isPackaged && process.argv.find(arg => arg.startsWith('--renderer='))?.slice(11)
  if (url && /^http:\/\/127\.0\.0\.1:\d+\/$/.test(url)) win.loadURL(url)
  else win.loadFile(path.join(__dirname, '../dist/index.html'))
}

function revealLibrary() {
  const win = [...libraryWindows].find(item => !item.isDestroyed())
  if (!win) {
    openLibrary()
    return
  }
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  if (process.platform === 'darwin') app.focus({ steal: true })
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (app.isReady()) revealLibrary()
  })
  app.whenReady().then(() => {
    registerPreview()
    if (process.platform === 'darwin' && app.dock && existsSync(iconFile)) {
      app.dock.setIcon(nativeImage.createFromPath(iconFile))
    }
    openLibrary()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === running.size) openLibrary()
    })
  })
  app.on('before-quit', () => { studioHost?.then(host => host?.dispose()) })
  app.on('window-all-closed', () => app.quit())
}
