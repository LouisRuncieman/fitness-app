<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { bodyCards } from '../body/measures'
import type { LogContents } from '../log/log'
import type { View } from '../navigation'
import { check, competitionsAhead, daysUntil, suggested } from '../profile/goals'
import { loaded as profileLoaded, loadProfile, profile } from '../profile/profile'
import { schedule } from '../program/current'
import { addDays, formatDate, formatShortDate } from '../program/program'
import { LEAST_KNOWN_DAYS, loads, loadStatus, mean, minutesIn, minutesText, settled, streaks, trainedDays, weekOf } from '../progress/days'
import { latestVo2Max } from '../progress/vo2'
import { compared, hoursText, recoveryOn } from '../recovery/usual'
import settings from '../settings.json'
import { dayActivity } from '../watch/activity'
import DayCard from './DayCard.vue'
import LineIcon from './LineIcon.vue'
import TypePattern from './TypePattern.vue'

/** The main numbers at a glance. Each card opens the page with the rest. `log` is undefined until it has been read. */
const props = defineProps<{ today: string; log?: LogContents }>()
const emit = defineEmits<{ open: [date: string]; show: [view: View] }>()

const entriesOn = (date: string) => props.log?.entries.filter((entry) => entry.date === date) ?? []
const planOn = (date: string) => schedule.value.find((day) => day.date === date)
const tomorrow = computed(() => dayActivity(planOn(addDays(props.today, 1)), [], false).main)
/** "6 h 40" instead of "6 h 40 min", which does not fit on one line. */
const short = (text: string) => text.replace(/( h \d+) min$/, '$1')

const days = computed(() => (props.log ? trainedDays(props.log.entries, schedule.value, props.today, settings.minimumMinutes, props.log.efforts) : []))
const streak = computed(() => streaks(days.value))
/** The last seven days, today last. */
const lately = computed(() => Array.from({ length: 7 }, (_, i) => days.value.find(({ date }) => date === addDays(props.today, i - 6))?.done ?? false))
const week = computed(() => days.value.filter(({ date }) => date >= weekOf(props.today)))
const trained = computed(() => week.value.filter(({ done }) => done).length)

/** Until the log has been read. */
const UNKNOWN: { value: string; text: string; more?: string } = { value: '–', text: '' }

