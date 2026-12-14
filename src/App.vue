<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { Library, CodeXml } from '@lucide/vue'
import { useLibrary } from './stores/library'
import AppHeader from './components/AppHeader.vue'
import LibraryView from './views/library/index.vue'
import DeveloperView from './views/developer/index.vue'
import ImportDialog from './views/library/components/ImportDialog.vue'
import './style.css'

const tabs = [['游戏库', Library], ['开发者', CodeXml]]
const tab = ref(0)
const query = ref('')
const header = ref(null)
const importing = ref(false)
const store = useLibrary()
function navigate(index) {
  tab.value = index
  query.value = ''
  window.scrollTo(0, 0)
}
function shortcut(e) {
  if (document.querySelector('dialog[open]')) return
  const input = header.value?.input
  if (e.key === '/' && input && e.target !== input) {
    e.preventDefault()
    input?.focus()
  }
}
onMounted(() => {
  store.refresh()
  window.addEventListener('keydown', shortcut)
})
onUnmounted(() => window.removeEventListener('keydown', shortcut))
</script>

<template>
  <AppHeader
    ref="header"
    v-model:query="query"
    :tab="tab"
    :tabs="tabs"
    @navigate="navigate"
    @import="importing = true"
  />
  <main class="wrap" :class="{ 'studio-main': tab === 1 }">
    <DeveloperView v-if="tab === 1" />
    <LibraryView v-else :query="query.trim().toLowerCase()" @home="navigate(0)" />
  </main>
  <ImportDialog v-if="importing" @close="importing = false" @added="navigate(0)" />
  <Transition>
    <div v-if="store.notice" role="status" class="toast">{{ store.notice }}</div>
  </Transition>
</template>