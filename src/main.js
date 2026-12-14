import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'

if (navigator.userAgent.includes('Electron') && navigator.userAgent.includes('Macintosh')) {
  document.documentElement.classList.add('electron-darwin')
}

const app = createApp(App)

app.use(createPinia())

app.mount('#app')
