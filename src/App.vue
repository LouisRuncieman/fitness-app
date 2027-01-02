<script setup lang="ts">
import BasicsList from './screens/BasicsList.vue'
import SetupTabs from './screens/SetupTabs.vue'
import { App as NativeApp } from '@capacitor/app'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { bestDue, celebrationDue, goalDue } from './celebrations/celebrations'
import { closeCelebration, forcedCelebration, seenCelebrations } from './celebrations/shown'
import { CATEGORIES, isCategory, useNavigation, type View } from './navigation'
import { onNotificationTap } from './notifications/notifications'
import { checkTime, dayLine, isLineDue, isLineForced, isMorning, markSeen } from './notifications/today'
import { choices } from './notifications/choices'
import { bestDays } from './profile/bestDays'
import { competitionOn } from './profile/competitions'
import { check } from './profile/goals'
import { ifRestored } from './restored'
import { loadProfile, profile } from './profile/profile'
import { autoStatus, hasAutoBackup, refreshAutoBackup } from './backup/auto'
import { programError, schedule } from './program/current'
import { addWords } from './log/words'
import { log, logProblem, refreshLog } from './log/current'
import { addDays, formatDate, fromToday, localDate } from './program/program'
import AiSettings from './screens/AiSettings.vue'
import AboutScreen from './screens/AboutScreen.vue'
import AnalyticsScreen from './screens/AnalyticsScreen.vue'
import AllDays from './screens/AllDays.vue'
import ClockPill from './screens/ClockPill.vue'
import BottomBar from './screens/BottomBar.vue'
import AutoBackupSettings from './screens/AutoBackupSettings.vue'
import BackupSettings from './screens/BackupSettings.vue'
import CelebrationSheet from './screens/CelebrationSheet.vue'
import ConnectedApps from './screens/ConnectedApps.vue'
import DebugScreen from './screens/DebugScreen.vue'
import CompetitionScreen from './screens/CompetitionScreen.vue'
import CompetitionsScreen from './screens/CompetitionsScreen.vue'
import ComingUp from './screens/ComingUp.vue'
import DayPlan from './screens/DayPlan.vue'
import GoalHistory from './screens/GoalHistory.vue'
import HomeScreen from './screens/HomeScreen.vue'
import LineSheet from './screens/LineSheet.vue'
import LogBox from './screens/LogBox.vue'
import MoreDrawer from './screens/MoreDrawer.vue'
import NotificationSettings from './screens/NotificationSettings.vue'
import ProgramScreen from './screens/ProgramScreen.vue'
import LogScreen from './screens/LogScreen.vue'
import ProgramsScreen from './screens/ProgramsScreen.vue'
import ProgramPage from './screens/ProgramPage.vue'
import OldLogs from './screens/OldLogs.vue'
import ProfileScreen from './screens/ProfileScreen.vue'
import ThemeSettings from './screens/ThemeSettings.vue'
import ToolsScreen from './screens/ToolsScreen.vue'
import SafetyCard from './screens/SafetyCard.vue'
import UpdateCard from './screens/UpdateCard.vue'
import { checkForUpdate } from './update/update'
import { updateWidget, widgetData } from './widget/widget'
import { dayActivity } from './watch/activity'
import { isTiming, run as clock } from './tools/runner'

