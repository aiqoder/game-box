<script setup>
import { ref } from 'vue'
import { FolderOpen, GitBranch, Download } from '@lucide/vue'
import { errorText, useLibrary } from '@/stores/library'
import Modal from '@/components/Modal.vue'

const emit = defineEmits(['close', 'added'])
const store = useLibrary()
const local = ref(true)
const repo = ref('')
const busy = ref(false)
const error = ref('')
const desktop = !!window.box
async function install() {
  busy.value = true
  error.value = ''
  try {
    const game = await (local.value ? window.box.local() : window.box.github(repo.value))
    if (!game) return
    store.installed.unshift(game)
    store.toast(`已添加「${game.name}」`)
    emit('added')
    emit('close')
  } catch (e) {
    error.value = errorText(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Modal title="添加游戏" :busy="busy" @close="emit('close')">
    <form @submit.prevent="install">
      <div class="switch">
        <button type="button" :disabled="busy" :aria-pressed="local" @click="local=true; error=''"><FolderOpen :size="17"/>本地导入</button>
        <button type="button" :disabled="busy" :aria-pressed="!local" @click="local=false; error=''"><GitBranch :size="17"/>GitHub</button>
      </div>
      <p v-if="local">选择包含 game.json 的目录，或 gamebox / GitHub 导出的 zip 包。目录导入会忽略 .git 和 node_modules。</p>
      <template v-else>
        <p>下载公开仓库的默认分支。根目录需包含 game.json 和已构建的网页文件。</p>
        <input v-model.trim="repo" required :disabled="busy" aria-label="仓库地址" placeholder="https://github.com/owner/repo" spellcheck="false">
      </template>
      <p class="hint">安装不会执行脚本。安装目录名与 game.json 的 id 相同。含 Node.js 后端的游戏每次启动都需要你授权。</p>
      <p v-if="!desktop" class="error">网页仅供预览，请在 Electron 桌面端添加游戏。</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button class="primary" :disabled="busy || !desktop || (!local && !repo)">
        <Download :size="17"/>{{ busy ? '正在获取并校验…' : local ? '选择并导入' : '安装到游戏库' }}
      </button>
    </form>
  </Modal>
</template>

<style scoped>
.switch { width:100%; padding:4px }
.switch button { flex:1; height:38px }
form .primary { width:100%; height:44px }
input { border:1px solid #414450; border-radius:9px; width:100%; padding:13px; background:#111218; color:white; font:inherit }
</style>
