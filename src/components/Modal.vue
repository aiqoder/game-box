<script setup>
import { ref, onMounted } from 'vue'
import { X } from '@lucide/vue'
defineProps({ title: String, busy: Boolean, wide: Boolean, gameDetail: Boolean })
defineEmits(['close'])
const modal = ref(null)
onMounted(() => modal.value.showModal())
</script>

<template>
  <dialog ref="modal" :class="{ wide, 'game-detail': gameDetail }" :aria-label="title" @cancel.prevent="!busy && $emit('close')"
    @click.self="!busy && $emit('close')">
    <div class="modal-body">
      <div class="row modal-title">
        <h2>{{ title }}</h2>
        <button class="icon" aria-label="关闭" :disabled="busy" @click="$emit('close')"><X :size="19"/></button>
      </div>
      <slot/>
    </div>
  </dialog>
</template>
