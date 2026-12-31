<script setup lang="ts">
import { App as NativeApp } from '@capacitor/app'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { celebrationDue, goalDue } from './celebrations/celebrations'
import { closeCelebration, forcedCelebration, seenCelebrations } from './celebrations/shown'
import { CATEGORIES, isCategory, useNavigation, type View } from './navigation'
import { onNotificationTap } from './notifications/notifications'
import { checkTime, dayLine, isLineDue, isLineForced, isMorning, markSeen } from './notifications/today'
import { check } from './profile/goals'
import { loadProfile, profile } from './profile/profile'
import { programError, schedule } from './program/current'
import { addWords } from './log/words'
import { log, logProblem, refreshLog } from './log/current'
import { addDays, formatShortDate, localDate } from './program/program'
import AboutScreen from './screens/AboutScreen.vue'
import AnalyticsScreen from './screens/AnalyticsScreen.vue'
import AllDays from './screens/AllDays.vue'
import BackupSettings from './screens/BackupSettings.vue'
import CelebrationSheet from './screens/CelebrationSheet.vue'
import DebugScreen from './screens/DebugScreen.vue'
import DayGoals from './screens/DayGoals.vue'
import DayPlan from './screens/DayPlan.vue'
import GoalHistory from './screens/GoalHistory.vue'
import HomeScreen from './screens/HomeScreen.vue'
import LineSheet from './screens/LineSheet.vue'
import LogBox from './screens/LogBox.vue'
import NotificationSettings from './screens/NotificationSettings.vue'
import ProgramScreen from './screens/ProgramScreen.vue'
import ProfileScreen from './screens/ProfileScreen.vue'
import ThemeSettings from './screens/ThemeSettings.vue'
import GarminSettings from './screens/GarminSettings.vue'
import HealthSettings from './screens/HealthSettings.vue'
import ToolsScreen from './screens/ToolsScreen.vue'
import SafetyCard from './screens/SafetyCard.vue'
import SideMenu from './screens/SideMenu.vue'
import UpdateCard from './screens/UpdateCard.vue'
import { checkForUpdate } from './update/update'
import { updateWidget, widgetData } from './widget/widget'
import { isRunning, isTiming, moment, run as clock, shown } from './tools/runner'

const today = ref(localDate(new Date()))
const { view, date, go, back: goBack, onPageReady, startAt } = useNavigation(today.value)
const menuOpen = ref(false)
const notificationProblem = ref(false)
const garminProblem = ref('')
const healthProblem = ref('')
const entries = computed(() => log.value?.entries ?? [])
const earliestLogged = computed(() => entries.value.map(({ date }) => date).sort()[0])
const logBox = ref<InstanceType<typeof LogBox>>()
// There is nothing to log on a day that has not come yet.
const canLog = computed(() => view.value === 'day' && date.value <= today.value)
const shownEntries = computed(() => (canLog.value ? entries.value.filter((entry) => entry.date === date.value) : []))
// Also on every start and every new day, which keeps the widget's plan up to date.
watch([log, schedule, today], () => {
  // Before the log is read, a finished day would look undone. Without the program, it would look like a rest day.
  if (log.value && !programError.value) void updateWidget(widgetData(schedule.value, log.value, today.value))
})

const onToday = computed(() => view.value === 'day' && date.value === today.value)
const onDays = computed(() => view.value === 'home' || view.value === 'day')
// Not over a workout that is being timed.
const morningLine = computed(() => (isLineForced.value || ((onToday.value || view.value === 'home') && !isTiming.value && isLineDue.value) ? dayLine(today.value) : undefined))
const checkedGoals = computed(() => (log.value ? check(profile.value.targets ?? [], { ...log.value, schedule: schedule.value, today: today.value }) : []))
// One sheet at a time, and the line comes first.
const celebration = computed(() => {
  if (forcedCelebration.value) return forcedCelebration.value
  if (!onDays.value || menuOpen.value || isTiming.value || morningLine.value) return undefined
  return goalDue(checkedGoals.value, today.value, seenCelebrations.value) ?? celebrationDue(entries.value, today.value, seenCelebrations.value)
})
const title = computed(() => {
  if (view.value === 'day') return 'Program'
  return { home: 'Home', all: 'All days', analytics: 'Analytics', ...CATEGORIES, program: 'New program', tools: 'Tools', profile: 'Profile', goals: 'Goals by year', settings: 'Settings', about: 'About', debug: 'Debug' }[view.value]
})
const planned = computed(() => schedule.value.map((day) => day.date))
const first = computed(() => [today.value, earliestLogged.value ?? today.value, ...planned.value].sort()[0]!)
const last = computed(() => [today.value, ...planned.value].sort().at(-1)!)

const previous = computed(() => (date.value > first.value ? formatShortDate(addDays(date.value, -1)) : ''))
const next = computed(() => (date.value < last.value ? formatShortDate(addDays(date.value, 1)) : ''))

function open(day: string) {
  menuOpen.value = false
  go('day', day)
}
function show(target: View) {
  menuOpen.value = false
  // The menu's Program item always means today.
  go(target, target === 'day' ? today.value : date.value)
}

function back() {
  if (menuOpen.value) menuOpen.value = false
  else if (morningLine.value) markSeen()
  else if (celebration.value) closeCelebration(celebration.value)
  else if (!goBack()) void NativeApp.minimizeApp()
}

/** A new day, a tapped notification or widget starts afresh, as if the app was just opened. */
function restart(target: View, day = today.value) {
  menuOpen.value = false
  startAt(target, day)
}

function step(days: number) {
  if (days < 0 ? date.value > first.value : date.value < last.value) open(addDays(date.value, days))
}

/** Without a word if it fails, because nobody asked. About tells why. */
const lookForUpdate = () => void checkForUpdate().catch(() => {})

