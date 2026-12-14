<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, ChevronDown, Search, X } from '@lucide/vue'
import { useAnchoredPop } from './useAnchoredPop'

const props = defineProps({
  modelValue: { type: [String, Number], default: '' },
  options: { type: Array, default: () => [] },
  placeholder: { type: String, default: '请选择' },
  disabled: Boolean,
  size: { type: String, default: 'medium' },
  variant: { type: String, default: 'field' },
  clearable: Boolean,
  searchable: { type: [Boolean, Number], default: false },
  searchPlaceholder: { type: String, default: '搜索…' },
})

const emit = defineEmits(['update:modelValue', 'clear'])

const open = ref(false)
const triggerRef = ref(null)
const popRef = ref(null)
const { style: popStyle, prepare } = useAnchoredPop(
  open,
  triggerRef,
  popRef,
  () => props.variant === 'field',
)

const unavailable = computed(() => props.disabled || props.options.length === 0)
const selected = computed(() => props.options.find(option => option.value === props.modelValue) ?? null)
const showClear = computed(() => props.clearable && selected.value !== null && !props.disabled)

watch(unavailable, (value) => {
  if (value) open.value = false
})

function toggle() {
  if (unavailable.value) return
  if (!open.value) prepare()
  open.value = !open.value
}

function pick(option) {
  if (option.disabled) return
  emit('update:modelValue', option.value)
  open.value = false
}

function onClear() {
  open.value = false
  emit('clear')
}

const SEARCH_THRESHOLD = 10
const query = ref('')
const searchRef = ref(null)

const searchOn = computed(() => {
  if (props.searchable === false) return false
  const threshold = typeof props.searchable === 'number' ? props.searchable : SEARCH_THRESHOLD
  return props.options.length > threshold
})

const visibleOptions = computed(() => {
  if (!searchOn.value) return props.options
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return props.options
  return props.options.filter(option => String(option.label).toLowerCase().includes(keyword))
})

const noMatch = computed(() => searchOn.value && query.value.trim() && !visibleOptions.value.length)

watch(open, async (value) => {
  query.value = ''
  if (!value) return
  await nextTick()
  if (searchOn.value) searchRef.value?.focus()
  popRef.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
})

function onSearchKeydown(event) {
  if (event.isComposing) return
  if (event.key === 'Escape') {
    event.stopPropagation()
    open.value = false
    return
  }
  if (event.key !== 'Enter') return
  event.preventDefault()
  const first = visibleOptions.value.find(option => !option.disabled)
  if (first) pick(first)
}

function onPointerDown(event) {
  if (!open.value) return
  const target = event.target
  if (triggerRef.value?.contains(target) || popRef.value?.contains(target)) return
  open.value = false
}

onMounted(() => document.addEventListener('pointerdown', onPointerDown, true))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown, true))
</script>

<template>
  <div ref="triggerRef" class="ui-select" :class="[size, variant, { open, disabled: unavailable }]">
    <button
      type="button"
      class="trigger"
      :class="{ 'has-clear': showClear }"
      :disabled="unavailable"
      :aria-expanded="open"
      aria-haspopup="listbox"
      @click="toggle"
    >
      <span class="label" :class="{ placeholder: !selected }">{{ selected?.label || placeholder }}</span>
      <ChevronDown class="chevron" :size="14" />
    </button>
    <button v-if="showClear" type="button" class="clear" aria-label="清除" title="清除已选内容" @click="onClear">
      <X :size="10" />
    </button>
    <Teleport to="body">
      <div v-if="open" ref="popRef" class="select-pop" role="listbox" :style="popStyle">
        <div v-if="searchOn" class="select-search">
          <Search class="select-search-icon" :size="14" />
          <input
            ref="searchRef"
            v-model="query"
            type="text"
            class="select-search-input"
            :placeholder="searchPlaceholder"
            spellcheck="false"
            autocomplete="off"
            @keydown="onSearchKeydown"
          >
          <button v-if="query" type="button" class="select-search-clear" aria-label="清空搜索" @click="query = ''">
            <X :size="10" />
          </button>
        </div>
        <button
          v-for="option in visibleOptions"
          :key="`${typeof option.value}:${option.value}`"
          type="button"
          role="option"
          class="select-opt"
          :class="{ on: option.value === modelValue }"
          :title="option.title || option.label"
          :aria-selected="option.value === modelValue"
          :disabled="option.disabled"
          @click="pick(option)"
        >
          <span class="opt-label">{{ option.label }}</span>
          <Check v-if="option.value === modelValue" class="check" :size="15" />
        </button>
        <p v-if="noMatch" class="select-empty">没有匹配项</p>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.ui-select { position: relative; display: block; width: 100%; min-width: 0; max-width: 100% }
.ui-select.ghost { display: inline-block; width: fit-content; max-width: 100% }
.trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.ui-select.ghost .trigger { width: auto }
.ui-select.ghost.small .trigger { min-height: 28px; padding: 2px 8px; font-size: var(--ec-text-meta) }
.ui-select.ghost.medium .trigger { min-height: 32px; padding: 4px 10px; font-size: var(--ec-text-body) }
.ui-select.field .trigger {
  border: 1px solid var(--ec-field-border);
  border-radius: 10px;
  background: var(--ec-field);
  color: var(--text);
}
.ui-select.field.small .trigger { min-height: 32px; padding: 6px 10px; font-size: var(--ec-text-body) }
.ui-select.field.medium .trigger { min-height: 40px; padding: 10px 12px; font-size: var(--ec-text-body) }
.ui-select:not(.disabled) .trigger:hover,
.ui-select.open .trigger { color: var(--text); background: var(--surface-hover) }
.ui-select.field:not(.disabled) .trigger:hover,
.ui-select.field.open .trigger { background: var(--ec-field); border-color: #ffffff66 }
.trigger:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px }
.label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.label.placeholder { color: var(--text-dim) }
.trigger.has-clear .label { margin-right: 22px }
.clear {
  position: absolute;
  top: 50%;
  right: 32px;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--text-muted);
  transform: translateY(-50%);
  cursor: pointer;
}
.clear:hover { background: var(--surface-hover); color: var(--text) }
.chevron { flex-shrink: 0; opacity: .72; transition: transform .16s ease }
.ui-select.open .chevron { transform: rotate(180deg) }
.ui-select.disabled .trigger { opacity: .45; cursor: not-allowed }
.select-pop {
  box-sizing: border-box;
  overflow: auto;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elevated);
  box-shadow: var(--shadow);
  -webkit-app-region: no-drag;
}
.select-opt {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: var(--ec-text-body);
  text-align: left;
  cursor: pointer;
}
.select-opt:hover:not(:disabled) { background: var(--surface-hover) }
.select-opt.on { background: var(--accent-soft); color: #ffd2c4 }
.select-opt:disabled { opacity: .45; cursor: not-allowed }
.opt-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.check { flex-shrink: 0; color: var(--accent) }
.select-search {
  position: sticky;
  top: -4px;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 6px;
  margin: -4px -4px 4px;
  padding: 6px 8px 6px 10px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-elevated);
}
.select-search-icon { flex-shrink: 0; color: var(--text-muted) }
.select-search-input {
  flex: 1;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: var(--ec-text-meta);
  outline: none;
}
.select-search-input::placeholder { color: var(--text-dim) }
.select-search-clear {
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}
.select-search-clear:hover { background: var(--surface-hover); color: var(--text) }
.select-empty { margin: 0; padding: 10px; color: var(--text-dim); font-size: var(--ec-text-meta); text-align: center }
</style>
