<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { minutesOf } from '../log/exercise'
import { log, refreshLog } from '../log/current'
import type { LogEntry } from '../log/log'
import { formatDate, localDate } from '../program/program'
import { doublesIn, isShorter, keepOne } from '../watch/doubles'
import { summaryStats, summaryTitle } from '../watch/workout'
import { counts } from '../watch/activity'
import { useAction } from './useAction'

/** Asks, day by day, whether to keep the time typed in or the watch's. */
const doubles = computed(() => doublesIn(log.value?.entries ?? []))
const first = computed(() => doubles.value[0])
const today = localDate(new Date())
const { busy, error, run } = useAction()
onMounted(refreshLog)

const said = (entries: LogEntry[]) =>
  entries
    .map((entry) => {
      // All that is known of each, since the one not kept is removed.
      const known = entry.watch
        ? summaryStats(entry).map(({ value, unit }) => (unit ? `${value} ${unit}` : value))
        : [`${Math.round(minutesOf(entry.exercise?.time) ?? 0)} min`, entry.exercise?.distance, entry.exercise?.calories && `${entry.exercise.calories} cal`, entry.exercise?.rpe && `RPE ${entry.exercise.rpe}`, entry.exercise?.notes]
      return [entry.watch ? summaryTitle(entry, counts) : (entry.exercise?.name ?? 'Workout'), ...known].filter(Boolean).join(', ')
    })
    .join(' and ')

/** The next day takes the same place, so a second tap of a double one must not decide it unread. */
const DOUBLE_TAP_MS = 600
let lastDone = -Infinity
function keep(keys: string[], which: 'watch' | 'typed') {
  if (performance.now() - lastDone < DOUBLE_TAP_MS) return
  return run(async () => {
    await keepOne(keys, which)
    await refreshLog()
    lastDone = performance.now()
  }, 'Not saved.')
}

function replaceAll() {
  const keys = doubles.value.map(({ key }) => key)
  const shorter = doubles.value.filter(isShorter).length
  const warning = shorter ? ` On ${shorter} of them Garmin’s time is shorter than yours, so those days may count for less.` : ''
  if (window.confirm(`Use Garmin’s time for all ${keys.length}? The times you typed are removed. Their RPE and notes move over.${warning}`)) void keep(keys, 'watch')
}
</script>

<template>
  <div v-if="first" class="space-y-2 rounded-2xl border-2 border-line p-4">
    <h4 class="font-semibold">{{ doubles.length === 1 ? 'A workout has two times' : `${doubles.length} workouts have two times` }}</h4>
    <p class="text-sm font-semibold">{{ formatDate(first.date, today) }}</p>
    <dl class="text-sm">
      <dt class="text-muted">You typed</dt>
      <dd class="mb-1 wrap-anywhere">{{ said(first.typed) }}</dd>
      <dt class="text-muted">Garmin has</dt>
      <dd class="wrap-anywhere">{{ said(first.watch) }}</dd>
    </dl>
    <p v-if="isShorter(first)" class="text-sm">Garmin’s is shorter, so the day may count for less.</p>
    <div class="flex gap-2">
      <button class="button flex-1" :disabled="busy" @click="keep([first.key], 'watch')">Use Garmin</button>
      <button class="button-quiet flex-1" :disabled="busy" @click="keep([first.key], 'typed')">Keep mine</button>
    </div>
    <button v-if="doubles.length > 1" class="button-quiet w-full" :disabled="busy" @click="replaceAll">Use Garmin on all {{ doubles.length }}</button>
    <p v-if="error" class="text-sm" role="alert">{{ error }}</p>
  </div>
</template>
