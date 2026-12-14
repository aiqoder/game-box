const fs = require('node:fs/promises')
const { createWriteStream, constants } = require('node:fs')
const { pipeline } = require('node:stream/promises')
const path = require('node:path')
const yauzl = require('yauzl')

const MB = 1024 * 1024

function isGameId(id) {
  return /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(id)
}

function repository(input) {
  const match = /^(?:https:\/\/github\.com\/)?([a-z0-9-]{1,39})\/([a-z0-9._-]{1,100})\/?$/i.exec(input.trim())
  const repo = match?.[2].replace(/\.git$/i, '')
  if (!repo || /^\.+$/.test(repo)) throw Error('请输入 GitHub 公开仓库地址或 owner/repo')
  return `${match[1]}/${repo}`.toLowerCase()
}

function resolveFile(root, name) {
  if (typeof name !== 'string' || name.length > 512 ||
      name.split('/').some(s => !s || s === '.' || /[. ]$|[:\\\0]|\.asar$/i.test(s))) {
    throw Error('游戏包包含无效路径')
  }
  return path.join(root, name)
}

function budget() {
  let count = 0, bytes = 0
  return size => {
    bytes += size
    if (++count > 10000 || bytes > 256 * MB) throw Error('游戏包超过 10000 项或解压后超过 256 MB')
  }
}

async function download(repo, file, request) {
  const signal = AbortSignal.timeout(90000)
  const response = await request(`https://codeload.github.com/${repo}/zip/HEAD`, {
    redirect: 'error', credentials: 'omit', cache: 'no-store', signal,
  }).catch(err => {
    const reason = err.cause?.code || err.message
    throw Error(`无法连接 GitHub（${reason}），请检查网络或改用本地导入`)
  })
  if (!response.ok) throw Error(`GitHub 返回 ${response.status}，请检查仓库地址和公开状态`)
  await pipeline(response.body, async function* (chunks) {
    let bytes = 0
    for await (const chunk of chunks) {
      if ((bytes += chunk.length) > 100 * MB) throw Error('下载包不能超过 100 MB')
      yield chunk
    }
  }, createWriteStream(file, { flags: 'wx' }), { signal })
}

async function extract(file, root) {
  const zip = await yauzl.openPromise(file, { strictFileNames: true })
  const check = budget()
  let prefix
  try {
    for await (const entry of zip.eachEntry()) {
      check(entry.uncompressedSize)
      const [folder, ...parts] = entry.fileName.split('/')
      prefix ??= folder
      if (!folder || folder !== prefix || !parts.length ||
          (entry.externalFileAttributes >>> 28) === 10) throw Error('不支持的压缩包结构或符号链接')
      if (entry.fileName.endsWith('/')) continue
      const target = resolveFile(root, parts.join('/'))
      await fs.mkdir(path.dirname(target), { recursive: true })
      await pipeline(await zip.openReadStreamPromise(entry), createWriteStream(target, { flags: 'wx' }))
    }
  } finally {
    zip.close()
  }
}

async function copyLocal(from, to, check = budget()) {
  for (const entry of await fs.readdir(from, { withFileTypes: true })) {
    if (['.git', 'node_modules', '.DS_Store'].includes(entry.name)) continue
    const file = path.join(from, entry.name)
    const target = resolveFile(to, entry.name)
    if (entry.isDirectory()) {
      check(0)
      await fs.mkdir(target)
      await copyLocal(file, target, check)
    } else if (entry.isFile()) {
      check((await fs.stat(file)).size)
      await fs.copyFile(file, target, constants.COPYFILE_EXCL)
    } else throw Error('本地包不能包含符号链接或特殊文件')
  }
}