const today = ref(localDate(new Date()))
const { view, date, item, go, swap, back: goBack, cameFrom, isProgram, resumeProgram, onPageReady, startAt, remember, recall } = useNavigation(today.value)
// Not if a widget or notification has already opened a page.
ifRestored(() => view.value === 'home' && recall())
/** Android may stop the app once it is left, so what still waits is done now. */
const rememberOnLeaving = () => {
  if (document.visibilityState !== 'hidden') return
  remember()
  if (widgetDue !== undefined) giveWidget()
}
const notificationProblem = ref(false)
const pageTitle = ref<HTMLElement>()
const allDays = ref<InstanceType<typeof AllDays>>()
// The button that opened a page is often gone with the old one, and a screen reader would lose its place.
watch(view, () => {
  if (document.activeElement === document.body) pageTitle.value?.focus({ preventScroll: true })
}, { flush: 'post' })
const garminProblem = ref('')
const healthProblem = ref('')
const entries = computed(() => log.value?.entries ?? [])
const earliestLogged = computed(() => entries.value.map(({ date }) => date).sort()[0])
const logBox = ref<InstanceType<typeof LogBox>>()
// There is nothing to log on a day that has not come yet.
const canLog = computed(() => view.value === 'day' && date.value <= today.value)
const comingPlan = computed(() => schedule.value.find((day) => day.date === date.value))
const shownEntries = computed(() => (canLog.value ? entries.value.filter((entry) => entry.date === date.value) : []))
let widgetDue: ReturnType<typeof setTimeout> | undefined
function giveWidget() {
  clearTimeout(widgetDue)
  widgetDue = undefined
  // Before the log is read, a finished day would look undone. Without the program, it would look like a rest day.
  if (log.value && !programError.value) void updateWidget(widgetData(schedule.value, log.value, today.value))
}
// Also on every start and every new day, which keeps the widget's plan up to date. Its numbers take a moment
// after years of training, so the screen is drawn first, and after a change they wait until the taps have
// stopped. Leaving the app does not wait.
const WIDGET_QUIET_MS = 1000
watch([log, schedule, today, () => choices.value.lines], (_, [before]) => {
  clearTimeout(widgetDue)
  widgetDue = setTimeout(giveWidget, before ? WIDGET_QUIET_MS : 0)
})

const onToday = computed(() => view.value === 'day' && date.value === today.value)
const onDays = computed(() => view.value === 'home' || view.value === 'day')
// Not over a workout that is being timed.
const morningLine = computed(() => (isLineForced.value || ((onToday.value || view.value === 'home') && !isTiming.value && isLineDue.value) ? dayLine(today.value) : undefined))
const todayType = computed(() => dayActivity(schedule.value.find((day) => day.date === today.value), [], false).main?.type)
const checkedGoals = computed(() => (log.value ? check(profile.value.targets ?? [], { ...log.value, schedule: schedule.value, today: today.value }) : []))
// One sheet at a time, and the line comes first.
const celebration = computed(() => {
  if (forcedCelebration.value) return forcedCelebration.value
  if (!onDays.value || isTiming.value || morningLine.value) return undefined
  // A first time has its medal, without the fuss.
  const bests = (bestDays.value.get(today.value) ?? []).filter(({ first }) => !first)
  return goalDue(checkedGoals.value, today.value, seenCelebrations.value) ?? bestDue(bests, seenCelebrations.value) ?? celebrationDue(entries.value, today.value, seenCelebrations.value, schedule.value)
})
const title = computed(() => {
  // On a day, the way back to all of them takes its place.
  if (view.value === 'day') return 'Program'
  return { home: 'Home', all: 'Program', analytics: 'Analytics', ...CATEGORIES, program: 'Program setup', tools: 'Tools', profile: 'Program setup', basics: 'Program setup', goals: 'Goals by year', competitions: 'Competitions', competition: 'Competition', programs: 'All programs', programme: 'Program overview', log: 'Log', settings: 'Settings', about: 'About', debug: 'Debug' }[view.value]
})
const planned = computed(() => schedule.value.map((day) => day.date))
const first = computed(() => [today.value, earliestLogged.value ?? today.value, ...planned.value].sort()[0]!)
const last = computed(() => [today.value, ...planned.value].sort().at(-1)!)

const previous = computed(() => (date.value > first.value ? formatDate(addDays(date.value, -1)) : ''))
const next = computed(() => (date.value < last.value ? formatDate(addDays(date.value, 1)) : ''))

