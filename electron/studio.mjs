import { createHash, randomBytes } from 'node:crypto'
import { watch } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createRequire } from 'node:module'
import { Type } from 'typebox'
import {
  createAgentSession,
  DefaultResourceLoader,
  defineTool,
  ModelRuntime,
  SessionManager,
  SettingsManager,
} from '@earendil-works/pi-coding-agent'

const require = createRequire(import.meta.url)
const { manifest, resolveFile } = require('./library.cjs')
const { coverPng } = require('./cover.cjs')

const PROVIDERS = [
  ['deepseek', 'DeepSeek', 'deepseek-v4-pro'],
  ['moonshotai-cn', 'Kimi（国内）', 'kimi-k2.7-code'],
  ['zai-coding-cn', '智谱 Coding', 'glm-5.3'],
  ['minimax-cn', 'MiniMax（国内）', 'MiniMax-M3'],
  ['google', 'Gemini', 'gemini-2.5-pro'],
  ['openai', 'OpenAI', 'gpt-5.4'],
  ['anthropic', 'Anthropic', 'claude-sonnet-5'],
  ['openrouter', 'OpenRouter', 'deepseek/deepseek-v4-flash'],
  ['moonshotai', 'Kimi（国际）', 'kimi-k2.7-code'],
  ['zai', '智谱', 'glm-5.2'],
  ['xai', 'xAI', 'grok-4.7'],
]

const CUSTOM = 'custom'
const CUSTOM_APIS = new Map([
  ['openai-completions', 'https://api.openai.com/v1'],
  ['anthropic-messages', 'https://api.anthropic.com'],
])

const TOOLS = ['read', 'write', 'edit', 'bash', 'grep', 'find', 'ls', 'new_game', 'check_game']
const placeholderCover = coverPng()
const placeholderText = '正在按这个要求写游戏'

function studioPrompt(dir, hasSkill) {
  return `你是 gamebox 工作室里的游戏开发助理。用中文沟通。用户要实现时，直接用工具修改文件，交付左侧预览能玩的游戏。

开发目录（绝对路径，也是工具的 cwd）：${dir}
清单：${path.join(dir, 'game.json')}
固定游戏 ID：${path.basename(dir)}。由工作室分配，game.json 的 id 必须与它一致。改名只改 name，不改 id 或目录名。
以开发目录为唯一游戏根目录。工具优先用相对路径，不要再套一层项目目录，不要把本机路径写入游戏。禁止读写其他游戏、上级目录和盒子源码。${hasSkill ? '唯一的目录外例外是只读随附的 adapt-pixelport-game 技能及 references/contract.md；改清单或消息桥前先查阅。' : ''}

先判断用户意图：
- 咨询、解释或要求先看方案：按需只读，回答问题，不改文件、不新建。
- 修改、修复、继续做或“把这款改成…”：先读 game.json、实际入口和相关代码，沿用现有结构，保留无关功能、资源和存档。不要调用 new_game。
- 明确要另一款独立游戏时，按本轮游戏状态决定是否调用 new_game。不要自己创建同级目录。

实现要求：
- 新作先把用户指定的核心玩法做进预览入口，再完善美术和封面。需求不完整时选合理默认值，只有影响玩法方向或可能覆盖已有成果时才追问。
- 让玩家一眼知道目标和操作。按玩法实现开始、操作反馈、得分或进度、结束和重玩；重玩要重置状态，避免重复定时器和监听。实时游戏按时间更新，切回窗口时避免跳帧。
- 画面和封面围绕同一主题，主角、目标和障碍清楚可辨。适配可变预览区域和 480×360 至 1000×680 的窗口，缩放后输入坐标仍要准确。

运行与打包：
- 根目录 game.json 必填 id、name、cover。entry 指向包内 .html/.htm，默认 index.html。新作更新名称、简介、类型，替换占位封面为原创 PNG/JPEG/WebP（≤ 2 MiB）。
- 优先原生 HTML/CSS/JS 和本地资源。包内路径用 / 分隔的相对路径，不含 .. 或符号链接。盒子不安装依赖、不执行构建；已有构建项目先构建，Vite base 用 './'，entry 指向产物。不要留下 node_modules、临时脚本或常驻进程。
- 保存后左侧自动刷新。预览是 pixel://studio/，安装后是 pixel://game/。禁止开发服务器、localhost、外链脚本、<base>、iframe、表单提交和新窗口。页面不能用 require、process。
- 分数与设置用带游戏 ID 前缀的 localStorage。仅需沙箱外存档才声明 node（.js/.cjs/.mjs），后端用 process.parentPort，只写 process.env.PIXELPORT_SAVE_DIR。前端先 window.pixelport.onMessage 再 send；预览没有后端和 pixelport，仍须可玩。

改完调用 check_game 检查清单和占位文件，修复本次相关问题后复查。另核对入口引用、脚本语法和玩法关键状态。简述改动、操作和实际验证结果，静态检查不等于试玩，不要声称看到了预览。`
}

