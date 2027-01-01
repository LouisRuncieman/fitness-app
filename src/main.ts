import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/hanken-grotesk/wght.css'
import { createApp } from 'vue'
import App from './App.vue'
import { finishRestore } from './backup/backup'
import { keepSafe } from './backup/safety'
import { describe } from './describe'
import { refreshList } from './log/library'
import { loadProgram } from './program/current'
import RestoreProblem from './screens/RestoreProblem.vue'
import './style.css'
import { startTheme } from './theme'

startTheme()
void refreshList()
// So the built-in program is never shown first. The app must start whatever happens to the file.
const start = () => createApp(App).mount('#app')
const load = () => void Promise.race([loadProgram(), new Promise((done) => setTimeout(done, 2000))]).then(start, start)
// Before anything else, because half a restore must not be added to.
finishRestore().then(
  (isDone) => (isDone ? location.reload() : void keepSafe().then(load)),
  (cause: unknown) => createApp(RestoreProblem, { cause: describe(cause) }).mount('#app'),
)
