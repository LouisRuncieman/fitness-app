<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import type { LogEntry, Night } from '../log/log'
import { readLog } from '../log/storage'
import { schedule } from '../program/current'
import { addDays, formatDate, formatShortDate } from '../program/program'
import { byWeekday, LEAST_KNOWN_DAYS, loads, minutesByEffort, minutesByType, minutesIn, planKept, streaks, toWeeks, trainedDays, weekOf, type TrainedDay } from '../progress/days'
import settings from '../settings.json'
import RecordList from './RecordList.vue'
import HeartCharts from './HeartCharts.vue'
import RecoveryCharts from './RecoveryCharts.vue'
import RankBars from './RankBars.vue'
import RunCharts from './RunCharts.vue'
import StrengthCharts from './StrengthCharts.vue'
import TrendChart, { weekLabel, type Point } from './TrendChart.vue'

const props = defineProps<{ today: string }>()
const emit = defineEmits<{ ready: []; open: [date: string] }>()

const entries = ref<LogEntry[]>([])
const efforts = ref<ReadonlyMap<string, number>>(new Map())
const nights = ref<ReadonlyMap<string, Night>>(new Map())
const loaded = ref(false)
const loadError = ref('')
onMounted(async () => {
  try {
    const log = await readLog()
    entries.value = log.entries
    efforts.value = log.efforts
    nights.value = log.nights
    loaded.value = true
  } catch (cause) {
    loadError.value = `The saved log could not be read. ${cause instanceof Error ? cause.message : String(cause)}`
  }
  await nextTick()
  emit('ready')
})

const RANGES = [
  { weeks: 4, label: '4 weeks' },
  { weeks: 12, label: '12 weeks' },
  { weeks: 52, label: '1 year' },
]
const weeks = ref(4)

const minimum = settings.minimumMinutes
const all = computed(() => trainedDays(entries.value, schedule.value, props.today, minimum, efforts.value))
// Whole weeks, or the first bar would look like a bad week.
const from = computed(() => addDays(weekOf(props.today), (1 - weeks.value) * 7))
const days = computed(() => all.value.filter(({ date }) => date >= from.value))
/** Without today, as long as it can still be done. */
const settled = (list: TrainedDay[]) => list.filter(({ date, done }) => date < props.today || done)
const hasTrained = computed(() => all.value.some(({ minutes }) => minutes > 0))

const minutesText = (minutes: number) => {
  const total = Math.round(minutes)
  return total < 60 ? `${total} min` : `${Math.floor(total / 60)} h${total % 60 ? ` ${total % 60} min` : ''}`
}
/** Half a step is still at its own height. */
const whole = (value: number) => String(Math.round(value * 10) / 10)

const streak = computed(() => streaks(all.value))
const thisWeek = computed(() => minutesIn(toWeeks(all.value).at(-1)!.days))
const perDay = computed(() => {
  const past = settled(days.value)
  return past.length > 0 ? minutesIn(past) / past.length : 0
})

const isDaily = computed(() => weeks.value === 4)
const minutePoints = computed((): Point[] =>
  isDaily.value
    ? days.value.map(({ date, minutes }) => ({ label: formatDate(date), value: minutes, text: minutesText(minutes) }))
    : toWeeks(days.value).map((week) => ({
        label: weekLabel(week, props.today),
        value: minutesIn(week.days),
        text: minutesText(minutesIn(week.days)),
      })),
)
const ends = computed((): [string, string] => [formatShortDate(days.value[0]!.date), 'Today'])

const allLoads = computed(() => loads(settled(all.value)))
const loadPoints = computed(() =>
  allLoads.value.filter(({ date }) => date >= from.value).map(({ date, load, usual }): Point => ({ label: `7 days to ${formatShortDate(date)}`, value: load, text: load === undefined ? '' : String(Math.round(load)), ...(usual && { range: usual }) })),
)
const loadVerdict = computed(() => {
  // The one shown above it.
  const { load = 0, usual } = allLoads.value.filter(({ load }) => load !== undefined).at(-1) ?? {}
  if (!usual) return 'Once two earlier weeks have an RPE, a grey band shows what is usual for you.'
  if (load > usual.high) return 'More than you are used to. Fine for a big week, but keep the next days easier.'
  if (load < usual.low) return 'Less than you are used to. Good for a rest week or a taper.'
  return 'In your usual range, which is where fitness builds steadily.'
})
const hasLoad = computed(() => loadPoints.value.some(({ value }) => value !== undefined))
const isStale = computed(() => hasLoad.value && loadPoints.value.at(-1)!.value === undefined)
/** Of the last seven days. */
const unrated = computed(() => settled(all.value).slice(-7).filter(({ load }) => load === undefined).length)

const name = (type: string) => type.charAt(0).toUpperCase() + type.slice(1)
const typeRows = computed(() => {
  const rows = minutesByType(days.value)
  return rows.map(({ type, minutes }) => ({ label: name(type), text: minutesText(minutes), share: minutes / rows[0]!.minutes, color: `var(--${type})` }))
})
const effortRows = computed(() => {
  const zones = minutesByEffort(days.value)
  const total = zones.reduce((a, b) => a + b, 0)
  if (total === 0) return []
  return ['Easy, RPE 1–4', 'Moderate, RPE 5–6', 'Hard, RPE 7–10'].map((label, index) => ({
    label,
    text: `${Math.round((zones[index]! / total) * 100)}%`,
    share: zones[index]! / total,
  }))
})
const planRows = computed(() =>
  planKept(days.value).map(({ type, planned, done, full }) => ({ label: name(type), text: `${done} of ${planned}, ${full} in full`, share: done / planned, color: `var(--${type})` })),
)
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const weekdayPoints = computed(() =>
  byWeekday(settled(days.value)).map((value, index): Point => ({ label: `${WEEKDAYS[index]}s, on average`, value, text: value === undefined ? '' : minutesText(value) })),
)
</script>

