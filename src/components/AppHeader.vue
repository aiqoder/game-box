<script setup>
import { ref } from 'vue'
import { Search, Plus, X } from '@lucide/vue'

defineProps({
  tab: Number,
  tabs: Array,
})
const emit = defineEmits(['navigate', 'import'])
const query = defineModel('query', { type: String })
const input = ref(null)
defineExpose({ input })
</script>

<template>
  <header class="app-header">
    <div class="wrap bar">
      <button class="brand" type="button" @click="emit('navigate', 0)">
        <img src="/port.svg" alt="">
        <span class="brand-text">gamebox</span>
      </button>
      <nav>
        <button
          v-for="([name, icon], i) in tabs"
          :key="name"
          type="button"
          :class="{ active: tab === i }"
          @click="emit('navigate', i)"
        >
          <component :is="icon" :size="18" />
          {{ name }}
        </button>
      </nav>
      <label v-if="tab !== 2" class="search">
        <Search :size="17" />
        <input
          ref="input"
          v-model="query"
          placeholder="搜索游戏"
          aria-label="搜索游戏"
          @keydown.esc="query = ''; input?.blur()"
        >
        <button v-if="query" type="button" aria-label="清空" @click="query = ''"><X :size="15" /></button>
        <kbd v-else>/</kbd>
      </label>
      <button type="button" class="primary add" @click="emit('import')">
        <Plus :size="18" :stroke-width="2.5" />
        添加游戏
      </button>
    </div>
  </header>
</template>