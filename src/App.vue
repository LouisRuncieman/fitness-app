<script setup lang="ts">
import { App as NativeApp } from '@capacitor/app'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { onNotificationTap } from './notifications/notifications'
import { checkTime, dayLine, isLineDue, isLineForced, isMorning, markSeen } from './notifications/today'
import { programError, schedule } from './program/current'
import type { LogEntry } from './log/log'
import { addDays, formatShortDate, localDate } from './program/program'
import AboutScreen from './screens/AboutScreen.vue'
import AllDays from './screens/AllDays.vue'
import BackupSettings from './screens/BackupSettings.vue'
import DebugScreen from './screens/DebugScreen.vue'
import DayPlan from './screens/DayPlan.vue'
import LineSheet from './screens/LineSheet.vue'
import LogBox from './screens/LogBox.vue'
import NotificationSettings from './screens/NotificationSettings.vue'
import ProgramScreen from './screens/ProgramScreen.vue'
import ProfileScreen from './screens/ProfileScreen.vue'
import ThemeSettings from './screens/ThemeSettings.vue'
import WatchSettings from './screens/WatchSettings.vue'
import ToolsScreen from './screens/ToolsScreen.vue'
import ProgressScreen from './screens/ProgressScreen.vue'
import SideMenu, { type View } from './screens/SideMenu.vue'
import { swipeStep } from './swipe'
import { isRunning, isTiming, moment, run as clock, shown } from './tools/runner'

const today = ref(localDate(new Date()))
const view = ref<View>('day')
const menuOpen = ref(false)
const notificationProblem = ref(false)
const date = ref(today.value)
const shownEntries = ref<LogEntry[]>([])
const earliestLogged = ref<string>()
const logVersion = ref(0)
const logBox = ref<InstanceType<typeof LogBox>>()
// There is nothing to log on a day that has not come yet.
const canLog = computed(() => view.value === 'day' && date.value <= today.value)

const onToday = computed(() => view.value === 'day' && date.value === today.value)
// Not over a workout that is being timed.
const morningLine = computed(() => (isLineForced.value || (onToday.value && !isTiming.value && isLineDue.value) ? dayLine(today.value) : undefined))
const title = computed(() => {
  if (view.value === 'day') return 'Day plan'
  return { all: 'All days', progress: 'Progress', program: 'Program', tools: 'Tools', profile: 'Profile', settings: 'Settings', about: 'About', debug: 'Debug' }[view.value]
})
const planned = computed(() => schedule.value.map((day) => day.date))
const first = computed(() => [today.value, earliestLogged.value ?? today.value, ...planned.value].sort()[0]!)
const last = computed(() => [today.value, ...planned.value].sort().at(-1)!)

const previous = computed(() => (date.value > first.value ? formatShortDate(addDays(date.value, -1)) : ''))
const next = computed(() => (date.value < last.value ? formatShortDate(addDays(date.value, 1)) : ''))

/** Pages left behind, for the Back button. */
let visited: { view: View; date: string; scroll: number }[] = []
/** Where the page was scrolled to. All days and Progress need it again once the log has been read. */
let scrollBack = 0

function go(target: View, day: string) {
  menuOpen.value = false
  if (target === view.value && (target !== 'day' || day === date.value)) return
  visited.push({ view: view.value, date: date.value, scroll: window.scrollY })
  view.value = target
  date.value = day
  scrollBack = 0
  window.scrollTo(0, 0)
}

// The menu's day item always means today.
const show = (target: View) => go(target, target === 'day' ? today.value : date.value)
const open = (day: string) => go('day', day)

async function back() {
  if (menuOpen.value) {
    menuOpen.value = false
    return
  }
  if (morningLine.value) {
    markSeen()
    return
  }
  const page = visited.pop()
  if (page) {
    view.value = page.view
    date.value = page.date
    scrollBack = page.scroll
    await nextTick()
    window.scrollTo(0, scrollBack)
  } else void NativeApp.minimizeApp()
}

function onPageReady() {
  if (scrollBack > 0) window.scrollTo(0, scrollBack)
  scrollBack = 0
}

/** A new day or a tapped notification starts afresh, as if the app was just opened. */
function startAtToday() {
  open(today.value)
  visited = []
}

function step(days: number) {
  if (days < 0 ? date.value > first.value : date.value < last.value) open(addDays(date.value, days))
}

// Android can keep the app in memory for days, so check the date on return and at midnight.
const refresh = () => {
  checkTime()
  const now = localDate(new Date())
  if (now === today.value) return
  today.value = now
  startAtToday()
}

let touch: { x: number; y: number } | undefined

