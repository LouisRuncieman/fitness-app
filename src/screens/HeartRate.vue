<script setup lang="ts">
import { computed, onMounted } from 'vue'
import type { LogEntry } from '../log/log'
import { loadProfile, profile } from '../profile/profile'
import { counts } from '../watch/activity'
import { maxHeartRate, ZONE_NAMES, zoneColor, zoneSeconds, zoneStarts } from '../watch/heart'
import { formatDuration, summaryTitle } from '../watch/workout'
import RankBars from './RankBars.vue'
import TrendChart, { type Point } from './TrendChart.vue'

/** The heart rate during one workout, and the time in each zone. `entries` is the whole log. */
const props = defineProps<{ entry: LogEntry; entries: LogEntry[] }>()
onMounted(loadProfile)

const curve = computed(() => props.entry.watch!.curve!)
const points = computed(() =>
  curve.value.bpm.map((bpm, index): Point => ({ label: formatDuration(index * curve.value.every), value: bpm ?? undefined, text: `${bpm} bpm` })),
)

const title = computed(() => `${summaryTitle(props.entry, counts)} heart rate`)
const max = computed(() => maxHeartRate(profile.value.maxHeartRate, props.entries)!)
const rows = computed(() => {
  const seconds = zoneSeconds(curve.value, max.value.bpm)
  const total = seconds.reduce((sum, value) => sum + value, 0)
  const starts = zoneStarts(max.value.bpm)
  return seconds
    .map((value, index) => ({
      label: `${index + 1} ${ZONE_NAMES[index]}, ${index === 0 ? `under ${starts[0]}` : index === 4 ? `${starts[3]} and up` : `${starts[index - 1]}–${starts[index]! - 1}`}`,
      text: formatDuration(value),
      share: value / total,
      color: zoneColor(index),
    }))
    .reverse()
})
</script>

<template>
  <section class="panel space-y-4" aria-label="Heart rate">
    <h2 class="font-display text-xl">{{ title }}</h2>
    <TrendChart
      :title="title"
      untitled
      scrub
      :peak="entry.watch!.maxHeartRate ? `${entry.watch!.maxHeartRate} bpm` : undefined"
      kind="line"
      :points="points"
      summary="highest"
      :steps="[10, 15, 20, 25, 30, 40, 50, 60]"
      :ends="['Start', formatDuration(curve.bpm.length * curve.every)]"
      :format="(value) => String(Math.round(value))"
    />
    <details class="group">
      <summary class="button-quiet mb-3 flex cursor-pointer list-none items-center justify-center gap-2">
        Time in zones
        <svg class="size-5 fill-none stroke-current stroke-[2.6] group-open:rotate-180" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7" /></svg>
      </summary>
      <RankBars :rows="rows" />
      <p class="mt-3 text-sm text-muted">
        <template v-if="max.isTyped">Based on your maximum of {{ max.bpm }} bpm.</template>
        <template v-else>Based on {{ max.bpm }} bpm, the highest seen so far. For better zones, add your real maximum on the Profile page.</template>
      </p>
    </details>
  </section>
</template>
