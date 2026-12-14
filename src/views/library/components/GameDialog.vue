<script setup>
import { ref } from 'vue'
import { Download, Play, Trash2 } from '@lucide/vue'
import { useLibrary, errorText } from '@/stores/library'
import Modal from '@/components/Modal.vue'

const { game, confirmRemove = false } = defineProps({
  game: Object,
  confirmRemove: Boolean,
})
const emit = defineEmits(['close'])
const store = useLibrary()
const confirming = ref(confirmRemove)
const error = ref('')
const exporting = ref(false)
async function remove() {
  try {
    await store.remove(game)
    emit('close')
  } catch (e) { error.value = errorText(e) }
}
async function play() {
  if (await store.launch(game)) emit('close')
  else error.value = store.notice
}
async function exportZip() {
  exporting.value = true
  error.value = ''
  try {
    await store.exportZip(game)
  } catch (e) { error.value = errorText(e) }
  finally { exporting.value = false }
}
</script>

<template>
  <Modal :title="game.name" game-detail @close="emit('close')">
    <template v-if="confirming">
      <p>确定从游戏库移除？这会删除安装副本，保留存档和原始项目。</p>
      <div class="row">
        <button type="button" class="secondary" @click="confirming = false">取消</button>
        <button type="button" class="primary" @click="remove">确定移除</button>
      </div>
    </template>
    <template v-else>
      <div class="detail">
        <div class="stage" :class="{ 'stage--plain': !game.cover }">
          <img v-if="game.cover" :src="game.cover" alt="">
          <div v-if="!game.broken" class="play-center">
            <button type="button" class="primary play" @click="play">
              <Play :size="22" fill="currentColor" />
              开始游戏
            </button>
          </div>
        </div>
        <p class="meta">
          {{ game.genre }} · {{ game.repo || '本地导入' }}
          <template v-if="game.version"> · {{ game.version }}</template>
        </p>
        <p v-if="game.description" class="desc">{{ game.description }}</p>
        <p v-if="game.node" class="hint">需要运行 Node.js 后端：{{ game.node }}</p>
        <div class="foot">
          <button type="button" class="secondary subtle" :disabled="exporting || game.broken" @click="exportZip">
            <Download :size="16" />
            {{ exporting ? '正在导出…' : '导出 zip' }}
          </button>
          <button type="button" class="secondary subtle" @click="confirming = true">
            <Trash2 :size="16" />
            从库中移除
          </button>
        </div>
      </div>
    </template>
    <p v-if="error" class="error">{{ error }}</p>
  </Modal>
</template>

<style scoped>
.detail { display: grid; gap: 14px }
.stage {
  position: relative;
  border-radius: 14px;
  overflow: hidden;
  background: linear-gradient(145deg, #2a2b36, #181922);
  min-height: 280px;
  display: grid;
  place-items: center;
}
.stage img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  image-rendering: pixelated;
  filter: brightness(0.55) saturate(1.05);
}
.stage--plain { min-height: 220px; background: linear-gradient(160deg, #3d3550, #1e2130) }
.play-center {
  position: relative;
  z-index: 1;
  display: flex;
  justify-content: center;
  align-items: center;
  width: 100%;
  padding: 32px;
}
.play {
  min-width: 200px;
  height: 54px;
  font-size: 17px;
  border-radius: 14px;
  box-shadow: 0 12px 40px #0006, 0 0 0 1px #ffffff18;
}
.play:hover:not(:disabled) { transform: scale(1.03) }
.meta { margin: 4px 0 0; font-size: 13px; color: var(--muted); text-align: center }
.desc { margin: 0; text-align: center; font-size: 14px; line-height: 1.65; color: #cccdd8 }
.foot { display: flex; justify-content: center; flex-wrap: wrap; gap: 8px; padding-top: 4px }
.subtle {
  height: 36px;
  font-size: 13px;
  font-weight: 550;
  color: #b8bac8;
  background: transparent;
  border: 1px solid #ffffff14;
}
.subtle:hover { background: #ffffff0c; color: #fff }
</style>