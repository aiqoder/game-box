const { BrowserWindow, dialog, net, session, utilityProcess, app } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { resolveFile } = require('./library.cjs')

const running = new Map()
const builtins = new Set(['flight', 'grove', 'drift', 'tide', 'bloom', 'orbit'])

function restrict(win) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', event => event.preventDefault())
  win.webContents.on('will-attach-webview', event => event.preventDefault())
}

function gameSession(id, root) {
  const ses = session.fromPartition(`persist:game-${id}`)
  if (!ses.protocol.isProtocolHandled('pixel')) {
    ses.setPermissionRequestHandler((_wc, _permission, done) => done(false))
    ses.setPermissionCheckHandler(() => false)
    ses.on('will-download', event => event.preventDefault())
    ses.protocol.handle('pixel', async request => {
      try {
        const url = new URL(request.url)
        if (url.host !== 'game') throw Error()
        const file = resolveFile(root, decodeURIComponent(url.pathname.slice(1)))
        const real = await fs.realpath(file)
        if (path.relative(await fs.realpath(root), real).startsWith('..')) throw Error()
        const response = await net.fetch(pathToFileURL(real).href, { headers: request.headers })
        const headers = new Headers(response.headers)
        headers.set('Content-Security-Policy', "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' https: wss:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'")
        return new Response(response.body, { status: response.status, headers })
      } catch {
        return new Response('Not found', { status: 404 })
      }
    })
  }
  return ses
}

async function startNode(win, game, root) {
  const saves = path.join(app.getPath('userData'), 'saves', game.id)
  await fs.mkdir(saves, { recursive: true })
  if (win.isDestroyed()) return
  const child = utilityProcess.fork(resolveFile(root, game.node), [], {
    cwd: root, serviceName: game.name, env: { PIXELPORT_SAVE_DIR: saves },
  })
  const wc = win.webContents
  wc.ipc.on('game:send', (event, value) => {
    if (event.senderFrame === wc.mainFrame && child.pid) child.postMessage(value)
  })
  child.on('message', value => {
    if (!win.isDestroyed()) wc.send('game:receive', value)
  })
  child.on('exit', code => {
    if (code && !win.isDestroyed()) {
      dialog.showErrorBox('游戏后端异常退出', `${game.name} · 退出码 ${code}`)
      win.destroy()
    }
  })
  win.once('closed', () => child.kill())
  // A game's first script can send its initial request as soon as the page loads.
  await new Promise((resolve, reject) => {
    child.once('spawn', resolve)
    child.once('exit', () => reject(Error('Node.js 后端未能启动')))
  })
}

async function launch(parent, library, id) {
  if (running.has(id)) {
    running.get(id).focus()
    return true
  }
  const builtin = builtins.has(id)
  const game = builtin ? null : await library.read(id)
  const root = builtin ? null : path.join(library.directory(id), 'files')
  if (game?.node) {
    const { response } = await dialog.showMessageBox(parent, {
      type: 'warning', title: 'Node.js 运行权限',
      message: `允许「${game.name}」运行 Node.js 后端？`,
      detail: `来源：${game.repo || '本地导入'}\n入口：${game.node}\n\n此代码不受网页沙箱限制，能以你的系统权限读写文件、访问网络和运行程序。仅在已检查并信任该来源时继续。`,
      buttons: ['取消', '信任并运行一次'], defaultId: 0, cancelId: 0,
      noLink: true,
    })
    if (response !== 1) return false
  }
  if (running.has(id)) {
    running.get(id).focus()
    return true
  }
  const win = new BrowserWindow({
    title: game?.name || 'gamebox', width: 1000, height: 680,
    minWidth: 480, minHeight: 360, backgroundColor: '#10121b', autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false, contextIsolation: true, sandbox: true,
      session: builtin ? session.fromPartition('persist:arcade') : gameSession(id, root),
      preload: game?.node ? path.join(__dirname, 'game-preload.cjs') : undefined,
    },
  })
  restrict(win)
  running.set(id, win)
  win.once('closed', () => running.delete(id))
  try {
    if (builtin) {
      const base = app.isPackaged ? 'dist' : 'public'
      await win.loadFile(path.join(__dirname, '..', base, 'arcade/index.html'), { query: { game: id } })
    } else {
      if (game.node) await startNode(win, game, root)
      await win.loadURL(`pixel://game/${game.entry.split('/').map(encodeURIComponent).join('/')}`)
    }
    return true
  } catch (error) {
    if (!win.isDestroyed()) win.destroy()
    throw error
  }
}

module.exports = { launch, running, restrict }