async function manifest(root) {
  async function requireFile(name, pattern, limit = Infinity) {
    const file = resolveFile(root, name)
    const info = await fs.lstat(file).catch(() => null)
    if (!info?.isFile() || !pattern.test(name) || info.size > limit) {
      throw Error(`请检查文件 ${name} 是否存在、格式和大小是否正确`)
    }
    return file
  }
  const file = await requireFile('game.json', /json$/, 64 * 1024)
  let data
  try {
    data = JSON.parse(await fs.readFile(file, 'utf8'))
  } catch {
    throw Error('game.json 不是有效的 JSON')
  }
  const text = (key, length) => typeof data?.[key] === 'string'
    ? data[key].replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, length) : ''
  const name = text('name', 60)
  if (!name) throw Error('game.json 缺少游戏名称 name')
  const id = typeof data?.id === 'string'
    ? data.id.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '').trim() : ''
  if (id && !isGameId(id)) throw Error('game.json 的 id 只能由小写字母、数字和连字符组成')
  const entry = data.entry ?? 'index.html'
  await requireFile(entry, /\.html?$/i)
  if (data.node != null) await requireFile(data.node, /\.[cm]?js$/i)
  if (typeof data.cover !== 'string' || !data.cover.trim()) throw Error('game.json 缺少封面 cover')
  const image = await requireFile(data.cover, /\.(png|webp|jpe?g)$/i, 2 * MB)
  const type = path.extname(image).slice(1).toLowerCase().replace(/^jpg$/, 'jpeg')
  const cover = `data:image/${type};base64,${await fs.readFile(image, 'base64')}`
  return { id, name, entry, node: data.node, cover, version: text('version', 32),
    description: text('description', 300), genre: text('genre', 15) || '独立游戏' }
}

class Library {
  constructor(base, request = fetch) {
    this.base = base
    this.request = request
  }

  directory(id) {
    if (!isGameId(id)) throw Error('无效的游戏编号')
    return path.join(this.base, id)
  }

  async read(id) {
    const dir = this.directory(id)
    const source = JSON.parse(await fs.readFile(path.join(dir, 'source.json'), 'utf8'))
    const game = await manifest(path.join(dir, 'files'))
    if (game.id && game.id !== id) throw Error('game.json 的 id 与安装目录不一致')
    if (!game.id && !/^[a-f0-9]{64}$/.test(id)) throw Error('game.json 缺少 id')
    return { ...game, ...source, id: game.id || id }
  }

  async list() {
    await fs.mkdir(this.base, { recursive: true })
    const result = []
    for (const id of await fs.readdir(this.base)) {
      if (!isGameId(id)) continue
      try {
        result.push(await this.read(id))
      } catch {
        result.push({ id, name: '游戏包已损坏', genre: '请移除后重新安装', broken: true })
      }
    }
    return result.sort((a, b) => b.installed - a.installed)
  }

  async install({ repo, local }) {
    const source = local ? null : repository(repo)
    await fs.mkdir(this.base, { recursive: true })
    if (local) {
      const relative = path.relative(await fs.realpath(local), await fs.realpath(this.base))
      if (!relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)) throw Error('请选择游戏项目目录')
    }
    const tmp = await fs.mkdtemp(path.join(this.base, '.install-'))
    const files = path.join(tmp, 'files')
    try {
      await fs.mkdir(files)
      if (local) {
        await copyLocal(local, files)
      } else {
        const archive = path.join(tmp, 'repo.zip')
        await download(source, archive, this.request)
        await extract(archive, files)
        await fs.unlink(archive)
      }
      const game = await manifest(files)
      if (!game.id) throw Error('game.json 缺少 id')
      const dest = this.directory(game.id)
      if (await fs.stat(dest).catch(() => null)) throw Error(`「${game.id}」已安装，请先从游戏库移除`)
      const meta = { repo: source, installed: Date.now() }
      await fs.writeFile(path.join(tmp, 'source.json'), JSON.stringify(meta))
      await fs.rename(tmp, dest)
      return { ...game, ...meta, id: game.id }
    } finally {
      await fs.rm(tmp, { recursive: true, force: true })
    }
  }
}

module.exports = { Library, repository, resolveFile, extract, manifest }
