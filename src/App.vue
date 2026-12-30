<script setup lang="ts">
import { App as NativeApp } from '@capacitor/app'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { onNotificationTap } from './notifications/notifications'
import { program } from './program/bundled'
import { addDays, localDate } from './program/program'
import AboutScreen from './screens/AboutScreen.vue'
import AllDays from './screens/AllDays.vue'
import DayLog from './screens/DayLog.vue'
import DayPlan from './screens/DayPlan.vue'
import LogBox from './screens/LogBox.vue'
import NotificationSettings from './screens/NotificationSettings.vue'
import SideMenu, { type View } from './screens/SideMenu.vue'
import { swipeStep } from './swipe'

const today = ref(localDate(new Date()))
const view = ref<View>('day')
const menuOpen = ref(false)
const notificationProblem = ref(false)
const date = ref(today.value)

const onToday = computed(() => view.value === 'day' && date.value === today.value)
const title = computed(() => {
  if (view.value === 'day') return onToday.value ? 'Today' : 'Day plan'
  return { all: 'All days', settings: 'Settings', about: 'About' }[view.value]
})
const planned = program.map((day) => day.date)
const first = computed(() => [today.value, ...planned].sort()[0]!)
const last = computed(() => [today.value, ...planned].sort().at(-1)!)

function show(target: View) {
  menuOpen.value = false
  view.value = target
  // The menu's day item always means today.
  if (target === 'day') date.value = today.value
  window.scrollTo(0, 0)
}

function open(target: string) {
  show('day')
  date.value = target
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
      if (menuOpen.value) menuOpen.value = false
      else if (onToday.value) void NativeApp.minimizeApp()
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
  <header>
    <button class="menu-button" aria-label="Menu" aria-haspopup="dialog" @click="menuOpen = true">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
    </button>
    <span>{{ title }}</span>
  </header>
  <SideMenu
    :open="menuOpen"
    :current="view === 'day' && !onToday ? undefined : view"
    @close="menuOpen = false"
    @choose="show"
  />

  <main @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd" @touchcancel.passive="touch = undefined">
    <template v-if="view === 'day'">
      <div v-if="notificationProblem" class="warning" role="alert">
        <p>Your morning notifications need attention.</p>
        <button @click="show('settings')">Open Settings</button>
      </div>
      <nav aria-label="Days">
        <button :disabled="date <= first" @click="step(-1)">‹ Previous</button>
        <button v-if="!onToday" @click="open(today)">Today</button>
        <button :disabled="date >= last" @click="step(1)">Next ›</button>
      </nav>
      <DayPlan :date="date" :today="today" />
      <DayLog v-if="date < today" :key="date" :date="date" />
    </template>
    <AllDays v-else-if="view === 'all'" :today="today" @open="open" />
    <AboutScreen v-else-if="view === 'about'" />

    <!-- These stay alive while hidden: the log box may be saving, and the settings schedule the notifications. -->
    <LogBox v-show="onToday" :date="today" />
    <section v-show="view === 'settings'">
      <h1>Settings</h1>
      <NotificationSettings @problem="notificationProblem = $event" />
    </section>
  </main>
</template>