const night = computed(() => props.log && recoveryOn(props.log.nights, props.today))
const sleep = computed(() => {
  if (night.value) {
    const { asleep, pulse, isShort } = night.value
    return { value: short(hoursText(asleep.value)), text: isShort ? 'A short night' : compared(asleep, 'less', 'more') || 'last night', more: pulse && `Resting heart rate ${Math.round(pulse.value)}` }
  }
  if (!props.log) return UNKNOWN
  return props.log.nights.size === 0 ? { value: 'No data yet', text: 'Tap to check sleep in Settings.' } : { value: 'Not in yet', text: 'Your watch has not sent it.' }
})
/** Only once Garmin itself is connected. A reading from another day would say nothing about now. */
const battery = computed(() => {
  const day = props.log?.body.get(props.today)
  if (day?.battery === undefined) return undefined
  const { battery: most, batteryNow: now, batteryAt: at } = day
  if (now === undefined || at === undefined) return { value: most, text: 'highest today' }
  const time = new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  return { value: now, text: `out of 100 at ${time}, highest ${most}` }
})
const steps = computed((): typeof UNKNOWN & { isMissing?: boolean } => {
  if (!props.log) return UNKNOWN
  const on = (back: number) => props.log!.body.get(addDays(props.today, -back))?.steps
  const before = mean([1, 2, 3, 4, 5, 6, 7].flatMap((back) => on(back) ?? []))
  const text = (value: number) => Math.round(value).toLocaleString('en-GB')
  if (on(0) === undefined && before === undefined) return { value: 'No data yet', text: 'Tap to allow steps in Settings.', isMissing: true }
  const now = on(0)
  return { ...(now === undefined ? { value: '–', text: 'not in yet today' } : { value: text(now), text: 'today' }), ...(before !== undefined && { more: `${text(before)} on an average day` }) }
})
const vo2Max = computed(() => {
  const latest = props.log && latestVo2Max(props.log.body, props.today)
  if (!latest) return undefined
  const change = latest.before === undefined ? undefined : Math.round((latest.value - latest.before) * 10) / 10
  return { value: Math.round(latest.value * 10) / 10, text: change === undefined ? formatDate(latest.date) : change === 0 ? 'the same as a month before' : `${change > 0 ? 'up' : 'down'} ${Math.abs(change)} from a month before` }
})
/** Only of what is measured. */
const measured = computed(() => (props.log ? bodyCards(props.log.body, props.today) : []))
onMounted(loadProfile)
const targets = computed(() => profile.value.targets ?? [])
/** The next one, if there is one. They are too rare to ask for. */
const competition = computed(() => {
  const next = competitionsAhead(targets.value, props.today).find(({ date }) => date)
  return next && { ...next, days: daysUntil(next.date!, props.today) }
})
const suggestion = computed(() => suggested(targets.value, schedule.value, props.today)[0])
const GOALS_SHOWN = 3
const goals = computed(() => (props.log ? check(targets.value, { ...props.log, schedule: schedule.value, today: props.today }).filter(({ isReached }) => !isReached) : []))
const STATUS = {
  more: { value: 'Pushing', text: 'More than you are used to. Keep the next days easier.' },
  less: { value: 'Easing off', text: 'Less than you are used to. Good for a rest week.' },
  usual: { value: 'Steady', text: 'In your usual range, where fitness builds.' },
}
const training = computed(() => {
  if (!props.log) return UNKNOWN
  const list = loads(settled(days.value, props.today))
  // An old number would say nothing about today.
  if (list.some(({ load }) => load !== undefined) && list.at(-1)!.load === undefined) return { value: 'Not rated', text: `Give ${LEAST_KNOWN_DAYS} of the last 7 days an RPE.` }
  const known = loadStatus(list)
  return known ? STATUS[known] : { value: 'Too early', text: 'It takes a few weeks with an RPE on most days.' }
})
</script>

