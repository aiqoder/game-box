<script setup>
import { ref } from 'vue'
import { Download, FolderOpen } from '@lucide/vue'
import { errorText } from '@/stores/library'
defineEmits(['add'])
const version = window.box?.nodeVersion
const message = ref('')
async function create() {
  try {
    const dest = await window.box.template()
    if (dest) message.value = `已创建：${dest}`
  } catch(e) { message.value = errorText(e) }
}
</script>

<template>
  <section>
    <div class="intro">
      <span>GAMEBOX / DEV</span>
      <h1>开发你的游戏</h1>
      <p>从一个可以本地存档的点击游戏开始。使用原生 JavaScript、Vue 或任意能构建为网页的引擎，按需加入 Node.js 后端。</p>
      <div class="row">
        <button class="primary" :disabled="!version" @click="create"><Download :size="17"/>导出游戏模板</button>
        <button class="secondary" @click="$emit('add')"><FolderOpen :size="17"/>导入游戏</button>
      </div>
      <p v-if="message">{{ message }}</p>
      <p v-if="!version">请使用桌面版导出模板。源码位于 starter/。</p>
    </div>
    <div class="code">
      <span>game.json</span>
      <pre>{
  "name": "星光节拍",
  "version": "1.0.0",
  "genre": "节奏",
  "entry": "index.html",
  "node": "backend.cjs"
}</pre>
      <p v-if="version">内置 Node.js {{ version }}</p>
    </div>
  </section>
  <h2>从本地到 GitHub</h2>
  <div class="steps">
    <div><span>01 / 创建</span><h3>编写游戏包</h3><p>在根目录放置 game.json。entry 指向 HTML，node 可省略。第三方依赖请预先打包，安装时不会运行 npm。</p></div>
    <div><span>02 / 验证</span><h3>本地导入</h3><p>从「添加游戏」选择本地目录。前端通过 window.pixelport 收发消息，后端使用 process.parentPort。修改后请移除并重新导入。</p></div>
    <div><span>03 / 分享</span><h3>发布公开仓库</h3><p>把游戏包内容推送到 GitHub 公开仓库的默认分支。分享仓库地址，玩家即可粘贴安装。</p></div>
  </div>
</template>

<style scoped>
section,.steps { display:grid; grid-template-columns:1.25fr 1fr; gap:22px }
section { padding:4%; background:linear-gradient(110deg,#272438,#1a1a26); border-radius:18px; align-items:center; margin-bottom:36px }
h1 { font-size:clamp(28px,3vw,44px); margin:16px 0 }
span { color:#ff906b; font:bold 14px monospace }
p { color:#bdbfcf; line-height:1.9; overflow-wrap:anywhere }
.row { margin-top:24px; flex-wrap:wrap }
.code,.steps>div { padding:25px; background:var(--panel); border-radius:14px }
.code { background:#11111b }
pre { color:#e3dfca; line-height:1.7 }
.steps { grid-template-columns:repeat(3,1fr); margin-top:20px }
@media(max-width:760px){ section,.steps { grid-template-columns:1fr } }
</style>
