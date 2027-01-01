<script setup lang="ts">
import { computed } from 'vue'
import { exerciseKey } from '../log/exercise'
import { choices, countingOf, setCounting } from '../log/counting'

/** How what is written for an exercise adds up to the weight moved. One switch for each kind, not one per exercise. */
const props = defineProps<{ names: string[] }>()

const QUESTIONS = [
  { field: 'two', label: 'Log the weight of one dumbbell', about: 'With a dumbbell in each hand, write one of them. 20 kg for curls counts as 40 kg.' },
  { field: 'sides', label: 'Log the reps of one arm or leg', about: 'For one side at a time, write one side. 3×10 lunges counts as 10 on each leg.' },
] as const

const applies = computed(() => {
  const all = [...new Map(props.names.map((name) => [exerciseKey(name), name])).values()].sort((a, b) => a.localeCompare(b))
  return { two: all.filter((name) => countingOf(name).two), sides: all.filter((name) => countingOf(name).sides) }
})
</script>

<template>
  <section class="panel space-y-4">
    <h2 class="font-display text-xl">Exercise settings</h2>
    <div v-for="{ field, label, about } in QUESTIONS" :key="field">
      <label class="flex min-h-12 items-center justify-between gap-3 font-semibold">
        {{ label }}
        <input type="checkbox" class="size-6 shrink-0 accent-[var(--accent)]" :checked="choices[field] !== false" @change="setCounting({ [field]: ($event.target as HTMLInputElement).checked })" />
      </label>
      <p class="text-sm text-muted">{{ about }}</p>
      <details class="text-sm">
        <summary class="min-h-11 content-center font-semibold">Which exercises</summary>
        <p>{{ applies[field].join(', ') || 'None in your log or program yet.' }}</p>
      </details>
    </div>
  </section>
</template>