<template>
  <section class="space-y-3">
    <h1 class="sr-only">Progress</h1>
    <p v-if="loadError" class="panel" role="alert">{{ loadError }}</p>
    <p v-else-if="loaded && !hasTrained" class="panel">Your charts start with your first workout. Log one, or let your watch do it.</p>

    <template v-else-if="loaded">
      <dl class="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-3">
        <div class="panel flex flex-col-reverse justify-end type-running">
          <dt>{{ streak.current === 1 ? 'day' : 'days' }} in a row<span v-if="streak.best > streak.current">, best {{ streak.best }}</span></dt>
          <dd class="font-display text-5xl leading-none">{{ streak.current }}</dd>
        </div>
        <div class="panel flex flex-col-reverse justify-end">
          <dt>this week</dt>
          <dd class="font-display text-3xl leading-tight">{{ minutesText(thisWeek) }}</dd>
        </div>
      </dl>

      <div class="grid grid-cols-[repeat(auto-fit,minmax(min(6rem,100%),1fr))] gap-2" role="radiogroup" aria-label="How far back">
        <label
          v-for="range in RANGES"
          :key="range.weeks"
          class="choice range-choice press relative flex min-h-12 items-center justify-center rounded-2xl px-1 text-center font-semibold"
        >
          <input class="sr-only" type="radio" name="range" :value="range.weeks" :checked="weeks === range.weeks" @change="weeks = range.weeks" />
          {{ range.label }}
        </label>
      </div>

      <div class="panel">
        <TrendChart
          :title="isDaily ? 'Minutes each day' : 'Minutes each week'"
          kind="bars"
          :points="minutePoints"
          :ends="ends"
          :goal="isDaily ? { value: minimum, label: `Minimum ${minimum}` } : { value: minimum * 7, label: `Minimum ${minimum * 7}` }"
          :format="whole"
        >
          <p class="mt-2 text-sm text-muted">{{ minutesText(perDay) }} a day on average. A day that is done counts as at least {{ minimum }}.</p>
        </TrendChart>
      </div>

      <div v-if="loadPoints.length > 0" class="panel">
        <template v-if="!hasLoad">
          <h2 class="font-semibold">Training load, last 7 days</h2>
          <p class="mt-1">Not enough days have an RPE yet. It takes {{ LEAST_KNOWN_DAYS }} out of 7, and rest days count.</p>
        </template>
        <TrendChart v-else title="Training load, last 7 days" kind="line" :points="loadPoints" :ends="[loadPoints[0]!.label.slice(10), loadPoints.at(-1)!.label.slice(10)]" :format="whole">
          <p class="mt-2">{{ loadVerdict }}</p>
          <p class="mt-2 text-sm text-muted">
            Minutes times session RPE, against your four weeks before. A guide, not a rule.
          </p>
        </TrendChart>
        <p v-if="unrated > 0" class="mt-2 text-sm font-semibold">
          {{ unrated }} of the last 7 days {{ unrated === 1 ? 'needs' : 'need' }} a session RPE.
          {{ isStale ? `A new number takes ${LEAST_KNOWN_DAYS} known days, so the one above is older.` : hasLoad ? `Until then, ${unrated === 1 ? 'it is' : 'they are'} left out.` : '' }}
          You can still rate a past day on its own page.
        </p>
      </div>

      <RecoveryCharts :nights="nights" :from="days[0]!.date" :today="today" />

      <div v-if="typeRows.length > 0" class="panel space-y-3">
        <h2 class="font-semibold">Where your time goes</h2>
        <RankBars :rows="typeRows" />
      </div>

      <div v-if="planRows.length > 0" class="panel space-y-3">
        <h2 class="font-semibold">Planned days done</h2>
        <RankBars :rows="planRows" />
        <p class="text-sm text-muted">In full means the whole program, not only the minimum.</p>
      </div>

      <div v-if="effortRows.length > 0" class="panel space-y-3">
        <h2 class="font-semibold">How hard you train</h2>
        <RankBars :rows="effortRows" />
        <p class="text-sm text-muted">Only workouts with an RPE. Endurance athletes tend to keep about 80% easy; short sessions can be harder.</p>
      </div>

      <HeartCharts :entries="entries" :from="days[0]!.date" :today="today" />
      <StrengthCharts :entries="entries" :from="days[0]!.date" :today="today" />
      <RunCharts :entries="entries" :from="days[0]!.date" :today="today" />

      <div v-if="days.length >= 14" class="panel">
        <TrendChart title="Your week" kind="bars" :points="weekdayPoints" :ends="['Monday', 'Sunday']" :format="whole" />
      </div>

      <RecordList :entries="entries" :days="all" @open="emit('open', $event)" />
    </template>
  </section>
</template>
