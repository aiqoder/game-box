<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { ArrowUp, Check, FilePen, FilePlus, FileText, Folder, FolderSearch, FolderTree, Library, MessageSquarePlus, Plus, RotateCw, Search, Settings, Square, Terminal, Wrench } from '@lucide/vue'
import { errorText, useLibrary } from '@/stores/library'
import UiDialog from '@/components/ui/UiDialog.vue'
import UiSelect from '@/components/ui/UiSelect.vue'
import { renderMarkdown } from './markdown.js'

const store = useLibrary()
const desktop = !!window.box?.studio
const booting = ref(desktop)
const failure = ref('')
const project = ref('')
const games = ref([])
const name = ref('')
const entry = ref('')
const previewError = ref('')
const stamp = ref(0)
const running = ref(false)
const draft = ref('')
const signedIn = ref(false)
const provider = ref('deepseek')
const model = ref('')
const providers = ref([])
const messages = ref([])
const input = ref('')
const sending = ref(false)
const settings = ref(false)
const saving = ref(false)
const catalog = ref([])
const loadingModels = ref(false)
const form = ref({ provider: 'deepseek', model: '', key: '', api: 'openai-completions', baseUrl: '' })
const endpoint = ref({ api: 'openai-completions', baseUrl: '', model: '' })
const log = ref(null)
const follow = ref(true)
const revision = ref(-1)
const baseline = ref(false)
const pending = []
let hinted = false
let off = () => {}

