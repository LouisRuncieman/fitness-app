<script setup lang="ts">
import { computed } from 'vue'
import type { LogEntry } from '../log/log'
import { axisDate, formatDate, typeName, type TrainingType } from '../program/program'
import { byWeekday, LEAST_KNOWN_DAYS, loads, loadStatus, minutesByEffort, minutesByType, minutesIn, minutesText, planKept, settled, streaks, toWeeks, type TrainedDay } from '../progress/days'
import settings from '../settings.json'
import HeartCharts from './HeartCharts.vue'
import RankBars from './RankBars.vue'
import TrendChart, { isPartWeek, weekLabel, type Point } from './TrendChart.vue'

/** `weeks` is how far back, and `from` the first day of it. */
const props = defineProps<{ entries: LogEntry[]; all: TrainedDay[]; weeks: number; from: string; today: string }>()

const minimum = settings.minimumMinutes
const days = computed(() => props.all.filter(({ date }) => date >= props.from))
/** The longest of the time chosen, and the one that is going on, however far back it began. */
const streak = computed(() => ({ most: streaks(days.value).best, now: streaks(props.all).current }))
const inDays = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`

/** Half a step is still at its own height. */
const whole = (value: number) => String(Math.round(value * 10) / 10)

const perDay = computed(() => {
  const past = settled(days.value, props.today)
  return past.length > 0 ? minutesIn(past) / past.length : 0
})

const isDaily = computed(() => props.weeks <= 4)
const minutePoints = computed((): Point[] =>
  isDaily.value
    ? days.value.map(({ date, minutes }) => ({ label: formatDate(date, props.today), value: minutes, text: minutesText(minutes), partial: date === props.today, ...(minutes > 0 && { date }) }))
    : toWeeks(days.value).map((week) => ({
        label: weekLabel(week, props.today),
        value: minutesIn(week.days),
        text: minutesText(minutesIn(week.days)),
        partial: isPartWeek(week),
      })),
)
const sayMinutes = (value: number) => minutesText(Math.round(value))
const ends = computed((): [string, string] => [axisDate(days.value[0]!.date, props.today), 'Today'])

const loadEnds = computed((): [string, string] => {
  const inRange = allLoads.value.filter(({ date }) => date >= props.from)
  return [axisDate(inRange[0]!.date, props.today), axisDate(inRange.at(-1)!.date, props.today)]
})
const allLoads = computed(() => loads(settled(props.all, props.today)))
const loadPoints = computed(() =>
  allLoads.value.filter(({ date }) => date >= props.from).map(({ date, load, usual }): Point => ({ label: formatDate(date, props.today), value: load, text: load === undefined ? '' : String(Math.round(load)), ...(usual && { range: usual }) })),
)
const loadVerdict = computed(() => {
  const status = loadStatus(allLoads.value)
  if (!status) return 'Once two earlier weeks have an RPE, a grey band shows what is usual for you.'
  if (status === 'more') return 'More than you are used to. Fine for a big week, but keep the next days easier.'
  if (status === 'less') return 'Less than you are used to. Good for a rest week or a taper.'
  return 'In your usual range, which is where fitness builds steadily.'
})
const hasLoad = computed(() => loadPoints.value.some(({ value }) => value !== undefined))
const isStale = computed(() => hasLoad.value && loadPoints.value.at(-1)!.value === undefined)
/** Of the last seven days. */
const unrated = computed(() => settled(props.all, props.today).slice(-7).filter(({ load }) => load === undefined).length)

const name = (type: TrainingType) => typeName(type).charAt(0).toUpperCase() + typeName(type).slice(1)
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
  byWeekday(settled(days.value, props.today)).map((value, index): Point => ({ label: `${WEEKDAYS[index]}s, on average`, value, text: value === undefined ? '' : minutesText(value) })),
)
</script>

<template>
  <div class="space-y-3">
    <div class="panel" data-graph="streak">
      <h2 class="font-semibold">Most days in a row</h2>
      <p class="font-display text-2xl">{{ inDays(streak.most) }}</p>
      <p class="text-sm text-muted">In the time chosen above. The run going on now is {{ inDays(streak.now) }}.</p>
    </div>

    <div class="panel" data-graph="minutes">
      <TrendChart
        :title="isDaily ? 'Minutes each day' : 'Minutes each week'"
        kind="bars"
        :points="minutePoints"
        :ends="ends"
        :goal="isDaily ? { value: minimum, label: `Minimum ${minimum}` } : { value: minimum * 7, label: `Minimum ${minimum * 7}` }"
        :format="whole"
        :average="isDaily ? perDay : undefined"
        :say="sayMinutes"
      >
        <p class="mt-2 text-sm text-muted">A day that is done counts as at least {{ minimum }}.</p>
      </TrendChart>
    </div>

    <div v-if="loadPoints.length > 0" class="panel" data-graph="load">
      <template v-if="!hasLoad">
        <h2 class="font-semibold">Training load, last 7 days</h2>
        <p class="mt-1">Not enough days have an RPE yet. It takes {{ LEAST_KNOWN_DAYS }} out of 7, and rest days count.</p>
      </template>
      <TrendChart v-else title="Training load, over each 7 days" kind="line" :points="loadPoints" :ends="loadEnds" :format="whole">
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

    <HeartCharts :entries="entries" :from="from" :today="today" />

    <div v-if="days.length >= 14" class="panel">
      <TrendChart title="Your week" kind="bars" :points="weekdayPoints" :ends="['Monday', 'Sunday']" :format="whole" :say="sayMinutes" />
    </div>
  </div>
</template>
