import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/hanken-grotesk/wght.css'
import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
import { startTheme } from './theme'

startTheme()
createApp(App).mount('#app')