function open(day: string) {
  go('day', day)
}
/** From a day, back to the page it was opened from, as it was left. Otherwise to the whole program. */
const leaveDay = () => (['all', 'programme', 'log'].includes(cameFrom() ?? '') ? void goBack() : show('all'))
/** With a date among the days, its day is its page. */
function openCompetition(id: string) {
  const day = profile.value.targets?.find((goal) => goal.id === id)?.date
  // Of two on one date, the day shows the first, so the other keeps a page of its own.
  const isItsDay = !!day && competitionOn(profile.value.targets ?? [], schedule.value.find(({ date }) => date === day), day)?.id === id
  if (isItsDay && day >= first.value && day <= last.value) open(day)
  else go('competition', date.value, id)
}
const dayCompetition = computed(() => competitionOn(profile.value.targets ?? [], comingPlan.value, date.value)?.id)
/** What a widget can ask for by name: a graph, on its page. */
const GRAPHS: Record<string, View> = { streak: 'training', steps: 'training', sleep: 'recovery', battery: 'recovery', vo2: 'running' }
/** The page scrolls down to this graph. */
const find = ref('')
function show(target: View, graph = '') {
  find.value = graph
  // A day asked for by no date is today.
  go(target, target === 'day' ? today.value : date.value)
}

const isMoreOpen = ref(false)
const moreButton = ref<HTMLButtonElement>()

/** Closes the drawer without going anywhere, and hands the focus back to More. */
function closeMore() {
  isMoreOpen.value = false
  // Once the header can be used again.
  void nextTick(() => moreButton.value?.focus({ preventScroll: true }))
}

async function showFromMore(target: View) {
  isMoreOpen.value = false
  show(target)
  await nextTick()
  pageTitle.value?.focus({ preventScroll: true })
}

/** Program opens on all its days, at this week. A tap on the page that is already open goes back to its top, or to this week. */
function choose(target: View) {
  // Under the drawer, a tap on the open page only closes it.
  const wasMoreOpen = isMoreOpen.value
  isMoreOpen.value = false
  if (wasMoreOpen && target === view.value) return
  // From elsewhere, the Program tab is where it was left. Tapped again, it is the whole program.
  if (target === 'all' && !isProgram(view.value) && resumeProgram()) return
  if (target !== view.value) show(target)
  else if (target === 'all') allDays.value?.showToday()
  else window.scrollTo({ top: 0, behavior: 'smooth' })
}

function back() {
  if (morningLine.value) markSeen()
  else if (celebration.value) closeCelebration(celebration.value)
  else if (isMoreOpen.value) closeMore()
  else if (!goBack()) void NativeApp.minimizeApp()
}

/** A new day, a tapped notification or widget starts afresh, as if the app was just opened. */
function restart(target: View, day = today.value, graph = '') {
  isMoreOpen.value = false
  find.value = graph
  startAt(target, day)
}

function step(days: number) {
  if (days < 0 ? date.value > first.value : date.value < last.value) open(addDays(date.value, days))
}

/** Without a word if it fails, because nobody asked. About tells why. */
const lookForUpdate = () => {
  if (document.visibilityState === 'visible') void checkForUpdate().catch(() => {})
}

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
  void refreshAutoBackup()
  document.addEventListener('visibilitychange', refreshAutoBackup)
  // For the goals that were reached.
  void loadProfile()
  document.addEventListener('visibilitychange', rememberOnLeaving)
  document.addEventListener('visibilitychange', refresh)
  document.addEventListener('visibilitychange', lookForUpdate)
  lookForUpdate()
  timer = setInterval(refresh, 30_000)
  stopTaps = onNotificationTap((page) => {
    refresh()
    restart(page ?? 'day')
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
        if (page && Object.hasOwn(GRAPHS, page)) return restart(GRAPHS[page]!, today.value, page)
        if (page === 'analytics' || page === 'all' || (page && Object.hasOwn(CATEGORIES, page))) return restart(page as View)
        const day = /^quarter:\/\/day\/(\d{4}-\d{2}-\d{2})$/.exec(url)?.[1]
        // The widgets only have the days around today. The program may still be loading, so it cannot tell which days there are.
        const isNear = day && day >= addDays(today.value, -6) && day <= addDays(today.value, 6)
        restart('day', isNear ? day : today.value)
      }),
    ]
  }
})
onUnmounted(() => {
  document.removeEventListener('visibilitychange', refreshAutoBackup)
  document.removeEventListener('visibilitychange', rememberOnLeaving)
  document.removeEventListener('visibilitychange', refresh)
  document.removeEventListener('visibilitychange', lookForUpdate)
  clearInterval(timer)
  clearTimeout(widgetDue)
  stopTaps()
  for (const listener of listeners) void listener.then((handle) => handle.remove())
})
</script>

