<script setup>
import { computed, ref } from 'vue'
import { LayoutGrid, List, ChevronDown, Heart, Ellipsis, Play, Gamepad2 } from '@lucide/vue'
import { useLibrary } from '@/stores/library'
import GameDialog from './components/GameDialog.vue'

const props = defineProps({ favorites: Boolean, query: String })
defineEmits(['home'])
const store = useLibrary()
const detail = ref(null)
const visible = computed(() => {
  const list = store.all.filter(g => (!props.favorites || store.liked(g)) &&
    [g.name, g.genre, g.repo].join(' ').toLowerCase().includes(props.query))
  const { history, sort } = store.prefs
  if (sort === 'recent') list.sort((a,b) => (history[b.id] || 0) - (history[a.id] || 0))
  if (sort === 'name') list.sort((a,b) => a.name.localeCompare(b.name, 'zh-CN'))
  return list
})
</script>

<template>
  <div class="row toolbar">
    <h2>{{ query ? '搜索结果' : favorites ? '我的收藏' : '全部游戏' }}<small>{{ visible.length }}</small></h2>
    <label class="sort">
      <select v-model="store.prefs.sort" aria-label="排序">
        <option value="default">默认排序</option>
        <option value="recent">最近游玩</option>
        <option value="name">游戏名称</option>
      </select>
      <ChevronDown :size="15"/>
    </label>
    <div class="switch">
      <button v-for="([key, icon, title]) in [['grid',LayoutGrid,'网格'],['list',List,'列表']]" :key="key"
        :title="title" :aria-pressed="store.prefs.layout===key" @click="store.prefs.layout=key">
        <component :is="icon" :size="17"/>
      </button>
    </div>
  </div>
  <div class="games" :class="store.prefs.layout">
    <article v-for="g in visible" :key="g.id">
      <button class="cover" :title="`查看 ${g.name}`" @click="detail = g">
        <img v-if="g.cover" :src="g.cover" alt="" :class="{pixels:g.builtin, flight:g.id==='flight'}">
        <Gamepad2 v-else :size="54"/>
        <span><Play :size="20" fill="currentColor"/></span>
      </button>
      <div class="caption">
        <button class="info" @click="detail=g">
          <strong>{{ g.name }}</strong>
          <span>{{ g.genre }}<template v-if="!g.builtin && !g.broken"> · {{ g.repo ? 'GitHub' : '本地' }}</template></span>
        </button>
        <button class="icon" :class="{liked:store.liked(g)}" :title="store.liked(g) ? '取消收藏' : '收藏'"
          :aria-pressed="store.liked(g)" @click="store.toggle(g)">
          <Heart :fill="store.liked(g) ? 'currentColor' : 'none'" :size="18"/>
        </button>
        <button class="icon" title="游戏详情" @click="detail=g"><Ellipsis :size="20"/></button>
      </div>
    </article>
  </div>
  <div v-if="!visible.length" class="empty">
    <Gamepad2 :size="48"/>
    <h3>{{ query ? '没有找到匹配的游戏' : '还没有收藏游戏' }}</h3>
    <button class="secondary" @click="$emit('home')">返回游戏库</button>
  </div>
  <GameDialog v-if="detail" :game="detail" @close="detail=null" />
</template>

<style scoped>
.toolbar { margin:6px 0 19px; gap:18px }
small { margin-left:10px; font-size:13px; color:#adb0bd; padding:2px 8px; border-radius:7px; background:#272830; vertical-align:middle }
.sort { display:flex; align-items:center; position:relative; color:#bbbcc7 }
.sort svg { position:absolute; right:0; pointer-events:none }
select { font:inherit; cursor:pointer; appearance:none; padding:6px 22px 6px 0; color:inherit; background:none; border:0 }
option { background:#21232b }
.games { display:grid; gap:22px 20px }
.grid { grid-template-columns:repeat(4,minmax(0,1fr)) }
article { min-width:0; background:var(--panel); border-radius:15px; overflow:hidden; box-shadow:0 0 0 1px #ffffff0d; transition:.22s; animation:rise .35s both }
article:hover { transform:translateY(-3px); box-shadow:0 8px 23px #0003,0 0 0 1px #ffffff30 }
.cover { width:100%; aspect-ratio:1.78; background:linear-gradient(135deg,#593655,#222949); position:relative; overflow:hidden }
.cover img { width:100%; height:100%; object-fit:cover; position:absolute; inset:0; transition:.35s }
.pixels { image-rendering:pixelated }
.flight { object-position:84% center }
.cover:hover img { transform:scale(1.045); filter:brightness(.76) }
.cover span { position:absolute; display:grid; place-items:center; width:48px; height:48px; border-radius:50%; background:var(--accent); color:white; opacity:0; transform:scale(.8); transition:.2s }
.cover:is(:hover,:focus-visible) span { opacity:1; transform:none }
.caption { display:flex; align-items:center; padding:15px 10px 16px 17px; gap:2px; min-width:0 }
.info { display:grid; flex:1; gap:5px; text-align:left; min-width:0; justify-content:stretch }
.info strong,.info span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.info strong { font-size:17px; letter-spacing:.025em }
.info span { font-size:13px; color:var(--muted) }
.list { gap:12px; grid-template-columns:1fr }
.list article { display:flex }
.list .cover { width:148px }
.list .caption { flex:1; padding-inline:24px }
.empty { text-align:center; padding:14vh 0; color:var(--muted) }
@media(max-width:1080px) { .grid { grid-template-columns:repeat(3,minmax(0,1fr)) } }
@media(max-width:790px) { .grid { grid-template-columns:repeat(2,minmax(0,1fr)) } }
@media(max-width:520px) { .grid { grid-template-columns:1fr } .toolbar { gap:10px } }
</style>
