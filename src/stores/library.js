import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

export const errorText = err => err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

export const useLibrary = defineStore('library', () => {
  const installed = ref([])
  const all = computed(() => installed.value)
  const notice = ref('')
  let timer
  function toast(message) {
    notice.value = message
    clearTimeout(timer)
    timer = setTimeout(() => notice.value = '', 3600)
  }

  const prefs = ref({ history: {}, layout: 'grid', sort: 'default' })
  try {
    const saved = JSON.parse(localStorage.getItem('port'))
    if (saved && typeof saved === 'object') {
      delete saved.likes
      Object.assign(prefs.value, saved)
    }
    localStorage.setItem('port', JSON.stringify(prefs.value))
  } catch { /* Start with defaults if storage is unavailable. */ }
  watch(prefs, value => localStorage.setItem('port', JSON.stringify(value)), { deep: true })

  async function launch(game) {
    try {
      if (!window.box) {
        toast('请使用桌面版启动游戏')
        return
      }
      if (!await window.box.launch(game.id)) return
      prefs.value.history[game.id] = Date.now()
      return true
    } catch (e) { toast(errorText(e)) }
  }
  async function remove(game) {
    await window.box.remove(game.id)
    installed.value = installed.value.filter(g => g.id !== game.id)
    delete prefs.value.history[game.id]
    toast(`已移除「${game.name}」`)
  }
  async function exportZip(game) {
    try {
      if (!window.box) {
        toast('请使用桌面版导出游戏')
        return
      }
      const dest = await window.box.exportZip(game.id)
      if (dest) toast(`已导出「${game.name}」`)
      return dest
    } catch (e) { toast(errorText(e)) }
  }
  async function refresh() {
    if (!window.box) return
    try { installed.value = await window.box.list() } catch (e) { toast(errorText(e)) }
  }
  return { installed, all, notice, prefs, launch, remove, exportZip, refresh, toast }
})