const folder = computed(() => project.value.split(/[\\/]/).filter(Boolean).at(-1) || '')
const gameOptions = computed(() => games.value.map(item => ({
  value: item.id,
  label: item.name && item.name !== '新游戏' ? item.name : item.id,
  title: item.id,
})))
const modelLabel = computed(() => signedIn.value ? `${providerName(provider.value)} · ${model.value}` : '未配置模型')
const providerOptions = computed(() => providers.value.map(item => ({
  value: item.id,
  label: item.signedIn ? `${item.label} · 已保存` : item.label,
})))
const modelOptions = computed(() => catalog.value.map(id => ({ value: id, label: id })))
const custom = computed(() => form.value.provider === 'custom')
const editingSignedIn = computed(() => !!providers.value.find(item => item.id === form.value.provider)?.signedIn)
const apiOptions = [
  { value: 'openai-completions', label: 'OpenAI 兼容' },
  { value: 'anthropic-messages', label: 'Anthropic 兼容' },
]
const basePlaceholder = computed(() => form.value.api === 'anthropic-messages' ? 'https://api.anthropic.com' : 'https://api.openai.com/v1')
const canSend = computed(() => desktop && signedIn.value && !running.value && !sending.value)
const placeholder = computed(() => {
  if (!desktop) return '请使用桌面版和助理对话'
  if (booting.value) return '正在启动开发助理'
  if (!signedIn.value) return '先配置模型和 API Key'
  if (running.value) return project.value ? '助理正在改这款游戏' : '助理正在新建游戏'
  if (!project.value) return '描述想做的游戏'
  return '描述要改的地方，或要做的新游戏'
})
const createIdeas = [
  { n: '01', title: '做个躲避游戏', note: '方块落下，左右躲开', prompt: '做一个 30 秒的躲避游戏：方块从上方落下，玩家用左右方向键移动。写好 game.json、封面和能玩的页面。' },
  { n: '02', title: '做个点星星', note: '从模板的玩法开始', prompt: '基于现在的模板，做成一款点击星星计分的小游戏，写上游戏名和一句介绍，并画一张封面。' },
  { n: '03', title: '做个接水果', note: '篮子左右移动', prompt: '做一个接水果的小游戏：水果落下，玩家左右移动篮子接住。写好 game.json、封面和能玩的页面。' },
]
const editIdeas = [
  { n: '01', title: '做个躲避游戏', note: '方块落下，左右躲开', prompt: '把这个游戏改成一个 30 秒的躲避游戏：方块从上方落下，玩家用左右方向键移动。保留 game.json。' },
  { n: '02', title: '给星光节拍加演出', note: '背景、命中缩放、结算分数', prompt: '保留现在的玩法，给星光节拍加上渐变背景、命中时的缩放，并在结束后显示这局分数。' },
  { n: '03', title: '先说说怎么玩', note: '只阅读，先不改文件', prompt: '阅读当前游戏，用三句话告诉我它怎么玩，先不要改文件。' },
]
const ideas = computed(() => project.value ? editIdeas : createIdeas)
const toolMeta = {
  read: ['读取', FileText],
  write: ['写入', FilePlus],
  edit: ['修改', FilePen],
  bash: ['运行', Terminal],
  new_game: ['新建', Plus],
  check_game: ['检查', Check],
  grep: ['搜索', Search],
  find: ['查找', FolderSearch],
  ls: ['列出', FolderTree],
}
const presence = computed(() => {
  if (!desktop) return { key: 'idle', text: '仅桌面版可用' }
  if (booting.value) return { key: 'busy', text: '正在启动' }
  if (!signedIn.value) return { key: 'idle', text: '未配置模型' }
  if (!project.value) return { key: 'ready', text: '可以说想做的游戏' }
  if (running.value) return { key: 'busy', text: '正在改这款游戏' }
  if (failure.value) return { key: 'bad', text: '出错了' }
  return { key: 'ready', text: '可以开始' }
})
const thread = computed(() => {
  const blocks = []
  let activity = null
  const flush = () => {
    if (!activity) return
    blocks.push(activity)
    activity = null
  }
  for (const item of messages.value) {
    if (item.role === 'tool') {
      if (!activity) activity = { id: `act-${item.id}`, role: 'activity', items: [] }
      activity.items.push(item)
    } else {
      flush()
      blocks.push(item)
    }
  }
  flush()
  if (draft.value) blocks.push({ id: 'draft', role: 'assistant', text: draft.value, streaming: true })
  return blocks
})
function toolVerb(name) {
  return toolMeta[name]?.[0] || name
}
function toolIcon(name) {
  return toolMeta[name]?.[1] || Wrench
}
function stepState(items) {
  if (items.some(item => item.pending)) return 'busy'
  if (items.some(item => item.failed)) return 'bad'
  return 'ready'
}
function activityTitle(items) {
  if (items.some(item => item.pending)) return '正在动手'
  const failed = items.filter(item => item.failed).length
  if (failed) return `${items.length} 个动作，${failed} 个失败`
  return `${items.length} 个动作`
}