<template>
  <header
    :inert="isMoreOpen"
    class="sticky top-0 z-10 bg-page pt-[calc(0.25rem+env(safe-area-inset-top))] pr-[calc(0.5rem+env(safe-area-inset-right))] pb-1 pl-[calc(1.25rem+env(safe-area-inset-left))]"
  >
    <div class="flex min-h-12 items-center">
      <span ref="pageTitle" class="min-w-0 truncate font-display text-[min(1.25rem,6.5vw)] outline-none" :class="{ 'sr-only': view === 'day' && date !== today }" tabindex="-1">{{ title }}</span>
      <!-- The quick way back after going through the days. A narrow phone has no room for the title as well. -->
      <button v-if="view === 'day' && date !== today" class="tap press min-h-10 rounded-full bg-ink px-4 text-sm font-semibold text-page" @click="date = today">Today</button>
      <button v-if="view === 'day'" class="tap press ml-auto flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-card px-3 text-sm font-semibold" @click="leaveDay">
        <svg class="size-5 fill-none stroke-current stroke-2" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v16H3zM3 10.5h18M8 2v5M16 2v5" /></svg>
        {{ cameFrom() === 'log' ? 'View log' : 'View program' }}
      </button>
      <!-- Opens over the page from the side it is on. -->
      <button ref="moreButton" class="press grid size-12 shrink-0 place-items-center" :class="{ 'ml-auto': view !== 'day' }" aria-haspopup="dialog" :aria-expanded="isMoreOpen" @click="isMoreOpen = !isMoreOpen">
        <svg class="size-6 fill-none stroke-current stroke-[2.4] [stroke-linecap:round]" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h16M4 12h16M4 17.5h16" /></svg>
        <span class="sr-only">More</span>
      </button>
    </div>
    <!-- The arrows are on either side of the date, so it is plain that they change it. -->
    <nav v-if="view === 'day'" class="-ml-3 flex items-center" aria-label="Days">
      <button class="day-step" :disabled="date <= first" :aria-label="`Previous day ${previous}`.trim()" @click="step(-1)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      </button>
      <p class="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-x-2 text-center text-[min(1rem,4.2vw)] font-semibold" aria-live="polite">
        <span>{{ formatDate(date) }}</span>
        <!-- Makes it hard to mistake another day's session for today's. -->
        <span class="from-today rounded-full border-2 border-current px-2.5 text-[0.85em]">{{ fromToday(date, today) }}</span>
      </p>
      <button class="day-step" :disabled="date >= last" :aria-label="`Next day ${next}`.trim()" @click="step(1)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
      </button>
    </nav>
  </header>
  <LineSheet :line="morningLine" :morning="isMorning" :type="todayType" @close="markSeen" />
  <CelebrationSheet :celebration="celebration" @close="closeCelebration" />

  <main
    :inert="isMoreOpen"
    class="flex-1 pt-1 pr-[calc(0.75rem+env(safe-area-inset-right))] pb-[calc(6rem+env(safe-area-inset-bottom))] pl-[calc(0.75rem+env(safe-area-inset-left))]"
    :class="{ 'has-clock': clock && view !== 'tools' }"
  >
    <SetupTabs v-if="view === 'profile' || view === 'basics' || view === 'program'" :current="view" @choose="swap" />
    <template v-if="onDays">
      <div v-if="notificationProblem" class="warning panel mb-3 space-y-3 border-2 border-accent" role="alert">
        <p>Your morning notifications need attention.</p>
        <button class="button-quiet" @click="show('settings')">Open Settings</button>
      </div>
      <div v-if="programError" class="warning panel mb-3 space-y-3 border-2 border-accent" role="alert">
        <p>Your program could not be read, so it is not shown. {{ programError }}</p>
        <button class="button-quiet" @click="show('program')">Open Program setup</button>
      </div>
      <template v-if="view === 'home'">
        <SafetyCard class="mb-3" />
        <UpdateCard class="mb-3" />
        <button v-for="problem in [garminProblem, healthProblem, autoStatus?.error].filter(Boolean)" :key="problem" class="panel mb-3 w-full border-2 border-accent text-left" @click="show('settings')">{{ problem }}</button>
        <p v-if="logProblem" class="panel mb-3" role="alert">{{ logProblem }}</p>
        <HomeScreen class="enter" :today="today" :log="log" @open="open" @show="show" @competition="openCompetition" />
      </template>
      <CompetitionScreen v-else-if="dayCompetition" :key="dayCompetition" class="enter" :id="dayCompetition" :today="today" embedded @moved="openCompetition" />
      <DayPlan v-else :key="date" class="enter" :date="date" :today="today" :entries="log && shownEntries" @competition="openCompetition" />
      <!-- Nothing can be done yet, so there are no goals, only what is planned. -->
      <ComingUp v-if="view === 'day' && !canLog && comingPlan" :key="`coming ${date}`" class="mt-3" :date="date" :plan="comingPlan" />
    </template>
    <AllDays v-else-if="view === 'all'" ref="allDays" class="enter" :today="today" @open="open" @competition="openCompetition" @programs="show('programs')" @ready="onPageReady(() => allDays?.showToday())" />
    <template v-else-if="view === 'analytics' || isCategory(view)">
      <p v-if="logProblem" class="panel" role="alert">{{ logProblem }}</p>
      <AnalyticsScreen v-else-if="log" :key="view" class="enter" :page="view" :log="log" :today="today" :find="find" @found="find = ''" @open="open" @show="show" />
    </template>
    <ProgramScreen v-else-if="view === 'program'" class="enter" :today="today" @profile="swap('profile')" />
    <LogScreen v-else-if="view === 'log'" class="enter" :today="today" @open="open" @competition="openCompetition" @ready="onPageReady()" />
    <ProgramsScreen v-else-if="view === 'programs'" class="enter" :today="today" @open="(first) => go('programme', date, first)" @show="show" />
    <ProgramPage v-else-if="view === 'programme'" :key="item" class="enter" :first="item" :today="today" @open="open" @competition="openCompetition" />
    <ToolsScreen v-else-if="view === 'tools'" @leave="show('day')" />
    <ProfileScreen v-else-if="view === 'profile'" class="enter" :today="today" :log="log" @history="show('goals')" @open="open" />
    <BasicsList v-else-if="view === 'basics'" class="enter" />
    <GoalHistory v-else-if="view === 'goals'" class="enter" :today="today" :log="log" />
    <CompetitionsScreen v-else-if="view === 'competitions'" class="enter" :today="today" @open="openCompetition" />
    <CompetitionScreen v-else-if="view === 'competition'" :key="item" class="enter" :id="item" :today="today" @open="open" @gone="back" />
    <AboutScreen v-else-if="view === 'about'" class="enter px-2" />
    <DebugScreen v-else-if="view === 'debug'" class="enter" :entries="entries" />

    <!-- These stay alive while hidden: the log box may be saving, and the settings schedule the notifications and log watch workouts. -->
    <LogBox ref="logBox" v-show="canLog" :date="date > today ? today : date" :today="today" :away="!canLog" />
    <section v-show="view === 'settings'" class="space-y-3">
      <h1 class="sr-only">Settings</h1>
      <ThemeSettings />
      <ConnectedApps @logged="refreshLog" @health-problem="healthProblem = $event" @garmin-problem="garminProblem = $event" />
      <AiSettings />
      <NotificationSettings @problem="notificationProblem = $event" />
      <BackupSettings />
      <AutoBackupSettings v-if="hasAutoBackup()" />
      <OldLogs :today="today" />
      <button class="button-quiet w-full" @click="show('debug')">Debug</button>
    </section>
  </main>

  <!-- The clock carries on while the workout is on screen. -->
  <ClockPill v-if="clock && view !== 'tools'" :inert="isMoreOpen" @open="show('tools')" />

  <Transition name="drawer">
    <MoreDrawer v-if="isMoreOpen" @show="showFromMore" @close="closeMore" />
  </Transition>
  <BottomBar :current="view" :more-open="isMoreOpen" @choose="choose" />
</template>
