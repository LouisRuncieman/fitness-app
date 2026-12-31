<script setup lang="ts">
import { computed } from 'vue'

/** How hard the whole day's training was. Optional, but training load is made of it. */
const props = defineProps<{
  rpe?: number
  canClear: boolean
  /** The average of the exercises, which counts until it is filled in. */
  fallback?: number
  disabled: boolean
}>()
const emit = defineEmits<{ rate: [rpe: number | undefined] }>()

const WORDS = ['Very easy', 'Very easy', 'Easy', 'Easy', 'Moderate', 'Moderate', 'Hard', 'Hard', 'Very hard', 'All out']
const tidy = (rpe: number) => String(Math.round(rpe * 10) / 10)
const word = computed(() => (props.rpe === undefined ? '' : WORDS[Math.max(1, Math.round(props.rpe)) - 1]))
</script>

<template>
  <section class="panel border-2 border-accent" aria-label="Session RPE">
    <div class="flex flex-wrap items-baseline justify-between gap-x-3">
      <h2 class="font-display text-xl">How hard was it?</h2>
      <p class="text-sm font-semibold">Session RPE</p>
    </div>
    <p class="mt-1">The whole session, not one lift. It drives your training load.</p>
    <fieldset :disabled="disabled">
      <legend class="sr-only">Session RPE, from 1 to 10</legend>
      <div class="mt-3 grid grid-cols-5 gap-2">
        <label v-for="(name, index) in WORDS" :key="index" class="day-choice choice press relative grid min-h-12 place-items-center rounded-2xl font-display text-[min(1.25rem,6vw)]">
          <input class="sr-only" type="radio" name="session-rpe" :aria-label="`${index + 1}, ${name}`" :checked="rpe === index + 1" @change="emit('rate', index + 1)" />{{ index + 1 }}
        </label>
      </div>
    </fieldset>
    <div class="mt-2 flex min-h-12 flex-wrap items-center justify-between gap-x-3 text-sm" role="status">
      <template v-if="rpe !== undefined">
        <p class="font-semibold">{{ tidy(rpe) }} · {{ word }}</p>
        <button v-if="canClear" type="button" class="press min-h-12 pl-2" :disabled="disabled" @click="emit('rate', undefined)">Clear</button>
      </template>
      <p v-else class="text-muted">
        Optional. Until you pick, {{ fallback === undefined ? 'this day is left out of your training load' : `the average of your exercises counts: ${tidy(fallback)}` }}.
      </p>
    </div>
  </section>
</template>