<template>
  <section class="space-y-3">
    <h1 class="sr-only">Home</h1>

    <DayCard :date="today" :today="today" :entries="log && entriesOn(today)" opens @open="emit('open', today)" />

    <button v-if="tomorrow" class="poster press relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-[1.25rem] px-5 py-3 text-left" :class="`type-${tomorrow.type}`" @click="emit('open', addDays(today, 1))">
      <TypePattern :type="tomorrow.type" />
      <span class="relative min-w-0">
        <span class="block text-sm font-semibold">Tomorrow, {{ formatShortDate(addDays(today, 1)) }}</span>
        <span class="block font-display text-xl leading-tight">{{ tomorrow.label }}</span>
      </span>
    </button>

    <template v-if="profileLoaded">
      <button v-if="competition" class="home-card min-h-0 w-full" @click="emit('show', 'profile')">
        <span class="flex w-full items-center justify-between gap-4">
          <span class="min-w-0">
            <span class="home-label"><LineIcon name="goal" />Upcoming competition</span>
            <span class="block font-display text-2xl leading-tight">{{ competition.title }}</span>
            <span class="block text-sm">{{ formatDate(competition.date!) }}</span>
          </span>
          <span class="shrink-0 text-center">
            <span class="block font-display leading-none" :class="competition.days === 0 ? 'text-2xl' : 'text-5xl'">{{ competition.days === 0 ? 'Today' : competition.days }}</span>
            <span v-if="competition.days > 0" class="text-sm">{{ competition.days === 1 ? 'day' : 'days' }} to go</span>
          </span>
        </span>
      </button>
      <button v-else-if="suggestion" class="home-card min-h-0 w-full" @click="emit('show', 'profile')">
        <span class="home-label"><LineIcon name="goal" />Upcoming competition</span>
        <span class="font-display text-2xl leading-tight">{{ suggestion.session }}</span>
        <span class="text-sm">It is in your program. Add it?</span>
      </button>

      <button v-if="log" class="home-card min-h-0 w-full" @click="emit('show', 'profile')">
        <span class="home-label"><LineIcon name="status" />Goals</span>
        <template v-if="goals.length === 0">
          <span class="font-display text-2xl leading-tight">Set a goal</span>
          <span class="text-sm">A lift, a run, or anything else to train for.</span>
        </template>
        <span v-for="{ goal, progress } in goals.slice(0, GOALS_SHOWN)" :key="goal.id" class="mt-2 block w-full">
          <span class="block font-display text-lg leading-tight">{{ goal.title }}</span>
          <span v-if="progress.part !== undefined" class="goal-bar mt-1.5"><span :style="{ width: `${progress.part * 100}%` }" /></span>
        </span>
        <span v-if="goals.length > GOALS_SHOWN" class="mt-2 text-sm">and {{ goals.length - GOALS_SHOWN }} more</span>
      </button>
    </template>

    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-3">
      <button class="home-card" @click="emit('show', 'history')">
        <span class="home-label"><LineIcon name="streak" />Day streak</span>
        <span class="font-display text-5xl leading-none">{{ log ? streak.current : '–' }}</span>
        <span v-if="log" class="text-sm">{{ streak.current === 1 ? 'day' : 'days' }} in a row<template v-if="streak.best > streak.current">, best {{ streak.best }}</template></span>
        <span class="mt-auto flex gap-1 pt-2" aria-hidden="true">
          <span v-for="(done, index) in lately" :key="index" class="h-2.5 flex-1 rounded-full" :class="done ? 'bg-accent' : 'bg-line'" />
        </span>
      </button>
      <button class="home-card" @click="log && log.nights.size === 0 ? emit('show', 'settings') : emit('show', 'recovery')">
        <span class="home-label"><LineIcon name="sleep" />Sleep</span>
        <span class="font-display text-2xl leading-tight">{{ sleep.value }}</span>
        <span class="text-sm">{{ sleep.text }}</span>
        <span v-if="sleep.more" class="mt-auto pt-2 text-sm text-muted">{{ sleep.more }}</span>
      </button>
      <button class="home-card" @click="emit('show', 'training')">
        <span class="home-label"><LineIcon name="status" />Training status</span>
        <span class="font-display text-2xl leading-tight">{{ training.value }}</span>
        <span class="text-sm">{{ training.text }}</span>
      </button>
      <button class="home-card" @click="emit('show', 'training')">
        <span class="home-label"><LineIcon name="week" />Time trained</span>
        <span class="font-display text-2xl leading-tight">{{ log ? short(minutesText(minutesIn(week))) : '–' }}</span>
        <span v-if="log" class="text-sm">this week, on {{ trained }} {{ trained === 1 ? 'day' : 'days' }}</span>
      </button>
      <button class="home-card" @click="emit('show', steps.isMissing ? 'settings' : 'training')">
        <span class="home-label"><LineIcon name="steps" />Steps</span>
        <span class="font-display text-2xl leading-tight">{{ steps.value }}</span>
        <span class="text-sm">{{ steps.text }}</span>
        <span v-if="steps.more" class="mt-auto pt-2 text-sm text-muted">{{ steps.more }}</span>
      </button>
      <button v-if="battery" class="home-card" @click="emit('show', 'recovery')">
        <span class="home-label"><LineIcon name="battery" />Body Battery</span>
        <span class="font-display text-2xl leading-tight">{{ battery.value }}</span>
        <span class="text-sm">{{ battery.text }}</span>
      </button>
      <button v-if="vo2Max" class="home-card" @click="emit('show', 'running')">
        <span class="home-label"><LineIcon name="vo2" />VO2 max</span>
        <span class="font-display text-2xl leading-tight">{{ vo2Max.value }}</span>
        <span class="text-sm">{{ vo2Max.text }}</span>
      </button>
      <button v-for="card in measured" :key="card.title" class="home-card" @click="emit('show', 'body')">
        <span class="home-label"><LineIcon :name="card.icon" />{{ card.title }}</span>
        <span class="font-display text-2xl leading-tight">{{ card.value }}</span>
        <span class="text-sm">{{ card.text }}</span>
        <span v-if="card.more" class="mt-auto pt-2 text-sm text-muted">{{ card.more }}</span>
      </button>
    </div>
  </section>
</template>
