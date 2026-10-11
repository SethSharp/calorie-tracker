import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import './style.css'

// Ask Safari not to evict IndexedDB. Granted for home-screen installs
navigator.storage?.persist?.()

createApp(App).use(router).mount('#app')
