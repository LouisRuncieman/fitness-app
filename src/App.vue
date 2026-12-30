<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { localDate } from './program/program'
import LogBox from './screens/LogBox.vue'
import NotificationSettings from './screens/NotificationSettings.vue'
import TodayScreen from './screens/TodayScreen.vue'

const version = import.meta.env.VITE_APP_VERSION ?? 'dev'
const today = ref(localDate(new Date()))

// Android can keep the app in memory for days, so check the date on return and at midnight.
const refresh = () => {
  today.value = localDate(new Date())
}
let timer: ReturnType<typeof setInterval>

onMounted(() => {
  document.addEventListener('visibilitychange', refresh)
  timer = setInterval(refresh, 30_000)
})
onUnmounted(() => {
  document.removeEventListener('visibilitychange', refresh)
  clearInterval(timer)
})
</script>

<template>
  <main>
    <TodayScreen :date="today" />
    <LogBox :date="today" />
    <NotificationSettings />
    <p class="version">Version {{ version }}</p>
  </main>
</template>