function onTouchStart(event: TouchEvent) {
  const [point] = event.touches
  const inText = (event.target as Element).closest('textarea, input')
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
let listeners: Promise<PluginListenerHandle>[] = []
let stopTaps: () => void

onMounted(() => {
  document.addEventListener('visibilitychange', refresh)
  timer = setInterval(refresh, 30_000)
  stopTaps = onNotificationTap(() => {
    refresh()
    startAtToday()
  })
  if (Capacitor.isNativePlatform()) {
    listeners = [
      NativeApp.addListener('backButton', () => void back()),
      // A card on the home screen widget opens its own day, also when it starts the app.
      NativeApp.addListener('appUrlOpen', ({ url }) => {
        refresh()
        const day = /^quarter:\/\/day\/(\d{4}-\d{2}-\d{2})$/.exec(url)?.[1]
        startAtToday()
        // The widget only has these three. The program may still be loading, so it cannot tell which days there are.
        if (day && day >= addDays(today.value, -1) && day <= addDays(today.value, 1)) open(day)
      }),
    ]
  }
})
onUnmounted(() => {
  document.removeEventListener('visibilitychange', refresh)
  clearInterval(timer)
  stopTaps()
  for (const listener of listeners) void listener.then((handle) => handle.remove())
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
    <span class="min-w-0 truncate font-display text-xl">{{ title }}</span>
    <button class="button-quiet ml-auto flex min-h-11 shrink-0 items-center gap-2 px-[min(1rem,3vw)]" @click="show(view === 'all' ? 'day' : 'all')">
      <svg v-if="view !== 'all'" class="size-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 3h18v8H3zM3 13h8v8H3zM13 13h8v8h-8z" />
      </svg>
      {{ view === 'all' ? 'Today' : 'All days' }}
    </button>
  </header>
  <SideMenu
    :open="menuOpen"
    :current="view === 'day' && !onToday ? undefined : view === 'debug' ? 'settings' : view"
    @close="menuOpen = false"
    @choose="show"
  />
  <LineSheet :line="morningLine" :morning="isMorning" @close="markSeen" />

  <!-- Fills the screen, so a swipe works below the text on short days, and leaves sideways movement to that swipe. -->
  <main
    class="flex-1 touch-pan-y touch-pinch-zoom pt-1 pr-[calc(0.75rem+env(safe-area-inset-right))] pb-[calc(4.5rem+env(safe-area-inset-bottom))] pl-[calc(0.75rem+env(safe-area-inset-left))]"
    :class="{ 'has-clock': clock && view !== 'tools' }"
    @touchstart.passive="onTouchStart"
    @touchend.passive="onTouchEnd"
    @touchcancel.passive="touch = undefined"
  >
    <template v-if="view === 'day'">
      <div v-if="notificationProblem" class="warning panel mb-3 space-y-3 border-2 border-accent" role="alert">
        <p>Your morning notifications need attention.</p>
        <button class="button-quiet" @click="show('settings')">Open Settings</button>
      </div>
      <div v-if="programError" class="warning panel mb-3 space-y-3 border-2 border-accent" role="alert">
        <p>Your program could not be read, so it is not shown. {{ programError }}</p>
        <button class="button-quiet" @click="show('program')">Open Program</button>
      </div>
      <DayPlan :key="date" class="enter" :date="date" :today="today" :entries="canLog ? shownEntries : []" @tick="logBox?.tick()" @untick="logBox?.untick()" />
    </template>
    <AllDays v-else-if="view === 'all'" :key="logVersion" class="enter" :today="today" @open="open" @ready="onPageReady" />
    <ProgressScreen v-else-if="view === 'progress'" :key="logVersion" class="enter" :today="today" @open="open" @ready="onPageReady" />
    <ProgramScreen v-else-if="view === 'program'" class="enter" :today="today" />
    <ToolsScreen v-else-if="view === 'tools'" @leave="show('day')" />
    <ProfileScreen v-else-if="view === 'profile'" class="enter" />
    <AboutScreen v-else-if="view === 'about'" class="enter px-2" />

    <DebugScreen v-else-if="view === 'debug'" class="enter" />

    <!-- These stay alive while hidden: the log box may be saving, and the settings schedule the notifications and log watch workouts. -->
    <LogBox ref="logBox" v-show="canLog" :date="date > today ? today : date" :today="today" :version="logVersion" @shown="shownEntries = $event" @earliest="earliestLogged = $event" />
    <section v-show="view === 'settings'" class="space-y-3">
      <h1 class="sr-only">Settings</h1>
      <ThemeSettings />
      <WatchSettings @logged="logVersion++" />
      <NotificationSettings @problem="notificationProblem = $event" />
      <BackupSettings />
      <button class="button-quiet w-full" @click="show('debug')">Debug</button>
    </section>
  </main>

  <!-- The clock carries on while the workout is on screen. -->
  <button
    v-if="clock && view !== 'tools'"
    class="press fixed right-[calc(0.75rem+env(safe-area-inset-right))] bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-10 min-h-12 rounded-full bg-ink px-5 font-display text-xl text-page"
    aria-label="Back to the clock"
    @click="show('tools')"
  >
    {{ moment.done ? 'Time!' : isRunning ? shown : `Paused ${shown}` }}
  </button>

  <nav
    v-if="view === 'day'"
    class="fixed inset-x-0 bottom-0 z-10 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] border-t border-line bg-page pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-sm font-semibold"
    aria-label="Days"
  >
    <button class="footer-button justify-start" :disabled="date <= first" :aria-label="`Previous day ${previous}`.trim()" @click="step(-1)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      <span class="truncate">{{ previous }}</span>
    </button>
    <button class="footer-button px-5" :class="{ 'text-ink': onToday }" :aria-current="onToday ? 'date' : undefined" @click="open(today)">
      Today
    </button>
    <button class="footer-button justify-end" :disabled="date >= last" :aria-label="`Next day ${next}`.trim()" @click="step(1)">
      <span class="truncate">{{ next }}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
    </button>
  </nav>
</template>
