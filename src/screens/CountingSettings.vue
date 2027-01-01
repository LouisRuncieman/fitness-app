<script setup lang="ts">
import { computed } from 'vue'
import { choices, countingOf, setCounting, setCountsBoth, timesMoved } from '../log/counting'
import type { LogEntry } from '../log/log'
import { liftNames, liftsIn } from '../progress/lifts'

/** Which exercises are written per dumbbell or per side, for the weight moved. */
const props = defineProps<{ entries: LogEntry[] }>()

const names = computed(() => liftNames(liftsIn(props.entries)).map(({ name }) => name).sort())
const LABELS = { two: '2 weights', sides: 'Each side' } as const
const FIELDS = ['two', 'sides'] as const
</script>

<template>
  <details class="panel">
    <summary class="min-h-11 content-center font-display text-xl">Weight moved</summary>
    <div class="mt-2 space-y-3">
      <p class="text-sm text-muted">Write the weight of one dumbbell, and the reps of one side. These add up the rest.</p>
      <label class="flex min-h-12 items-center justify-between gap-3 font-semibold">
        Count both
        <input type="checkbox" class="size-6 accent-[var(--accent)]" :checked="!choices.off" @change="setCountsBoth(($event.target as HTMLInputElement).checked)" />
      </label>
      <p v-if="names.length === 0" class="text-sm text-muted">Exercises you log with a weight show up here.</p>
      <ul v-else-if="!choices.off" class="divide-y divide-line">
        <li v-for="name in names" :key="name" class="space-y-2 py-3">
          <p class="flex justify-between gap-3 font-semibold wrap-anywhere">
            <span class="min-w-0">{{ name }}</span>
            <span class="text-muted">×{{ timesMoved(name) }}</span>
          </p>
          <div class="flex flex-wrap gap-2" role="group" :aria-label="name">
            <label v-for="field in FIELDS" :key="field" class="choice day-choice press relative flex min-h-11 items-center rounded-full px-4 text-sm font-semibold">
              <input type="checkbox" class="sr-only" :checked="countingOf(name)[field]" @change="setCounting(name, { ...countingOf(name), [field]: !countingOf(name)[field] })" />
              {{ LABELS[field] }}
            </label>
          </div>
        </li>
      </ul>
    </div>
  </details>
</template>
