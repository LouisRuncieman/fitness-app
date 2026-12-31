<script setup lang="ts">
import { computed, ref } from 'vue'

/** How hard the whole day's training was. Optional, but training load is made of it. One line once it is filled in. */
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

const editing = ref(false)
function rate(rpe: number | undefined) {
  editing.value = false
  emit('rate', rpe)
}
</script>

<template>
  <section v-if="rpe !== undefined && !editing" class="panel flex items-center justify-between gap-3 py-1" aria-label="Session RPE">
    <p role="status"><span class="font-semibold">Session RPE {{ tidy(rpe) }}</span> · {{ word }}</p>
    <button type="button" class="press min-h-12 shrink-0 pl-3 text-sm font-semibold" aria-label="Edit session RPE" :disabled="disabled" @click="editing = true">Edit</button>
  </section>
  <section v-else class="panel border-2 border-accent" aria-label="Session RPE">
    <div class="flex flex-wrap items-baseline justify-between gap-x-3">
      <h2 class="font-display text-xl">How hard was it?</h2>
      <p class="text-sm font-semibold">Session RPE</p>
    </div>
    <p class="mt-1">The whole session, not one lift. It drives your training load.</p>
    <fieldset :disabled="disabled">
      <legend class="sr-only">Session RPE, from 1 to 10</legend>
      <div class="mt-3 grid grid-cols-5 gap-2">
        <!-- A click, because tapping the number it already has should close the box too. -->
        <label v-for="(name, index) in WORDS" :key="index" class="day-choice choice press relative grid min-h-12 place-items-center rounded-2xl font-display text-[min(1.25rem,6vw)]">
          <input class="sr-only" type="radio" name="session-rpe" :aria-label="`${index + 1}, ${name}`" :checked="rpe === index + 1" @click="rate(index + 1)" />{{ index + 1 }}
        </label>
      </div>
    </fieldset>
    <div v-if="rpe !== undefined" class="mt-2 flex justify-between text-sm">
      <button type="button" class="press min-h-12 pr-2 font-semibold" @click="editing = false">Cancel</button>
      <button v-if="canClear" type="button" class="press min-h-12 pl-2" :disabled="disabled" @click="rate(undefined)">Clear</button>
    </div>
    <p v-else class="mt-3 text-sm text-muted">
      Optional. Until you pick, {{ fallback === undefined ? 'this day is left out of your training load' : `the average of your exercises counts: ${tidy(fallback)}` }}.
    </p>
  </section>
</template>