function providerName(id) {
  return providers.value.find(item => item.id === id)?.label || id || '模型'
}
function frameSrc() {
  if (!entry.value) return ''
  const path = entry.value.split('/').map(encodeURIComponent).join('/')
  return `pixel://studio/${path}?v=${stamp.value}`
}
function applyPreview(payload) {
  name.value = payload.name
  entry.value = payload.entry
  previewError.value = payload.previewError
  stamp.value = payload.stamp
  if (Array.isArray(payload.games)) games.value = payload.games
}
function applyDelta(payload) {
  if (payload.revision < revision.value) return
  revision.value = payload.revision
  draft.value += payload.text
}
function applyState(state) {
  if (!state || state.revision < revision.value) return
  revision.value = state.revision
  baseline.value = true
  project.value = state.project || ''
  games.value = state.games || []
  name.value = state.name || ''
  entry.value = state.entry || ''
  previewError.value = state.previewError || ''
  stamp.value = state.stamp || 0
  running.value = !!state.running
  draft.value = state.draft || ''
  if (state.error) failure.value = state.error
  else if (state.running === false) failure.value = ''
  signedIn.value = !!state.signedIn
  provider.value = state.provider || 'deepseek'
  model.value = state.model || ''
  providers.value = state.providers || []
  messages.value = state.messages || []
  if (state.endpoint) endpoint.value = { ...endpoint.value, ...state.endpoint }
  if (state.error) failure.value = state.error
  if (!settings.value) {
    form.value.provider = provider.value
    form.value.model = model.value
    form.value.api = endpoint.value.api
    form.value.baseUrl = endpoint.value.baseUrl
  }
  const queued = pending.splice(0)
  for (const item of queued) {
    if (item.type === 'delta' && item.revision > revision.value) applyDelta(item)
    else if (item.type === 'state' && item.state?.revision > revision.value) applyState(item.state)
    else if (item.type === 'preview') applyPreview(item)
  }
  if (!hinted && !state.signedIn) {
    hinted = true
    openSettings()
  }
}
function onEvent(payload) {
  if (payload?.type === 'preview') {
    applyPreview(payload)
    return
  }
  if (!baseline.value) {
    pending.push(payload)
    return
  }
  if (payload.type === 'delta') applyDelta(payload)
  else if (payload.type === 'state') applyState(payload.state)
}
function onLogScroll() {
  const el = log.value
  if (!el) return
  follow.value = el.scrollHeight - el.scrollTop - el.clientHeight < 96
}
function fillEndpoint() {
  form.value.api = endpoint.value.api || 'openai-completions'
  form.value.baseUrl = endpoint.value.baseUrl || ''
  form.value.model = endpoint.value.model || ''
}
async function openSettings() {
  settings.value = true
  failure.value = ''
  form.value.provider = provider.value
  form.value.model = model.value
  form.value.api = endpoint.value.api
  form.value.baseUrl = endpoint.value.baseUrl
  if (provider.value === 'custom') fillEndpoint()
  if (!desktop || provider.value === 'custom') return
  try { await loadModels(form.value.provider) }
  catch (e) { failure.value = errorText(e) }
}
async function onProvider(id) {
  form.value.provider = id
  if (id === 'custom') {
    catalog.value = []
    fillEndpoint()
    return
  }
  await changeProvider()
}
function onApi(id) {
  const previous = form.value.api === 'anthropic-messages' ? 'https://api.anthropic.com' : 'https://api.openai.com/v1'
  form.value.api = id
  if (!form.value.baseUrl.trim() || form.value.baseUrl.trim() === previous) form.value.baseUrl = ''
}
async function loadModels(id) {
  loadingModels.value = true
  try {
    const result = await window.box.studio.models(id)
    catalog.value = result.models
    if (!result.models.includes(form.value.model)) form.value.model = result.suggested || result.models[0] || ''
  } finally { loadingModels.value = false }
}
async function changeProvider() {
  try { await loadModels(form.value.provider) }
  catch (e) { failure.value = errorText(e) }
}
async function saveSettings(logout = false) {
  saving.value = true
  failure.value = ''
  try {
    applyState(await window.box.studio.configure({
      provider: form.value.provider,
      model: form.value.model.trim(),
      apiKey: logout ? '' : form.value.key,
      logout,
      endpoint: form.value.provider === 'custom' ? {
        api: form.value.api,
        baseUrl: form.value.baseUrl.trim(),
        model: form.value.model.trim(),
      } : undefined,
    }))
    form.value.key = ''
    if (!logout) settings.value = false
  } catch (e) { failure.value = errorText(e) }
  finally { saving.value = false }
}
async function selectGame(id) {
  if (!desktop || !id || id === folder.value || running.value || sending.value) return
  failure.value = ''
  try {
    const state = await window.box.studio.select(id)
    if (state) applyState(state)
  } catch (e) { failure.value = errorText(e) }
}
async function reload() {
  try { await window.box.studio.refresh() }
  catch (e) { failure.value = errorText(e) }
}
async function reveal() {
  try { await window.box.studio.reveal() }
  catch (e) { failure.value = errorText(e) }
}
async function install() {
  failure.value = ''
  try {
    const game = await window.box.studio.install()
    await store.refresh()
    store.toast(`已装进游戏库「${game.name}」`)
  } catch (e) { failure.value = errorText(e) }
}
async function resetChat() {
  failure.value = ''
  try { applyState(await window.box.studio.reset()) }
  catch (e) { failure.value = errorText(e) }
}
async function send(text) {
  const value = (text ?? input.value).trim()
  if (!value || !canSend.value) return
  input.value = ''
  follow.value = true
  sending.value = true
  failure.value = ''
  try { applyState(await window.box.studio.prompt(value)) }
  catch (e) {
    failure.value = errorText(e)
    if (!messages.value.some(item => item.role === 'user' && item.text === value)) input.value = value
  } finally { sending.value = false }
}
async function stop() {
  try { applyState(await window.box.studio.abort()) }
  catch (e) { failure.value = errorText(e) }
}
function onComposerKey(event) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    send()
  }
}
watch(() => [messages.value.length, draft.value, messages.value.at(-1)?.detail], async () => {
  if (!follow.value) return
  await nextTick()
  if (log.value) log.value.scrollTop = log.value.scrollHeight
})
onMounted(async () => {
  if (!desktop) return
  off = window.box.studio.onEvent(onEvent)
  try { applyState(await window.box.studio.status()) }
  catch (e) { failure.value = errorText(e) }
  finally { booting.value = false }
})
onUnmounted(() => off())
</script>

