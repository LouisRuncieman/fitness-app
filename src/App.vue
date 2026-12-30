<script setup lang="ts">
import { App as NativeApp } from '@capacitor/app'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { onNotificationTap } from './notifications/notifications'
import { program } from './program/bundled'
import { addDays, localDate } from './program/program'
import AllDays from './screens/AllDays.vue'
import DayLog from './screens/DayLog.vue'
import DayPlan from './screens/DayPlan.vue'
import LogBox from './screens/LogBox.vue'
import NotificationSettings from './screens/NotificationSettings.vue'
import { swipeStep } from './swipe'

const version = import.meta.env.VITE_APP_VERSION ?? 'dev'
const today = ref(localDate(new Date()))
const view = ref<'day' | 'all'>('day')
const date = ref(today.value)

const onToday = computed(() => view.value === 'day' && date.value === today.value)
const planned = program.map((day) => day.date)
const first = computed(() => [today.value, ...planned].sort()[0]!)
const last = computed(() => [today.value, ...planned].sort().at(-1)!)

function open(target: string) {
  view.value = 'day'
  date.value = target
  window.scrollTo(0, 0)
}

function step(days: number) {
  if (days < 0 ? date.value > first.value : date.value < last.value) open(addDays(date.value, days))
}

// Android can keep the app in memory for days, so check the date on return and at midnight.
const refresh = () => {
  const now = localDate(new Date())
  if (now === today.value) return
  today.value = now
  open(now)
}

let touch: { x: number; y: number } | undefined

function onTouchStart(event: TouchEvent) {
  const [point] = event.touches
  const inText = (event.target as Element).closest('textarea')
  touch = point && event.touches.length === 1 && !inText ? { x: point.clientX, y: point.clientY } : undefined
}

function onTouchEnd(event: TouchEvent) {
  const [point] = event.changedTouches
  if (touch && point && view.value === 'day') {
    const days = swipeStep(point.clientX - touch.x, point.clientY - touch.y)
    if (days !== 0) step(days)
  }
  touch = undefined
}

let timer: ReturnType<typeof setInterval>
let backButton: Promise<PluginListenerHandle> | undefined
let stopTaps: () => void

onMounted(() => {
  document.addEventListener('visibilitychange', refresh)
  timer = setInterval(refresh, 30_000)
  stopTaps = onNotificationTap(() => {
    refresh()
    open(today.value)
  })
  if (Capacitor.isNativePlatform()) {
    backButton = NativeApp.addListener('backButton', () => {
      if (onToday.value) void NativeApp.minimizeApp()
      else open(today.value)
    })
  }
})
onUnmounted(() => {
  document.removeEventListener('visibilitychange', refresh)
  clearInterval(timer)
  stopTaps()
  void backButton?.then((handle) => handle.remove())
})
</script>

<template>
  <main @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd" @touchcancel.passive="touch = undefined">
    <nav aria-label="Views">
      <button :aria-current="onToday ? 'page' : undefined" @click="open(today)">Today</button>
      <button :aria-current="view === 'all' ? 'page' : undefined" @click="view = 'all'">All days</button>
    </nav>

    <AllDays v-if="view === 'all'" :today="today" @open="open" />
    <template v-else>
      <nav aria-label="Days">
        <button :disabled="date <= first" @click="step(-1)">‹ Previous</button>
        <button :disabled="date >= last" @click="step(1)">Next ›</button>
      </nav>
      <DayPlan :date="date" :today="today" />
      <DayLog v-if="date < today" :key="date" :date="date" />
    </template>

    <!-- Kept alive while hidden, so moving between days never interrupts a save. -->
    <div v-show="onToday">
      <LogBox :date="today" />
      <NotificationSettings />
      <p class="version">Version {{ version }}</p>
    </div>
  </main>
</template>
