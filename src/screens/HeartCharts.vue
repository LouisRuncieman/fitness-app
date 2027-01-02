<script setup lang="ts">
import { computed, onMounted } from 'vue'
import type { LogEntry } from '../log/log'
import { loadProfile, profile } from '../profile/profile'
import { axisDate, formatDate } from '../program/program'
import { placeOf, weeksFrom } from '../progress/days'
import { heartLoad, heartWorkouts, intensityMinutes, zoneTotals, type HeartWorkout } from '../progress/heart'
import settings from '../settings.json'
import { counts } from '../watch/activity'
import { maxHeartRate, ZONE_NAMES, zoneColor } from '../watch/heart'
import { formatDuration } from '../watch/workout'
import RankBars from './RankBars.vue'
import TrendChart, { isPartWeek, weekLabel, type Point } from './TrendChart.vue'

const props = defineProps<{ entries: LogEntry[]; from: string; today: string; runsOnly?: boolean }>()
onMounted(loadProfile)

const max = computed(() => maxHeartRate(profile.value.maxHeartRate, props.entries))
const all = computed(() => heartWorkouts(props.entries).filter(({ date, kind }) => date <= props.today && (!props.runsOnly || kind.startsWith('running'))))
// Before the first one there was no telling, and no reading must not look like no training.
const from = computed(() => [props.from, all.value[0]?.date ?? ''].sort().at(-1)!)
const workouts = computed(() => all.value.filter(({ date }) => date >= from.value))
const ends = computed((): [string, string] => [axisDate(from.value, props.today), 'Today'])
const whole = (value: number) => String(Math.round(value))

const zones = computed(() => {
  const seconds = zoneTotals(workouts.value, max.value!.bpm)
  const total = seconds.reduce((sum, value) => sum + value, 0)
  return seconds
    .map((value, zone) => ({ label: `${zone + 1} ${ZONE_NAMES[zone]}`, text: `${formatDuration(value)} · ${Math.round((value / total) * 100)}%`, share: value / total, color: zoneColor(zone) }))
    .reverse()
})
const weekly = (measure: (list: HeartWorkout[], max: number) => number, unit = '') =>
  weeksFrom(from.value, props.today).map((week): Point => {
    const value = measure(workouts.value.filter(({ date }) => date >= week.from && date <= week.to), max.value!.bpm)
    return { label: weekLabel(week, props.today), value, text: `${whole(value)}${unit}`, partial: isPartWeek(week) }
  })
const minutes = (value: number) => `${whole(value)} min`
const bpm = (value: number) => `${whole(value)} bpm`
const intensity = computed(() => weekly(intensityMinutes, ' min'))
const load = computed(() => weekly(heartLoad))
const highest = computed(() =>
  workouts.value.map(({ date, kind, highest }): Point => ({ label: `${counts[kind]?.label ?? 'Workout'}, ${formatDate(date, props.today)}`, value: highest, text: `${highest} bpm`, at: placeOf(date, from.value, props.today), date })),
)
const goal = settings.heartRate.weeklyMinutes
</script>

<template>
  <div v-if="workouts.length > 0 && max" class="panel space-y-6">
    <h2 v-if="!runsOnly" class="font-display text-xl">Heart rate</h2>
    <div class="space-y-3">
      <h3 class="font-semibold">{{ runsOnly ? 'Time in heart rate zones' : 'Time in zones' }}</h3>
      <RankBars :rows="zones" />
      <p class="text-sm text-muted">
        <template v-if="max.isTyped">Based on your maximum of {{ max.bpm }} bpm.</template>
        <template v-else>Based on {{ max.bpm }} bpm, the highest seen so far. For better zones, add your real maximum on the Profile page.</template>
      </p>
    </div>
    <template v-if="!runsOnly">
      <TrendChart title="Intensity minutes each week" kind="bars" :points="intensity" :ends="ends" :goal="{ value: goal, label: `Goal ${goal}` }" :format="whole" :say="minutes">
        <p class="mt-2 text-sm text-muted">Only minutes that raise your heart rate, and hard ones count twice. The World Health Organization advises {{ goal }} a week.</p>
      </TrendChart>
      <TrendChart title="Heart load each week" kind="bars" :points="load" :ends="ends" :format="whole">
        <p class="mt-2 text-sm text-muted">What your heart did, in the way of Whoop's strain: a minute in zone 5 counts five times one in zone 1. Lifting scores low here, so read it next to training load.</p>
      </TrendChart>
      <TrendChart title="Highest in each workout" kind="line" summary="highest" :points="highest" :ends="ends" :format="whole" />
    </template>
  </div>
</template>
