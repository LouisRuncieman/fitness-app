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
import ThemeSettings from './screens/ThemeSettings.vue'
import SideMenu, { type View } from './screens/SideMenu.vue'
import { swipeStep } from './swipe'

const today = ref(localDate(new Date()))
const view = ref<View>('day')
const menuOpen = ref(false)
const notificationProblem = ref(false)
const date = ref(today.value)
const loggedToday = ref(false)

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
  <header
    class="sticky top-0 z-10 flex items-center gap-1 bg-page pt-[calc(0.25rem+env(safe-area-inset-top))] pr-[calc(1rem+env(safe-area-inset-right))] pb-1 pl-[calc(0.5rem+env(safe-area-inset-left))]"
  >
    <button class="menu-button press p-3" aria-label="Menu" aria-haspopup="dialog" @click="menuOpen = true">
      <svg class="size-6 fill-none stroke-current stroke-[2.6]" stroke-linecap="round" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 7h16M4 12h16M4 17h10" />
      </svg>
    </button>
    <span class="font-display text-xl">{{ title }}</span>
  </header>
  <SideMenu
    :open="menuOpen"
    :current="view === 'day' && !onToday ? undefined : view"
    @close="menuOpen = false"
    @choose="show"
  />

  <!-- Fills the screen, so a swipe works below the text on short days, and leaves sideways movement to that swipe. -->
  <main
    class="flex-1 touch-pan-y touch-pinch-zoom pt-1 pr-[calc(0.75rem+env(safe-area-inset-right))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] pl-[calc(0.75rem+env(safe-area-inset-left))]"
    @touchstart.passive="onTouchStart"
    @touchend.passive="onTouchEnd"
    @touchcancel.passive="touch = undefined"
  >
    <template v-if="view === 'day'">
      <div v-if="notificationProblem" class="warning panel mb-3 space-y-3 border-2 border-accent" role="alert">
        <p>Your morning notifications need attention.</p>
        <button class="button-quiet" @click="show('settings')">Open Settings</button>
      </div>
      <DayPlan :key="date" class="enter" :date="date" :today="today" :logged="onToday && loggedToday" />
      <DayLog v-if="date < today" :key="date" :date="date" />
    </template>
    <AllDays v-else-if="view === 'all'" class="enter" :today="today" @open="open" />
    <AboutScreen v-else-if="view === 'about'" class="enter px-2" />

    <!-- These stay alive while hidden: the log box may be saving, and the settings schedule the notifications. -->
    <LogBox v-show="onToday" :date="today" @logged="loggedToday = $event" />
    <section v-show="view === 'settings'" class="space-y-3">
      <h1 class="sr-only">Settings</h1>
      <ThemeSettings />
      <NotificationSettings @problem="notificationProblem = $event" />
    </section>

    <nav v-if="view === 'day'" class="mt-3 flex flex-wrap gap-2" aria-label="Days">
      <button class="button-quiet flex-1" :disabled="date <= first" @click="step(-1)">‹ Previous</button>
      <button v-if="!onToday" class="button-quiet flex-1" @click="open(today)">Today</button>
      <button class="button-quiet flex-1" :disabled="date >= last" @click="step(1)">Next ›</button>
    </nav>
  </main>
</template>