// Android can keep the app in memory for days, so check the date on return and at midnight.
const refresh = () => {
  checkTime()
  const now = localDate(new Date())
  if (now === today.value) return
  today.value = now
  restart('home')
}

let timer: ReturnType<typeof setInterval>
let listeners: Promise<PluginListenerHandle>[] = []
let stopTaps: () => void

onMounted(() => {
  // For the goals that were reached.
  void loadProfile()
  document.addEventListener('visibilitychange', refresh)
  document.addEventListener('visibilitychange', lookForUpdate)
  lookForUpdate()
  timer = setInterval(refresh, 30_000)
  stopTaps = onNotificationTap(() => {
    refresh()
    restart('day')
  })
  if (Capacitor.isNativePlatform()) {
    listeners = [
      // Android closed the app while the speech window was open.
      NativeApp.addListener('appRestoredResult', ({ pluginId, data }) => {
        const text: unknown = (data as { text?: unknown } | undefined)?.text
        if (pluginId === 'Speech' && typeof text === 'string' && text.trim()) addWords(text, today.value)
      }),
      NativeApp.addListener('backButton', back),
      // A card on the home screen widget opens its own day, also when it starts the app.
      NativeApp.addListener('appUrlOpen', ({ url }) => {
        refresh()
        const page = /^quarter:\/\/show\/(\w+)$/.exec(url)?.[1]
        if (page === 'analytics' || page === 'all' || (page && Object.hasOwn(CATEGORIES, page))) return restart(page as View)
        const day = /^quarter:\/\/day\/(\d{4}-\d{2}-\d{2})$/.exec(url)?.[1]
        // The widget only has these three. The program may still be loading, so it cannot tell which days there are.
        const isNear = day && day >= addDays(today.value, -1) && day <= addDays(today.value, 1)
        restart('day', isNear ? day : today.value)
      }),
    ]
  }
})
onUnmounted(() => {
  document.removeEventListener('visibilitychange', refresh)
  document.removeEventListener('visibilitychange', lookForUpdate)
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
      {{ view === 'all' ? 'Program' : 'All days' }}
    </button>
  </header>
  <SideMenu
    :open="menuOpen"
    :current="view === 'day' && !onToday ? undefined : view === 'debug' ? 'settings' : view === 'goals' ? 'profile' : view"
    @close="menuOpen = false"
    @choose="show"
  />
  <LineSheet :line="morningLine" :morning="isMorning" @close="markSeen" />
  <CelebrationSheet :celebration="celebration" @close="closeCelebration" />

  <main
    class="flex-1 pt-1 pr-[calc(0.75rem+env(safe-area-inset-right))] pb-[calc(4.5rem+env(safe-area-inset-bottom))] pl-[calc(0.75rem+env(safe-area-inset-left))]"
    :class="{ 'has-clock': clock && view !== 'tools' }"
  >
    <template v-if="onDays">
      <div v-if="notificationProblem" class="warning panel mb-3 space-y-3 border-2 border-accent" role="alert">
        <p>Your morning notifications need attention.</p>
        <button class="button-quiet" @click="show('settings')">Open Settings</button>
      </div>
      <div v-if="programError" class="warning panel mb-3 space-y-3 border-2 border-accent" role="alert">
        <p>Your program could not be read, so it is not shown. {{ programError }}</p>
        <button class="button-quiet" @click="show('program')">Open New program</button>
      </div>
      <template v-if="view === 'home'">
        <SafetyCard class="mb-3" />
        <UpdateCard class="mb-3" />
        <button v-for="problem in [garminProblem, healthProblem].filter(Boolean)" :key="problem" class="panel mb-3 w-full border-2 border-accent text-left" @click="show('settings')">{{ problem }}</button>
        <p v-if="logProblem" class="panel mb-3" role="alert">{{ logProblem }}</p>
        <HomeScreen class="enter" :today="today" :log="log" @open="open" @show="show" />
      </template>
      <DayPlan v-else :key="date" class="enter" :date="date" :today="today" :entries="shownEntries" />
      <!-- On other days it is part of the log. -->
      <DayGoals v-if="view === 'day' && !canLog" class="mt-3" :date="date" :today="today" :entries="[]" />
    </template>
    <AllDays v-else-if="view === 'all'" class="enter" :today="today" @open="open" @ready="onPageReady" />
    <template v-else-if="view === 'analytics' || isCategory(view)">
      <p v-if="logProblem" class="panel" role="alert">{{ logProblem }}</p>
      <AnalyticsScreen v-else-if="log" :key="view" class="enter" :page="view" :log="log" :today="today" @open="open" @show="show" />
    </template>
    <ProgramScreen v-else-if="view === 'program'" class="enter" :today="today" />
    <ToolsScreen v-else-if="view === 'tools'" @leave="show('day')" />
    <ProfileScreen v-else-if="view === 'profile'" class="enter" :today="today" :log="log" @history="show('goals')" />
    <GoalHistory v-else-if="view === 'goals'" class="enter" :today="today" :log="log" />
    <AboutScreen v-else-if="view === 'about'" class="enter px-2" />

    <DebugScreen v-else-if="view === 'debug'" class="enter" />

    <!-- These stay alive while hidden: the log box may be saving, and the settings schedule the notifications and log watch workouts. -->
    <LogBox ref="logBox" v-show="canLog" :date="date > today ? today : date" :today="today" />
    <section v-show="view === 'settings'" class="space-y-3">
      <h1 class="sr-only">Settings</h1>
      <ThemeSettings />
      <HealthSettings @logged="refreshLog" @problem="healthProblem = $event" />
      <GarminSettings @logged="refreshLog" @problem="garminProblem = $event" />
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
