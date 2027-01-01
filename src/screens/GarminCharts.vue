<script setup lang="ts">
import { computed } from 'vue'
import type { BodyDay } from '../log/log'
import { addDays, formatDate, formatShortDate } from '../program/program'
import { mean, weeksFrom } from '../progress/days'
import TrendChart, { weekLabel, type Point } from './TrendChart.vue'

/** What only Garmin knows, for the days there is something. `about` says which of it belongs on this page. */
const props = defineProps<{ body: ReadonlyMap<string, BodyDay>; about: 'recovery' | 'fitness' | 'load'; from: string; today: string }>()

/** What can come from Health Connect, such as steps, does not make a day one of Garmin's. */
const ONLY_GARMIN = ['battery', 'stress', 'sleepScore', 'hrvStatus', 'vo2Max', 'load'] as const
/** From the first day Garmin told something, or the empty weeks before it would take up the chart. */
const days = computed(() => new Map([...props.body].filter(([, day]) => ONLY_GARMIN.some((key) => day[key] !== undefined))))
const from = computed(() => [props.from, [...days.value.keys()].sort()[0] ?? props.today].sort().at(-1)!)
const dates = computed(() => {
  const list: string[] = []
  for (let date = from.value; date <= props.today; date = addDays(date, 1)) list.push(date)
  return list
})
const ends = computed((): [string, string] => [formatShortDate(from.value), 'Today'])
const whole = (value: number) => String(Math.round(value * 10) / 10)

type Measure = 'battery' | 'stress' | 'sleepScore' | 'vo2Max'
const line = (measure: Measure) =>
  dates.value.map((date): Point => {
    const value = props.body.get(date)?.[measure]
    return { label: formatDate(date), value, text: value === undefined ? '' : whole(value) }
  })
/** Measured now and then, so the line goes from one to the next. */
const vo2Max = computed(() => line('vo2Max').flatMap((point, index, all): Point[] => (point.value === undefined ? [] : [{ ...point, at: all.length > 1 ? index / (all.length - 1) : 0.5 }])))
const charts = computed(() => ({ battery: line('battery'), stress: line('stress'), sleepScore: line('sleepScore') }))
const isDaily = computed(() => dates.value.length <= 28)
const load = computed((): Point[] => {
  // A day Garmin knows but gives no load had no workout, which is 0. Any other day is unknown.
  const loadOf = (date: string) => (days.value.has(date) ? (days.value.get(date)!.load ?? 0) : undefined)
  const point = (label: string, value: number | undefined): Point => ({ label, value, text: value === undefined ? '' : String(Math.round(value)) })
  if (isDaily.value) return dates.value.map((date) => point(formatDate(date), loadOf(date)))
  return weeksFrom(from.value, props.today).map((week) => {
    const known = dates.value.filter((date) => date >= week.from && date <= week.to).flatMap((date) => loadOf(date) ?? [])
    return point(weekLabel(week, props.today), known.length > 0 ? known.reduce((sum, value) => sum + value, 0) : undefined)
  })
})

const has = (points: Point[]) => points.some(({ value }) => value !== undefined)
const averageOf = (points: Point[]) => Math.round(mean(points.flatMap(({ value }) => value ?? [])) ?? 0)

const HRV: Record<string, string> = {
  balanced: 'Balanced: in your normal range.',
  unbalanced: 'Unbalanced: outside your normal range.',
  low: 'Low: well below your normal range.',
  poor: 'Poor: low for your age for a long time.',
}
/** It is about the last week, so an old one says nothing. */
const hrvStatus = computed(() => {
  const latest = [0, 1].map((back) => props.body.get(addDays(props.today, -back))?.hrvStatus).find(Boolean)
  return latest && HRV[latest]
})
const isShown = computed(() => {
  if (props.about === 'fitness') return has(vo2Max.value)
  if (props.about === 'load') return load.value.some(({ value = 0 }) => value > 0)
  return !!hrvStatus.value || Object.values(charts.value).some(has)
})
</script>

<template>
  <div v-if="isShown" class="panel space-y-6">
    <h2 class="font-display text-xl">From Garmin</h2>
    <TrendChart v-if="about === 'fitness'" title="VO2 max" kind="line" :points="vo2Max" :ends="ends" :format="whole">
      <p class="mt-2 text-sm text-muted">Garmin’s estimate of how much oxygen you can use, mostly from runs. Higher is fitter. It moves slowly, so look at months.</p>
    </TrendChart>
    <TrendChart v-else-if="about === 'load'" :title="isDaily ? 'Garmin’s load each day' : 'Garmin’s load each week'" kind="bars" :points="load" :ends="ends" :format="whole">
      <p class="mt-2 text-sm text-muted">What a workout cost your body, going by heart rate alone. It includes activities that do not count here, such as walks. The training load above uses your RPE, so the two differ.</p>
    </TrendChart>
    <template v-else>
      <div v-if="hrvStatus">
        <h3 class="font-semibold">HRV status, last 7 days</h3>
        <p class="mt-1">{{ hrvStatus }}</p>
      </div>
      <TrendChart v-if="has(charts.battery)" title="Body Battery, highest each day" kind="line" :points="charts.battery" :ends="ends" :format="whole">
        <p class="mt-2 text-sm text-muted">How full you got, out of 100, usually after sleep. {{ averageOf(charts.battery) }} on average.</p>
      </TrendChart>
      <TrendChart v-if="has(charts.sleepScore)" title="Sleep score" kind="line" :points="charts.sleepScore" :ends="ends" :format="whole">
        <p class="mt-2 text-sm text-muted">Out of 100, from how long and how well you slept. {{ averageOf(charts.sleepScore) }} on average.</p>
      </TrendChart>
      <TrendChart v-if="has(charts.stress)" title="Stress, average each day" kind="line" :points="charts.stress" :ends="ends" :format="whole">
        <p class="mt-2 text-sm text-muted">Out of 100, from your heartbeat. Up to 25 is rest. {{ averageOf(charts.stress) }} on average.</p>
      </TrendChart>
    </template>
  </div>
</template>