<template>
  <div class="studio">
    <section class="stage" aria-label="游戏预览">
      <header class="bar">
        <div class="title">
          <span class="kicker">PREVIEW</span>
          <UiSelect
            class="game-pick"
            :model-value="folder"
            :options="gameOptions"
            placeholder="选择游戏"
            variant="ghost"
            size="small"
            :disabled="!desktop || booting || running || sending"
            :searchable="6"
            search-placeholder="筛选游戏"
            @update:model-value="selectGame"
          />
          <small v-if="folder && gameOptions.find(item => item.value === folder)?.label !== folder" :title="project">{{ folder }}</small>
        </div>
        <div class="actions">
          <button type="button" :disabled="!project" title="刷新预览" @click="reload"><RotateCw :size="16" />刷新</button>
          <button type="button" :disabled="!project" title="在访达中显示" @click="reveal"><Folder :size="16" /></button>
          <button type="button" class="accent" :disabled="!project" @click="install"><Library :size="16" />装进游戏库</button>
        </div>
      </header>
      <div class="screen">
        <iframe v-if="entry" :key="stamp" :src="frameSrc()" :title="name || '游戏预览'" />
        <div v-else class="empty">
          <span class="kicker">PIXEL STAGE</span>
          <h2>{{ desktop ? '在这里看见游戏' : '预览需要桌面版' }}</h2>
          <p v-if="previewError && project">{{ previewError }}。告诉右边的助理要做什么，它会把页面写出来。</p>
          <p v-else-if="desktop">告诉右边的助理想做的游戏，它会建在默认目录里。也可以在上面选择一款已有的游戏继续改。</p>
          <p v-else>网页里只能看这个布局。用桌面版打开「开发者」，左边会跑正在写的游戏。</p>
        </div>
        <p v-if="running" class="live"><i />正在写入</p>
      </div>
    </section>

    <aside class="chat" aria-label="开发助理">
      <header class="bar">
        <div class="title">
          <span class="kicker">ASSISTANT</span>
          <strong>开发助理</strong>
          <small class="status"><i class="dot" :data-state="presence.key" />{{ presence.text }}</small>
        </div>
        <div class="actions">
          <button type="button" :disabled="!desktop || !project || running" title="新对话" @click="resetChat"><MessageSquarePlus :size="16" /></button>
          <button type="button" :disabled="!desktop" :aria-pressed="settings" :aria-expanded="settings" title="模型" @click="settings ? settings = false : openSettings()"><Settings :size="16" /></button>
        </div>
      </header>

      <UiDialog :show="settings" title="模型" width="440px" @update:show="settings = $event">
        <form id="model-settings" class="model-form" @submit.prevent="saveSettings(false)">
          <p>密钥只保存在这台电脑上，不会写进游戏目录。</p>
          <label class="field">供应商
            <UiSelect :model-value="form.provider" :options="providerOptions" :disabled="saving || !providerOptions.length" @update:model-value="onProvider" />
          </label>
          <label v-if="custom" class="field">协议
            <UiSelect :model-value="form.api" :options="apiOptions" :disabled="saving" @update:model-value="onApi" />
          </label>
          <label v-if="custom" class="field">接口地址
            <input v-model="form.baseUrl" type="url" inputmode="url" autocomplete="off" spellcheck="false" :placeholder="basePlaceholder" :disabled="saving">
          </label>
          <label v-if="custom" class="field">模型
            <input v-model="form.model" type="text" autocomplete="off" spellcheck="false" placeholder="服务商的模型名" :disabled="saving">
          </label>
          <label v-else class="field">模型
            <UiSelect
              :model-value="form.model"
              :options="modelOptions"
              :disabled="saving || loadingModels"
              :placeholder="loadingModels ? '正在读取模型…' : '选择模型'"
              :searchable="6"
              search-placeholder="筛选模型"
              @update:model-value="form.model = $event"
            />
          </label>
          <label class="field">API Key
            <input v-model="form.key" type="password" autocomplete="off" spellcheck="false" :placeholder="editingSignedIn ? '已保存在本机，留空则不修改' : '只保存在本机'" :disabled="saving">
          </label>
          <p v-if="custom">OpenAI 兼容走 Chat Completions，Anthropic 兼容走 Messages。地址留空时用该协议的默认地址。</p>
          <p v-if="failure" class="fail banner" role="alert">{{ failure }}</p>
        </form>
        <template #footer>
          <button type="button" class="quiet" :disabled="saving || !signedIn" @click="saveSettings(true)">清除密钥</button>
          <button class="primary" type="submit" form="model-settings" :disabled="saving || !form.model.trim()">保存</button>
        </template>
      </UiDialog>

      <div ref="log" class="log" @scroll="onLogScroll">
        <div v-if="booting" class="hello">
          <h2>正在启动</h2>
          <p>开发助理马上就好。</p>
        </div>
        <div v-else-if="!thread.length" class="hello">
          <template v-if="!desktop">
            <h2>助理在桌面版里</h2>
            <p>网页只能看这个布局。用桌面版打开「开发者」，才能对话、改游戏。</p>
          </template>
          <template v-else-if="!signedIn">
            <h2>先接上一个模型</h2>
            <p>密钥只保存在这台电脑上，不会写进游戏目录。</p>
            <button type="button" class="primary" @click="openSettings">配置模型</button>
          </template>
          <template v-else>
            <h2>{{ project ? '想改哪里，直接说' : '想做什么游戏' }}</h2>
            <p v-if="project">正在看「{{ name || folder }}」。保存之后，左边的预览会刷新。要做另一款，直接说。</p>
            <p v-else>说清楚玩法，助理会在默认目录里新建。做好的游戏会出现在左边的下拉框里，可以随时选回来继续改。</p>
            <div class="ideas">
              <button v-for="idea in ideas" :key="idea.n" type="button" @click="send(idea.prompt)">
                <span class="num">{{ idea.n }}</span>
                <span>
                  <strong>{{ idea.title }}</strong>
                  <small>{{ idea.note }}</small>
                </span>
              </button>
            </div>
          </template>
        </div>
        <template v-for="item in thread" :key="item.id">
          <article v-if="item.role === 'user'" class="user"><p>{{ item.text }}</p></article>
          <article v-else-if="item.role === 'assistant'" class="assistant" :class="{ streaming: item.streaming }">
            <div v-if="item.text" class="md" v-html="renderMarkdown(item.text)" />
            <p v-if="item.error" class="fail">{{ item.error }}</p>
          </article>
          <section v-else class="steps" :aria-label="activityTitle(item.items)">
            <p class="steps-title"><i class="dot" :data-state="stepState(item.items)" />{{ activityTitle(item.items) }}</p>
            <ol>
              <li v-for="step in item.items" :key="step.id" :class="{ pending: step.pending, failed: step.failed }">
                <component :is="toolIcon(step.name)" :size="14" />
                <b>{{ toolVerb(step.name) }}</b>
                <code v-if="step.detail" :title="step.detail">{{ step.detail }}</code>
                <span v-else />
                <Check v-if="!step.pending && !step.failed" class="ok" :size="13" />
                <span v-else-if="step.pending" class="spin" aria-label="进行中" />
                <span v-else class="mark">失败</span>
              </li>
            </ol>
          </section>
        </template>
      </div>

      <footer class="dock">
        <p v-if="failure && !settings" class="fail banner" role="alert">{{ failure }}</p>
        <div class="composer" :class="{ live: running || sending }">
          <textarea
            v-model="input"
            rows="2"
            :placeholder="placeholder"
            :disabled="!canSend && !running"
            aria-label="给开发助理的消息"
            @keydown="onComposerKey"
          />
          <div class="dock-bar">
            <button type="button" class="model" :disabled="!desktop" @click="settings ? settings = false : openSettings()">
              <i class="dot" :data-state="presence.key" />
              <span>{{ modelLabel }}</span>
            </button>
            <span v-if="canSend" class="hint">Enter 发送</span>
            <button v-if="running || sending" type="button" class="stop" @click="stop"><Square :size="12" />停止</button>
            <button v-else type="button" class="send" aria-label="发送" :disabled="!canSend || !input.trim()" @click="send()"><ArrowUp :size="18" /></button>
          </div>
        </div>
      </footer>
    </aside>
  </div>
