<script setup lang="ts">
import { computed } from 'vue'
import type { LogContents } from '../log/log'
import type { View } from '../navigation'
import { programError, schedule } from '../program/current'
import { addDays, formatDate, formatShortDate } from '../program/program'
import { LEAST_KNOWN_DAYS, loads, loadStatus, minutesIn, minutesText, settled, streaks, trainedDays, weekOf } from '../progress/days'
import { compared, hoursText, recoveryOn } from '../recovery/usual'
import settings from '../settings.json'
import { titleSize } from '../titleSize'
import { dayActivity } from '../watch/activity'
import { dayProgress } from '../watch/workout'
import TypePattern from './TypePattern.vue'

/** The main numbers at a glance. Each card opens the page with the rest. `log` is undefined until it has been read. */
const props = defineProps<{ today: string; log?: LogContents }>()
const emit = defineEmits<{ open: [date: string]; show: [view: View, section?: string] }>()

const entriesOn = (date: string) => props.log?.entries.filter((entry) => entry.date === date) ?? []
const planOn = (date: string) => schedule.value.find((day) => day.date === date)
const activity = computed(() => dayActivity(planOn(props.today), entriesOn(props.today), false).main)
const tomorrow = computed(() => dayActivity(planOn(addDays(props.today, 1)), [], false).main)
const status = computed(() => {
  if (!props.log) return ''
  const { done, minutes } = dayProgress(entriesOn(props.today), settings.minimumMinutes)
  if (done === 1) return minutes === undefined ? 'Minimum done' : `Minimum done, ${minutes} min`
  return `${settings.minimumMinutes - (minutes ?? 0)} min to ${minutes ? 'go' : 'do'}`
})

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
    return { value: short(hoursText(asleep.value)), text: isShort ? 'A short one' : compared(asleep, 'less', 'more') || 'asleep', more: pulse && `Resting heart rate ${Math.round(pulse.value)}` }
  }
  if (!props.log) return UNKNOWN
  return { value: '–', text: props.log.nights.size === 0 ? 'No sleep data yet. See Health Connect in Settings.' : 'Nothing for last night yet' }
})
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

    <button class="poster press @container relative block w-full overflow-hidden rounded-[1.75rem] px-5 py-4 text-left" :class="activity ? `type-${activity.type}` : 'is-empty'" @click="emit('open', today)">
      <TypePattern v-if="activity" :type="activity.type" />
      <span class="relative flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-sm font-semibold">
        {{ formatDate(today) }}
        <span class="rounded-full border-2 border-current px-3">Today</span>
      </span>
      <span class="relative mt-10 block font-display leading-none" :style="{ fontSize: titleSize(activity?.label ?? 'No plan') }">{{ activity?.label ?? (programError ? 'No program' : 'No plan') }}</span>
      <span class="relative mt-2 block min-h-6 font-medium">{{ status }}</span>
    </button>

    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-3">
      <button class="home-card inverse text-ink" @click="emit('show', 'all')">
        <span class="home-label">Day streak</span>
        <span class="font-display text-5xl leading-none">{{ log ? streak.current : '–' }}</span>
        <span v-if="log" class="text-sm">{{ streak.current === 1 ? 'day' : 'days' }} in a row<template v-if="streak.best > streak.current">, best {{ streak.best }}</template></span>
        <span class="mt-auto flex gap-1 pt-2" aria-hidden="true">
          <span v-for="(done, index) in lately" :key="index" class="h-2.5 flex-1 rounded-full" :class="done ? 'bg-accent' : 'bg-line'" />
        </span>
      </button>
      <button class="home-card" @click="log && log.nights.size === 0 ? emit('show', 'settings') : emit('show', 'progress', 'recovery')">
        <span class="home-label">Last night</span>
        <span class="font-display text-2xl leading-tight">{{ sleep.value }}</span>
        <span class="text-sm">{{ sleep.text }}</span>
        <span v-if="sleep.more" class="mt-auto pt-2 text-sm text-muted">{{ sleep.more }}</span>
      </button>
      <button class="home-card" @click="emit('show', 'progress', 'load')">
        <span class="home-label">Training status</span>
        <span class="font-display text-2xl leading-tight">{{ training.value }}</span>
        <span class="text-sm">{{ training.text }}</span>
      </button>
      <button class="home-card" @click="emit('show', 'progress')">
        <span class="home-label">This week</span>
        <span class="font-display text-2xl leading-tight">{{ log ? short(minutesText(minutesIn(week))) : '–' }}</span>
        <span v-if="log" class="text-sm">{{ trained }} {{ trained === 1 ? 'day' : 'days' }} trained</span>
      </button>
    </div>

    <button v-if="tomorrow" class="poster press relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-[1.25rem] px-5 py-3 text-left" :class="`type-${tomorrow.type}`" @click="emit('open', addDays(today, 1))">
      <TypePattern :type="tomorrow.type" />
      <span class="relative min-w-0">
        <span class="block text-sm font-semibold">Tomorrow, {{ formatShortDate(addDays(today, 1)) }}</span>
        <span class="block font-display text-xl leading-tight">{{ tomorrow.label }}</span>
      </span>
    </button>
  </section>
</template>
