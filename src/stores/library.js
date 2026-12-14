import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

export const games = [
  ['grove', '森林跃动', '平台跳跃', '跨过林间的障碍，陪小兔奔向森林深处。'],
  ['drift', '霓虹疾驰', '竞速', '在霓虹点亮的高速公路上穿梭，挑战你的反应极限。'],
  ['tide', '深海微光', '休闲', '跟随海流，收集沉入深蓝的点点微光。'],
  ['bloom', '樱落神社', '记忆解谜', '在花瓣飘落的神社，翻开并找到相同的花牌。'],
  ['orbit', '星轨引力', '街机', '在两条星轨间切换，躲开迎面而来的陨石。'],
  ['flight', '落日航线', '飞行冒险', '驾驶小飞机穿越金色海岸，在落日余晖中收集星光。'],
].map(([id, name, genre, description]) => ({
  id, name, genre, description, builtin: true, cover: `./arcade/${id}.png`,
}))

export const errorText = err => err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

export const useLibrary = defineStore('library', () => {
  const installed = ref([])
  const preview = ref(null)
  const all = computed(() => [...installed.value, ...games])
  const notice = ref('')
  let timer
  function toast(message) {
    notice.value = message
    clearTimeout(timer)
    timer = setTimeout(() => notice.value = '', 3600)
  }

  const prefs = ref({ likes: [], history: {}, layout: 'grid', sort: 'default' })
  try {
    Object.assign(prefs.value, JSON.parse(localStorage.getItem('port')))
  } catch { /* Start with defaults if storage is unavailable. */ }
  watch(prefs, value => localStorage.setItem('port', JSON.stringify(value)), { deep: true })
  const liked = game => prefs.value.likes.includes(game.id)
  function toggle(game) {
    if (liked(game)) prefs.value.likes = prefs.value.likes.filter(id => id !== game.id)
    else prefs.value.likes.push(game.id)
  }

  async function launch(game) {
    try {
      if (window.box) {
        if (!await window.box.launch(game.id)) return
      } else if (game.builtin) preview.value = game
      prefs.value.history[game.id] = Date.now()
      return true
    } catch (e) { toast(errorText(e)) }
  }
  async function remove(game) {
    await window.box.remove(game.id)
    installed.value = installed.value.filter(g => g.id !== game.id)
    if (liked(game)) toggle(game)
    delete prefs.value.history[game.id]
    toast(`已移除「${game.name}」`)
  }
  async function refresh() {
    if (!window.box) return
    try { installed.value = await window.box.list() } catch (e) { toast(errorText(e)) }
  }
  return { installed, all, preview, notice, prefs, liked, toggle, launch, remove, refresh, toast }
})