</template>

<style scoped>
.studio { flex:1; min-height:0; height:auto; display:grid; grid-template-columns:minmax(0,1fr) minmax(340px,420px); border:1px solid #ffffff14; border-radius:18px; overflow:hidden; background:#12131a }
.stage, .chat { min-width:0; min-height:0; display:flex; flex-direction:column }
.stage { background:radial-gradient(900px 240px at 8% -10%, #ff704d2e, transparent 55%), #101116 }
.chat { position:relative; overflow:hidden; background:linear-gradient(180deg, #1c1a22 0%, #16171f 140px); border-left:1px solid #ffffff10 }
.bar { display:flex; align-items:center; gap:10px; flex-shrink:0; min-height:58px; padding:8px 12px; border-bottom:1px solid #ffffff10 }
.title { min-width:0; display:flex; flex-direction:column; margin-right:auto }
.title strong, .title small { overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.title small { color:#9b9daf }
.status { display:inline-flex; align-items:center; gap:7px }
.kicker { color:#ff906b; font:700 11px ui-monospace, monospace; letter-spacing:.14em }
.game-pick { max-width:100% }
.game-pick :deep(.trigger) { max-width:280px; padding-left:0; color:#f5f6fc; font-weight:700 }
.game-pick :deep(.label.placeholder) { font-weight:600; color:#9b9daf }
.game-pick :deep(.chevron) { color:#9b9daf }
.game-pick :deep(.trigger:hover),
.game-pick.open :deep(.trigger) { background:#ffffff12 }
.dot { width:7px; height:7px; border-radius:50%; background:#6e7080; flex-shrink:0 }
.dot[data-state="ready"] { background:#7dcaa5 }
.dot[data-state="busy"] { background:#ff704d; animation:blink 1.1s steps(1) infinite }
.dot[data-state="bad"] { background:#ff9a81 }
.actions { display:flex; align-items:center; gap:6px; flex-wrap:wrap; justify-content:flex-end }
.actions button { height:32px; padding:0 10px; border-radius:8px; background:#ffffff12; color:#f5f6fc }
.actions button.primary { background:var(--accent); color:white }
.actions button:hover:not(:disabled) { background:#ffffff22 }
.actions button.primary:hover:not(:disabled) { background:#ff8565 }
.accent { color:#ffd2c4 !important }
.screen { position:relative; flex:1; min-height:0; margin:14px; border-radius:16px; overflow:hidden; background:#090a10; border:1px solid #ffffff16; box-shadow:inset 0 0 0 1px #0006 }
iframe { width:100%; height:100%; background:#090a10 }
.empty { height:100%; display:flex; flex-direction:column; align-items:flex-start; justify-content:center; gap:8px; padding:8% 10%; }
.empty h2 { margin:0; font-size:28px }
.empty p { margin:0; color:#b7b9c8; line-height:1.7 }
.live { position:absolute; left:14px; bottom:12px; display:flex; align-items:center; gap:7px; margin:0; padding:6px 10px; border-radius:999px; background:#000a; color:#ffd0c3; font-size:12px }
.live i { width:7px; height:7px; border-radius:50%; background:#ff704d; box-shadow:0 0 0 4px #ff704d33 }
.log { flex:1; min-height:0; overflow:auto; padding:18px 14px 16px; display:flex; flex-direction:column; gap:18px }
.log:has(.hello) { justify-content:safe center }
.hello { display:flex; flex-direction:column; align-items:flex-start; gap:10px; margin:0; padding:8px 2px 12px }
.hello h2 { margin:0; font-size:26px; letter-spacing:-.03em; line-height:1.3; text-wrap:balance }
.hello p { margin:0; color:#b7b9c8; line-height:1.7 }
.hello .primary { align-self:flex-start; margin-top:4px }
.ideas { width:100%; margin-top:6px; display:flex; flex-direction:column; border:1px solid #ffffff12; border-radius:14px; overflow:hidden; background:#101218 }
.ideas button { height:auto; display:grid; grid-template-columns:28px minmax(0,1fr); gap:10px; align-items:center; padding:12px 14px; border-radius:0; background:transparent; text-align:left; border-top:1px solid #ffffff0c }
.ideas button:first-child { border-top:0 }
.ideas button:hover { background:#ffffff0c }
.ideas strong, .ideas small { display:block }
.ideas strong { font-weight:650 }
.ideas small { margin-top:2px; color:#9b9daf; line-height:1.4 }
.num { color:#ff906b; font:600 12px ui-monospace, SFMono-Regular, Menlo, monospace }
.user { align-self:flex-end; max-width:92%; padding:10px 12px; border-radius:14px 14px 5px 14px; background:#2a2c38; border:1px solid #ffffff14; color:#f6f7fb; white-space:pre-wrap; overflow-wrap:anywhere; line-height:1.6 }
.user p { margin:0 }
.assistant { color:#ececf4 }
.assistant .fail { margin:8px 0 0 }
.assistant.streaming .md::after { content:""; display:inline-block; width:7px; height:.95em; margin-left:3px; vertical-align:-.12em; background:#ff704d; animation:blink 1s steps(1) infinite }
.md { overflow-wrap:anywhere; line-height:1.7 }
.md :deep(p) { margin:0 0 .7em }
.md :deep(p:last-child) { margin-bottom:0 }
.md :deep(.h) { font-weight:700; letter-spacing:-.01em }
.md :deep(ul), .md :deep(ol) { margin:.15em 0 .75em; padding-left:1.15em }
.md :deep(li + li) { margin-top:.22em }
.md :deep(code) { font-family:ui-monospace, SFMono-Regular, Menlo, monospace; font-size:.92em; background:#ffffff12; padding:.05em .35em; border-radius:5px }
.md :deep(pre) { margin:.7em 0; padding:10px 12px; overflow:auto; background:#0c0d13; border:1px solid #ffffff12; border-radius:10px }
.md :deep(pre code) { display:block; background:none; padding:0; font-size:12px; line-height:1.55 }
.md :deep(.lang) { display:block; margin-bottom:6px; color:#8d8f9e; font-family:ui-monospace, SFMono-Regular, Menlo, monospace; font-size:11px; letter-spacing:.04em }
.steps { border:1px solid #ffffff12; border-radius:12px; background:#101218 }
.steps-title { display:flex; align-items:center; gap:8px; margin:0; padding:9px 10px 2px; color:#8e909e; font-size:12px }
.steps ol { list-style:none; margin:0; padding:4px 0 6px }
.steps li { display:grid; grid-template-columns:14px max-content minmax(0,1fr) auto; gap:8px; align-items:center; min-height:30px; padding:3px 10px; color:#b7b9c8; font-size:12px }
.steps li svg { color:#ff906b }
.steps b { font-weight:650; color:#f0f1f7 }
.steps code, .steps li > span:not(.spin):not(.mark) { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-family:ui-monospace, SFMono-Regular, Menlo, monospace; color:#d5d7e4 }
.steps li .ok { color:#7dcaa5 }
.mark { color:#ff9a81; font-family:inherit }
.spin { width:12px; height:12px; border-radius:50%; border:1.5px solid #ffffff30; border-top-color:#ff704d; animation:spin .7s linear infinite }
.fail { color:#ff9a81 }
.banner { margin:0; padding:8px 10px; border-radius:10px; background:#3a221c; border:1px solid #ff704d44; line-height:1.45 }
.model-form { display:grid; gap:14px }
.model-form > p { margin:0; color:var(--text-muted); font-size:13px; line-height:1.5 }
.field { display:grid; gap:6px; color:var(--text-muted); font-size:12px }
.field input { width:100%; height:40px; border:1px solid var(--ec-field-border); border-radius:10px; background:var(--ec-field); color:var(--text); font:inherit; padding:0 12px }
.field input:focus { outline:none; border-color:var(--accent) }
.field input:disabled { opacity:.5 }
.quiet { height:40px; padding:0 14px; border-radius:10px; background:#ffffff12; color:var(--text) }
.quiet:hover:not(:disabled) { background:#ffffff22 }
.dock { width:100%; min-width:0; flex-shrink:0; padding:10px 12px 18px; border-top:1px solid #ffffff10; background:#14151c; box-sizing:border-box }
.composer { display:flex; flex-direction:column; align-items:stretch; width:100%; min-width:0; box-sizing:border-box; padding:4px 6px 8px; border-radius:16px; background:#0e0f15; border:1px solid #ffffff18; box-shadow:0 0 0 1px #0006 }
.composer:focus-within, .composer.live { border-color:#ff704d88 }
textarea { display:block; width:100%; min-width:0; max-width:100%; box-sizing:border-box; resize:none; min-height:58px; max-height:160px; border:0; background:transparent; color:white; font:inherit; line-height:1.5; padding:8px 8px 4px }
textarea:focus { outline:none }
textarea:disabled { color:#8d8f9e }
.dock-bar { display:flex; align-items:center; gap:8px; padding:0 2px 2px 4px }
.model { min-width:0; max-width:62%; height:28px; padding:0 10px 0 8px; border-radius:999px; background:#ffffff0e; color:#c8cad6; font-size:12px; gap:6px }
.model:hover:not(:disabled) { background:#ffffff18 }
.model span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.hint { margin-left:auto; color:#6f7180; font-size:11px; white-space:nowrap }
.send, .stop { height:32px; border-radius:10px; flex-shrink:0 }
.send, .stop { margin-left:auto }
.send { width:32px; background:var(--accent); color:white }
.hint + .send, .hint + .stop { margin-left:0 }
.stop { width:auto; padding:0 10px; gap:6px; background:#ffffff14; color:#f5f6fc }
.stop:hover { background:#ffffff22 }
@keyframes blink { 50% { opacity:0 } }
@keyframes spin { to { transform:rotate(360deg) } }
@media (max-width:860px) {
  .studio { grid-template-columns:1fr; grid-template-rows:minmax(140px, 24vh) minmax(0, 1fr) }
  .chat { border-left:0; border-top:1px solid #ffffff10 }
  .hint { display:none }
  .dock-bar .send, .dock-bar .stop { margin-left:auto }
}
</style>
