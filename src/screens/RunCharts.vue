<script setup lang="ts">
import { computed } from 'vue'
import type { LogEntry } from '../log/log'
import { schedule } from '../program/current'
import { formatDate, formatShortDate } from '../program/program'
import { placeOf, weeksFrom } from '../progress/days'
import { runDaysIn, runsIn, type Run } from '../progress/runs'
import { formatDuration } from '../watch/workout'
import TrendChart, { weekLabel, type Point } from './TrendChart.vue'

const props = defineProps<{ entries: LogEntry[]; from: string; today: string }>()

const runs = computed(() => runsIn(props.entries, runDaysIn(schedule.value)).filter(({ date }) => date >= props.from && date <= props.today))
const ends = computed((): [string, string] => [formatShortDate(props.from), 'Today'])
const whole = (value: number) => String(Math.round(value))

const line = (read: (run: Run) => number | undefined, format: (value: number) => string) =>
  runs.value.flatMap((run): Point[] => {
    const value = read(run)
    return value === undefined ? [] : [{ label: `${run.km.toFixed(2)} km, ${formatDate(run.date)}`, value, text: format(value), at: placeOf(run.date, props.from, props.today) }]
  })
const pace = computed(() => line((run) => run.pace, (value) => `${formatDuration(value)}/km`))
const heartRate = computed(() => line((run) => run.heartRate, (value) => `${value} bpm`))
const beat = computed(() => line((run) => run.metresPerBeat, (value) => `${value.toFixed(2)} m`))
const distance = computed(() =>
  weeksFrom(props.from, props.today).map((week): Point => {
    const km = runs.value.filter(({ date }) => date >= week.from && date <= week.to).reduce((sum, run) => sum + run.km, 0)
    return { label: weekLabel(week, props.today), value: km, text: `${km.toFixed(1)} km` }
  }),
)
const SECONDS = [5, 10, 15, 30, 60, 120, 300]
</script>

<template>
  <div v-if="runs.length > 0" class="panel space-y-6">
    <h2 class="font-display text-xl">Running</h2>
    <TrendChart title="Pace" kind="line" :points="pace" :ends="ends" :format="formatDuration" :steps="SECONDS" low-is-better>
      <p class="mt-2 text-sm text-muted">Faster is higher.</p>
    </TrendChart>
    <TrendChart v-if="distance.length > 1" title="Distance each week" kind="bars" :points="distance" :ends="ends" :format="(value) => String(value)" />
  </div>
  <div v-if="beat.length > 0" class="panel space-y-6">
    <TrendChart title="Metres per heartbeat" kind="line" :points="beat" :ends="ends" :format="(value) => value.toFixed(2)">
      <p class="mt-2 text-sm text-muted">Your running fitness in one number. It rises when the same pace takes fewer beats. Hills, heat and tired legs lower it for a day.</p>
    </TrendChart>
    <TrendChart title="Average heart rate on runs" kind="line" :points="heartRate" :ends="ends" :format="whole" />
  </div>
</template>
