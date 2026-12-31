import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/hanken-grotesk/wght.css'
import { createApp } from 'vue'
import App from './App.vue'
import { loadProgram } from './program/current'
import './style.css'
import { startTheme } from './theme'

startTheme()
// So the built-in program is never shown first. The app must start whatever happens to the file.
const start = () => createApp(App).mount('#app')
void Promise.race([loadProgram(), new Promise((done) => setTimeout(done, 2000))]).then(start, start)