function pageTitle(brief) {
  const text = String(brief || '').replace(/[\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim()
  const stripped = text.replace(/^(请)?(帮我)?(做一款|做一个|做个|新建一款|新建一个|新建|来一款|来个)/, '').replace(/[。！!]+$/g, '').trim()
  return (stripped || text || '新游戏').slice(0, 30)
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]))
}

function placeholderPage(title) {
  const safe = escapeHtml(title)
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>${safe}</title>
<style>
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:#101116; color:#f5f6fc; font:18px "PingFang SC",sans-serif; text-align:center }
  p { color:#9b9daf }
</style>
</head>
<body>
  <main>
    <h1>${safe}</h1>
    <p>${placeholderText}</p>
  </main>
</body>
</html>
`
}

function textOf(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content.filter(part => part?.type === 'text').map(part => part.text || '').join('')
}

function clip(value) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim()
  return text.length > 96 ? `${text.slice(0, 96)}…` : text
}

function summarize(name, args = {}) {
  if (name === 'bash') return clip(args.command)
  if (name === 'grep') return clip(`${args.pattern || ''} ${args.path || ''}`.trim())
  if (name === 'new_game') return clip(args.note || '新游戏')
  if (name === 'check_game') return 'game.json、入口和封面'
  if (args.path) return clip(args.path)
  return name
}

function isGameId(id) {
  return typeof id === 'string' && /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(id)
}

function isInside(root, dir) {
  const relative = path.relative(root, dir)
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
}

export function transcriptOf(messages = []) {
  const out = []
  const tools = new Map()
  messages.forEach((message, index) => {
    if (message?.role === 'user') {
      const text = textOf(message.content).trim()
      if (text) out.push({ id: `u${index}`, role: 'user', text })
    } else if (message?.role === 'assistant') {
      const text = textOf(message.content).trim()
      if (text || message.errorMessage) {
        out.push({ id: `a${index}`, role: 'assistant', text, error: message.errorMessage || '' })
      }
      for (const block of message.content || []) {
        if (block?.type !== 'toolCall') continue
        const item = {
          id: block.id || `t${index}-${out.length}`,
          role: 'tool',
          name: block.name,
          detail: summarize(block.name, block.arguments),
          pending: true,
          failed: false,
        }
        tools.set(item.id, item)
        out.push(item)
      }
    } else if (message?.role === 'toolResult') {
      const item = tools.get(message.toolCallId)
      if (!item) return
      item.pending = false
      item.failed = !!message.isError
    }
  })
  return out
}

function providerMeta(id) {
  return PROVIDERS.find(item => item[0] === id)
}

function knownProvider(id) {
  return id === CUSTOM || !!providerMeta(id)
}

function endpointOf(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const api = CUSTOM_APIS.has(source.api) ? source.api : 'openai-completions'
  const model = String(source.model || '').trim()
  const baseUrl = String(source.baseUrl || '').trim() || CUSTOM_APIS.get(api)
  return { api, baseUrl, model }
}

function assertEndpoint(endpoint) {
  if (!endpoint.model) throw Error('先填写模型')
  if (endpoint.model.length > 200 || /\s/.test(endpoint.model)) throw Error('模型名不能有空格，也不要超过 200 个字符')
  let url
  try { url = new URL(endpoint.baseUrl) }
  catch { throw Error('接口地址不是有效的网址') }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw Error('接口地址要以 http 或 https 开头')
  if (url.username || url.password) throw Error('不要把密钥写进接口地址')
  endpoint.baseUrl = url.toString().replace(/\/$/, '')
}

async function readGame(dir) {
  let name = path.basename(dir)
  let entry = 'index.html'
  try {
    const data = JSON.parse(await fs.readFile(path.join(dir, 'game.json'), 'utf8'))
    if (typeof data.name === 'string' && data.name.trim()) name = data.name.trim().slice(0, 60)
    if (typeof data.entry === 'string' && data.entry.trim()) entry = data.entry.trim()
  } catch { /* 还没有清单时，仍尝试预览 index.html。 */ }
  entry = entry.replace(/\\/g, '/').replace(/^\.\//, '')
  try {
    await fs.access(resolveFile(dir, entry))
    return { name, entry, previewError: '' }
  } catch {
    return { name, entry: '', previewError: '还没有可预览的页面' }
  }
}

async function isPlaceholderPage(dir, entry) {
  if (entry !== 'index.html') return false
  const file = path.join(dir, entry)
  const stat = await fs.lstat(file).catch(() => null)
  if (!stat?.isFile() || stat.size > 2048) return false
  const html = await fs.readFile(file, 'utf8').catch(() => '')
  return html.includes(`<p>${placeholderText}</p>`)
}

async function gameStatePrompt(dir, justCreated) {
  const { entry } = await readGame(dir)
  const placeholder = await isPlaceholderPage(dir, entry)
  const preview = entry
    ? `本轮开始时的预览入口（路径数据）：${JSON.stringify(entry)}${placeholder ? '，仍是占位页。' : '。'}`
    : '当前没有可预览的入口。实现时先核对 game.json 的 entry 和对应文件。'
  const action = justCreated
    ? '工作室已为本次请求新建并切换到上面的开发目录。即使原话是“再做一款”，也直接在这里实现，不要调用 new_game。'
    : '只有用户明确要另做一款独立游戏时，才单独调用一次 new_game 并结束本轮。工作室会切换目录并自动转交原请求。'
  return `${preview}\n${action}`
}

function checkGameTool(dir) {
  return defineTool({
    name: 'check_game',
    label: '检查游戏',
    description: '只读检查当前游戏的清单、固定 ID、入口、封面及可选后端文件，不安装或运行游戏。',
    promptSnippet: '按游戏库的清单规则检查当前游戏',
    parameters: Type.Object({}),
    executionMode: 'sequential',
    async execute() {
      const { id, entry, cover } = await manifest(dir)
      const issues = []
      if (id !== path.basename(dir)) issues.push(`game.json 的 id 必须是 ${path.basename(dir)}`)
      if (await isPlaceholderPage(dir, entry)) issues.push('index.html 仍是占位页')
      if (cover === `data:image/png;base64,${placeholderCover.toString('base64')}`) issues.push('请替换默认占位封面')
      if (issues.length) throw Error(issues.join('；'))
      return {
        content: [{ type: 'text', text: `清单检查通过，入口：${entry}。未执行游戏或验证资源引用。` }],
        details: { id, entry },
      }
    },
  })
}

export function createHost({ userData, skillsDir, starterDir, onRoot, broadcast }) {
  const agentDir = path.join(userData, 'studio', 'agent')
  const gamesDir = path.join(userData, 'studio', 'games')
  const prefsPath = path.join(userData, 'studio', 'prefs.json')
  const authPath = path.join(userData, 'studio', 'auth.json')
  const modelsPath = path.join(userData, 'studio', 'models.json')
  const skillRoot = path.resolve(skillsDir, 'adapt-pixelport-game')
  const prefs = {
    project: '',
    provider: 'deepseek',
    model: 'deepseek-v4-pro',
    endpoint: endpointOf(null),
  }
  let runtime
  let project = ''
  let game = { name: '', entry: '', previewError: '' }
  let stamp = 0
  let session
  let unsubscribe = () => {}
  let watcher
  let previewTimer
  let running = false
  let draft = ''
  let error = ''
  let revision = 0
  let epoch = 0
  let startLock = null
  let opening = null
  let games = []
  let justCreated = false
  let pendingNew = null
  let turn = 0

  const ready = (async () => {
    await fs.mkdir(agentDir, { recursive: true })
    await fs.mkdir(gamesDir, { recursive: true })
    try { Object.assign(prefs, JSON.parse(await fs.readFile(prefsPath, 'utf8'))) } catch { /* 第一次打开没有偏好。 */ }
    prefs.endpoint = endpointOf(prefs.endpoint)
    await writeModels()
    runtime = await ModelRuntime.create({ authPath, modelsPath, refreshOnCreate: false })
    await runtime.refresh({ allowNetwork: false }).catch(() => {})
  })()

  function snapshot() {
    const current = session?.model
    const chosen = current?.id && current.id !== 'unknown' ? current : null
    const provider = chosen?.provider || prefs.provider
    return {
      revision,
      project,
      name: game.name,
      entry: game.entry,
      previewError: game.previewError,
      stamp,
      running,
      draft,
      error,
      provider,
      model: chosen?.id || prefs.model,
      signedIn: !!(provider && runtime?.hasConfiguredAuth(provider)),
      providers: [
        ...PROVIDERS.map(([id, label]) => ({
          id, label, signedIn: !!runtime?.hasConfiguredAuth(id),
        })),
        { id: CUSTOM, label: '自定义', signedIn: !!runtime?.hasConfiguredAuth(CUSTOM) },
      ],
      endpoint: { ...prefs.endpoint },
      messages: transcriptOf(session?.messages),
      games: games.map(item => ({ id: item.id, name: item.name })),
    }
  }

  function publish() {
    revision += 1
    const state = snapshot()
    broadcast({ type: 'state', state })
    syncPreviewPoll()
    return state
  }

  function sendPreview() {
    broadcast({
      type: 'preview',
      name: game.name,
      entry: game.entry,
      previewError: game.previewError,
      stamp,
      games: games.map(item => ({ id: item.id, name: item.name })),
    })
  }

  async function refreshGames() {
    let entries = []
    try { entries = await fs.readdir(gamesDir, { withFileTypes: true }) } catch { entries = [] }
    const listed = []
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue
      const dir = path.join(gamesDir, entry.name)
      const info = await readGame(dir)
      const stat = await fs.stat(dir).catch(() => null)
      listed.push({ id: entry.name, name: info.name, mtime: stat?.mtimeMs || 0 })
    }
    listed.sort((a, b) => b.mtime - a.mtime || a.id.localeCompare(b.id))
    games = listed.map(({ id, name }) => ({ id, name }))
  }

  async function scaffold(brief) {
    await fs.mkdir(gamesDir, { recursive: true })
    const title = pageTitle(brief)
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const id = `game-${randomBytes(4).toString('hex')}`
      const dest = path.join(gamesDir, id)
      try {
        await fs.mkdir(dest)
        const description = String(brief || '').replace(/[\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 300)
        await fs.writeFile(path.join(dest, 'game.json'), `${JSON.stringify({
          id, name: title, version: '1.0.0', description, entry: 'index.html', cover: 'cover.png',
        }, null, 2)}\n`)
        await fs.writeFile(path.join(dest, 'cover.png'), placeholderCover)
        await fs.writeFile(path.join(dest, 'index.html'), placeholderPage(title))
        await refreshGames()
        return dest
      } catch (err) {
        if (err?.code !== 'EEXIST') throw err
      }
    }
    throw Error('没能建出新游戏目录')
  }

  function newGameTool() {
    return defineTool({
      name: 'new_game',
      label: '新建游戏',
      description: '在默认目录里新建一款游戏。调用后本轮应结束，下一轮会自动切到新目录并按用户刚才的话实现。',
      promptSnippet: '在默认目录新建一款游戏并切换过去',
      parameters: Type.Object({
        note: Type.Optional(Type.String({ description: '新游戏的暂用名字，不超过 30 字' })),
      }),
      executionMode: 'sequential',
      async execute(_toolCallId, params) {
        if (justCreated) {
          return {
            content: [{ type: 'text', text: '当前目录就是刚建的新游戏，直接改这里的文件，不要再新建。' }],
            details: { created: false },
            isError: true,
          }
        }
        if (pendingNew) {
          return {
            content: [{ type: 'text', text: `这一轮已经新建了 ${path.basename(pendingNew)}，不要再新建。` }],
            details: { created: false },
            isError: true,
          }
        }
        const dest = await scaffold(params.note)
        pendingNew = dest
        return {
          content: [{ type: 'text', text: `已在默认目录新建 ${path.basename(dest)}。不要再改当前游戏，用一句话结束。` }],
          details: { created: true, id: path.basename(dest) },
          terminate: true,
        }
      },
    })
  }

  async function writeModels() {
    const endpoint = endpointOf(prefs.endpoint)
    const providers = {}
    if (endpoint.model) {
      try {
        assertEndpoint(endpoint)
        prefs.endpoint = endpoint
        providers[CUSTOM] = {
          name: '自定义',
          baseUrl: endpoint.baseUrl,
          api: endpoint.api,
          models: [{ id: endpoint.model }],
        }
      } catch { /* 不完整的配置先不注册，避免启动失败。 */ }
    }
    await fs.mkdir(path.dirname(modelsPath), { recursive: true })
    await fs.writeFile(modelsPath, `${JSON.stringify({ providers }, null, 2)}\n`)
  }

  async function savePrefs() {
    await fs.mkdir(path.dirname(prefsPath), { recursive: true })
    await fs.writeFile(prefsPath, `${JSON.stringify({
      project: prefs.project,
      provider: prefs.provider,
      model: prefs.model,
      endpoint: prefs.endpoint,
    }, null, 2)}\n`)
  }

  async function login(providerId, key) {
    let asked = false
    await runtime.login(providerId, 'api_key', {
      prompt: async () => {
        if (asked) throw Error('这个供应商还需要更多配置，请换一个只需要 API Key 的')
        asked = true
        return key
      },
      notify() {},
    })
    await fs.chmod(authPath, 0o600).catch(() => {})
  }

  function sessionDir() {
    const id = createHash('sha256').update(project).digest('hex').slice(0, 16)
    return path.join(userData, 'studio', 'sessions', id)
  }

  function chooseModel() {
    const suggested = prefs.provider === CUSTOM ? prefs.endpoint.model : (providerMeta(prefs.provider)?.[2] || prefs.model)
    return runtime.getModel(prefs.provider, prefs.model)
      || runtime.getModel(prefs.provider, suggested)
      || runtime.getModels(prefs.provider)[0]
  }

  function bind(next) {
    unsubscribe()
    session = next
    unsubscribe = next.subscribe(event => {
      if (session !== next) return
      const delta = event.type === 'message_update' ? event.assistantMessageEvent : null
      if (delta?.type === 'text_delta' && delta.delta) {
        draft += delta.delta
        revision += 1
        broadcast({ type: 'delta', revision, text: delta.delta })
        return
      }
      if (event.type === 'message_start' && event.message?.role === 'user') publish()
      if (event.type === 'message_end' || event.type === 'tool_execution_end' || event.type === 'agent_settled') {
        if (event.type !== 'tool_execution_end') draft = ''
        if (event.type === 'agent_settled') running = false
        if (event.type === 'tool_execution_end' || event.type === 'agent_settled') queuePreview()
        publish()
      }
    })
  }

  async function stopSession() {
    unsubscribe()
    unsubscribe = () => {}
    const current = session
    session = null
    draft = ''
    running = false
    syncPreviewPoll()
    if (current) {
      try { await current.dispose() } catch { /* 会话已经结束。 */ }
    }
  }

  let previewMark = ''
  let previewPoll

  function stopWatch() {
    clearTimeout(previewTimer)
    watcher?.close()
    watcher = null
  }

  function syncPreviewPoll() {
    if (running && project) {
      if (previewPoll) return
      previewPoll = setInterval(() => { refreshPreview().catch(() => {}) }, 600)
      return
    }
    clearInterval(previewPoll)
    previewPoll = null
  }

  async function refreshPreview() {
    const dir = project
    if (!dir) return
    const next = await readGame(dir)
    let pageTime = 0
    if (next.entry) {
      try { pageTime = (await fs.stat(resolveFile(dir, next.entry))).mtimeMs } catch { /* 入口还没写成文件。 */ }
    }
    let manifestTime = 0
    try { manifestTime = (await fs.stat(path.join(dir, 'game.json'))).mtimeMs } catch { /* 还没有清单。 */ }
    const mark = `${next.name}\0${next.entry}\0${next.previewError}\0${manifestTime}\0${pageTime}`
    if (project !== dir || mark === previewMark) return
    previewMark = mark
    game = next
    const item = games.find(entry => entry.id === path.basename(dir))
    if (item) item.name = next.name
    stamp = Date.now()
    sendPreview()
  }

  function queuePreview() {
    clearTimeout(previewTimer)
    previewTimer = setTimeout(() => { refreshPreview().catch(() => {}) }, 180)
  }

  function armWatch(dir) {
    stopWatch()
    try {
      watcher = watch(dir, { recursive: true }, (_event, filename) => {
        const parts = String(filename || '').split(/[\\/]/)
        if (parts.some(part => part === 'node_modules' || part === '.git' || part === '.pi' || part === '.DS_Store')) return
        // 脚本、样式和素材也会改变画面，但不影响入口和清单的时间戳。
        previewMark = ''
        queuePreview()
      })
      watcher.on('error', () => {})
    } catch { /* 目录不能监听时，写入结束后仍会刷新预览。 */ }
  }

  async function makeLoader(dir, settingsManager) {
    let skills = []
    try {
      await fs.access(path.join(skillRoot, 'SKILL.md'))
      skills = [skillRoot]
    } catch { /* 没有技能目录时，提示词里仍有契约摘要。 */ }
    const resourceLoader = new DefaultResourceLoader({
      cwd: dir,
      agentDir,
      settingsManager,
      noExtensions: true,
      noContextFiles: true,
      noPromptTemplates: true,
      noThemes: true,
      packageCommandOutput: 'capture',
      additionalSkillPaths: skills,
      skillsOverride: base => ({
        skills: base.skills.filter(skill => {
          const file = path.resolve(skill.filePath)
          return file === path.join(skillRoot, 'SKILL.md') || file.startsWith(`${skillRoot}${path.sep}`)
        }),
        diagnostics: [],
      }),
      agentsFilesOverride: () => ({ agentsFiles: [] }),
      appendSystemPrompt: [studioPrompt(dir, skills.length > 0)],
      // 同一会话可跨多次修改，入口和新建指令不能固化在会话初始化时。
      extensionFactories: [pi => {
        pi.on('before_agent_start', async ({ systemPromptOptions }) => {
          systemPromptOptions.sections.game_state = await gameStatePrompt(dir, justCreated)
        })
      }],
    })
    await resourceLoader.reload()
    return resourceLoader
  }

  async function startSession(fresh) {
    const dir = sessionDir()
    await fs.mkdir(dir, { recursive: true })
    const settingsManager = SettingsManager.inMemory()
    const resourceLoader = await makeLoader(project, settingsManager)
    let sessionManager
    if (fresh) sessionManager = SessionManager.create(project, dir)
    else {
      try { sessionManager = SessionManager.continueRecent(project, dir) }
      catch { sessionManager = SessionManager.create(project, dir) }
    }
    const model = chooseModel()
    if (!model) throw Error('这个供应商没有可用模型')
    if (model.id !== prefs.model || model.provider !== prefs.provider) {
      prefs.provider = model.provider
      prefs.model = model.id
      await savePrefs()
    }
    const created = await createAgentSession({
      cwd: project,
      agentDir,
      model,
      thinkingLevel: 'low',
      modelRuntime: runtime,
      settingsManager,
      resourceLoader,
      sessionManager,
      tools: TOOLS,
      customTools: [newGameTool(), checkGameTool(project)],
    })
    bind(created.session)
  }

  async function ensureSession(fresh = false) {
    if (startLock) await startLock
    if (session && !fresh) return
    let release
    const gate = new Promise(resolve => { release = resolve })
    startLock = gate
    try {
      if (fresh) await stopSession()
      if (!session) await startSession(fresh)
    } finally {
      startLock = null
      release()
    }
  }

  async function openPath(dir, { fresh = false } = {}) {
    await ready
    if (startLock) await startLock
    const resolved = await fs.realpath(dir)
    const root = await fs.realpath(gamesDir)
    const stat = await fs.stat(resolved)
    if (!stat.isDirectory() || !isInside(root, resolved)) throw Error('没有这款游戏')
    justCreated = fresh
    epoch += 1
    if (session?.isStreaming) await session.abort().catch(() => {})
    await stopSession()
    stopWatch()
    project = resolved
    prefs.project = resolved
    await savePrefs()
    onRoot(resolved)
    await refreshGames()
    previewMark = ''
    error = ''
    await refreshPreview()
    armWatch(resolved)
    try { await ensureSession(false) }
    catch (err) { error = err.message || '开发助理没有启动' }
    return publish()
  }

  return {
    async status() {
      await ready
      await refreshGames()
      if (!project && prefs.project) {
        opening ??= (async () => {
          try {
            const resolved = await fs.realpath(prefs.project)
            const root = await fs.realpath(gamesDir)
            if (!isInside(root, resolved)) throw Error('skip')
            await openPath(resolved, { fresh: false })
          } catch (err) {
            prefs.project = ''
            if (err?.message !== 'skip') error = err.message || '上次的游戏目录打不开'
            await savePrefs()
          }
        })().finally(() => { opening = null })
        await opening
      }
      return snapshot()
    },
    async models(providerId) {
      await ready
      if (!knownProvider(providerId)) throw Error('不支持这个供应商')
      const endpoint = endpointOf(prefs.endpoint)
      const meta = providerMeta(providerId)
      const suggested = providerId === CUSTOM ? endpoint.model : meta[2]
      const models = runtime.getModels(providerId).map(item => item.id).filter(id => !id.includes(':batch'))
      const ordered = models.includes(suggested) ? [suggested, ...models.filter(id => id !== suggested)] : models
      return {
        id: providerId,
        label: providerId === CUSTOM ? '自定义' : meta[1],
        suggested,
        signedIn: runtime.hasConfiguredAuth(providerId),
        models: ordered,
        endpoint: providerId === CUSTOM ? endpoint : undefined,
      }
    },
    openPath,
    async select(id) {
      await ready
      if (!isGameId(id)) throw Error('没有这款游戏')
      if (running) throw Error('助理还在写，先等这一轮结束或停止')
      let resolved
      try { resolved = await fs.realpath(path.join(gamesDir, id)) }
      catch (err) {
        if (err?.code === 'ENOENT') throw Error('没有这款游戏')
        throw err
      }
      if (project === resolved) return snapshot()
      return openPath(resolved, { fresh: false })
    },
    project() { return project },
    async refresh() {
      if (!project) {
        await refreshGames()
        return snapshot()
      }
      game = await readGame(project)
      const item = games.find(entry => entry.id === path.basename(project))
      if (item) item.name = game.name
      stamp = Date.now()
      sendPreview()
      return snapshot()
    },
    async prompt(text, depth = 0) {
      await ready
      const value = String(text || '').replaceAll('\0', '').trim()
      if (!value) return snapshot()
      if (value.length > 8000) throw Error('这条消息太长了')
      if (running && depth === 0) throw Error('助理还在写，先等这一轮结束或停止')
      const turnId = depth === 0 ? ++turn : turn
      pendingNew = null
      if (!project) await openPath(await scaffold(value), { fresh: true })
      if (!project) throw Error('没能新建游戏')
      const ticket = epoch
      error = ''
      try { await ensureSession(false) }
      catch (err) {
        error = err.message || '开发助理没有启动'
        publish()
        throw Error(error)
      }
      if (ticket !== epoch) return snapshot()
      const model = session?.model
      if (!model || model.id === 'unknown' || !runtime.hasConfiguredAuth(model.provider)) {
        error = '先在右上角配置模型和 API Key'
        publish()
        throw Error(error)
      }
      running = true
      draft = ''
      publish()
      try {
        await session.prompt(value)
      } catch (err) {
        if (ticket !== epoch) return snapshot()
        pendingNew = null
        error = err.message || '助理这次没有完成'
        running = false
        draft = ''
        publish()
        throw Error(error)
      } finally {
        if (ticket === epoch) justCreated = false
      }
      if (ticket !== epoch) return snapshot()
      const created = pendingNew
      pendingNew = null
      if (created && depth < 1 && turnId === turn) {
        running = true
        await openPath(created, { fresh: true })
        if (turnId !== turn) {
          running = false
          draft = ''
          return publish()
        }
        return this.prompt(value, depth + 1)
      }
      running = false
      draft = ''
      return publish()
    },
    async abort() {
      turn += 1
      pendingNew = null
      if (!session) return snapshot()
      await session.abort().catch(() => {})
      running = false
      draft = ''
      return publish()
    },
    async configure({ provider, model, apiKey, logout, endpoint } = {}) {
      await ready
      if (provider && !knownProvider(provider)) throw Error('不支持这个供应商')
      const key = typeof apiKey === 'string' ? apiKey.trim() : ''
      const previousEndpoint = { ...prefs.endpoint }
      if (provider === CUSTOM && !logout) {
        const next = endpointOf({ ...prefs.endpoint, ...endpoint, model: model || endpoint?.model })
        assertEndpoint(next)
        if (!key && !runtime.hasConfiguredAuth(CUSTOM)) throw Error('先填写 API Key')
        prefs.endpoint = next
        try {
          await writeModels()
          const refreshed = await runtime.refresh({ allowNetwork: false, providers: [CUSTOM] })
          const failed = refreshed.errors?.get(CUSTOM)
          if (failed || !runtime.getProvider(CUSTOM)) throw Error(failed?.message || '自定义接口没有接上')
        } catch (err) {
          prefs.endpoint = previousEndpoint
          await writeModels().catch(() => {})
          throw err
        }
      }
      if (provider) prefs.provider = provider
      if (provider === CUSTOM && !logout) prefs.model = prefs.endpoint.model
      else if (model) prefs.model = String(model)
      error = ''
      if (logout && prefs.provider) await runtime.logout(prefs.provider).catch(() => {})
      if (key && !logout) await login(prefs.provider, key)
      const picked = chooseModel()
      if (picked) {
        prefs.provider = picked.provider
        prefs.model = picked.id
      }
      await savePrefs()
      if (session && picked) await session.setModel(picked)
      else if (project) {
        try { await ensureSession(false) }
        catch (err) { error = err.message || '开发助理没有启动' }
      }
      return publish()
    },
    async reset() {
      await ready
      if (!project) return snapshot()
      epoch += 1
      if (session?.isStreaming) await session.abort().catch(() => {})
      error = ''
      try { await ensureSession(true) }
      catch (err) { error = err.message || '没能开始新对话' }
      draft = ''
      running = false
      return publish()
    },
    async dispose() {
      epoch += 1
      clearInterval(previewPoll)
      previewPoll = null
      await stopSession()
      stopWatch()
    },
  }
}
