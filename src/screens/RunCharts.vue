<script setup lang="ts">
import { computed } from 'vue'
import type { LogEntry } from '../log/log'
import { schedule } from '../program/current'
import { axisDate, formatDate } from '../program/program'
import { placeOf } from '../progress/days'
import { runDaysIn, runsIn, summaryOf, type Run } from '../progress/runs'
import { formatDuration } from '../watch/workout'
import HeartCharts from './HeartCharts.vue'
import TrendChart, { barsFrom, type Point } from './TrendChart.vue'

const props = defineProps<{ entries: LogEntry[]; from: string; today: string }>()

const runs = computed(() => runsIn(props.entries, runDaysIn(schedule.value)).filter(({ date }) => date >= props.from && date <= props.today))
const ends = computed((): [string, string] => [axisDate(props.from, props.today), 'Today'])
const tiles = computed(() => {
  const all = summaryOf(runs.value)
  if (!all) return []
  return [
    { label: 'distance', text: `${all.km.toFixed(1)} km` },
    { label: all.runs === 1 ? 'run' : 'runs', text: String(all.runs) },
    { label: 'average pace', text: `${formatDuration(all.pace)}/km` },
    ...(all.heartRate ? [{ label: 'average heart rate', text: `${Math.round(all.heartRate)} bpm` }] : []),
  ]
})
const whole = (value: number) => String(Math.round(value))
const summary = computed(() => summaryOf(runs.value))
const perKm = (value: number) => `${formatDuration(value)}/km`
const km = (value: number) => `${value.toFixed(1)} km`
const metres = (value: number) => `${value.toFixed(2)} m`
const bpm = (value: number) => `${Math.round(value)} bpm`

const line = (read: (run: Run) => number | undefined, format: (value: number) => string) =>
  runs.value.flatMap((run): Point[] => {
    const value = read(run)
    return value === undefined ? [] : [{ label: `${run.km.toFixed(2)} km, ${formatDate(run.date, props.today)}`, value, text: format(value), at: placeOf(run.date, props.from, props.today), date: run.date }]
  })
const pace = computed(() => line((run) => run.pace, (value) => `${formatDuration(value)}/km`))
const heartRate = computed(() => line((run) => run.heartRate, (value) => `${value} bpm`))
const beat = computed(() => line((run) => run.metresPerBeat, (value) => `${value.toFixed(2)} m`))
const bars = computed(() => barsFrom(props.from, props.today))
const distance = computed(() =>
  bars.value.spans.map((span): Point => {
    const km = runs.value.filter(({ date }) => date >= span.from && date <= span.to).reduce((sum, run) => sum + run.km, 0)
    return { label: span.label, value: km, text: `${km.toFixed(1)} km`, partial: span.partial, ...(bars.value.each === 'day' && km > 0 && { date: span.from }) }
  }),
)
const SECONDS = [5, 10, 15, 30, 60, 120, 300]
</script>

<template>
  <p v-if="runs.length === 0" class="panel">No runs in this time. They show up here from 0.5 km, with a distance and a time.</p>
  <dl v-else class="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-3">
    <div v-for="({ label, text }, index) in tiles" :key="label" class="panel flex flex-col-reverse justify-end" :class="{ 'type-running': index === 0 }">
      <dt>{{ label }}</dt>
      <dd class="font-display text-xl leading-tight">{{ text }}</dd>
    </div>
  </dl>
  <div v-if="runs.length > 0" class="panel space-y-6">
    <TrendChart title="Pace" kind="line" :points="pace" :ends="ends" :format="formatDuration" :say="perKm" :average="summary?.pace" :steps="SECONDS" low-is-better>
      <p class="mt-2 text-sm text-muted">Faster is higher.</p>
    </TrendChart>
    <TrendChart :title="`Distance each ${bars.each}`" kind="bars" :points="distance" :ends="ends" :format="(value) => String(value)" :say="km" />
  </div>
  <p v-if="runs.length > 0 && beat.length === 0" class="panel text-muted">Metres per heartbeat needs a run with heart rate, and there is none in this time.</p>
  <div v-if="beat.length > 0" class="panel space-y-6">
    <TrendChart title="Metres per heartbeat" kind="line" :points="beat" :ends="ends" :format="(value) => value.toFixed(2)" :say="metres">
      <p class="mt-2 text-sm text-muted">Your running fitness in one number. It rises when the same pace takes fewer beats. Hills, heat and tired legs lower it for a day.</p>
    </TrendChart>
    <TrendChart title="Average heart rate on runs" kind="line" :points="heartRate" :ends="ends" :format="whole" :say="bpm" :average="summary?.heartRate" />
  </div>
  <HeartCharts :entries="entries" :from="from" :today="today" runs-only />
</template>
