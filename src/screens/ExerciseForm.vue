<script setup lang="ts">
import { computed, useId } from 'vue'
import { formatLoad, LOAD_FIELDS, stepped, type Exercise } from '../log/exercise'
import type { LastTime } from '../log/history'
import { formatDate } from '../program/program'
import settings from '../settings.json'

const props = defineProps<{
  exercise: Exercise
  disabled?: boolean
  /** Shown as hints in empty fields. */
  plan?: Exercise
  names?: string[]
  last?: LastTime
  /** Only these, besides the notes. A whole workout needs no name, sets or reps. */
  only?: readonly (keyof Exercise)[]
}>()
const emit = defineEmits<{ change: [exercise: Exercise] }>()

const id = useId()
const fields = [
  { key: 'time', label: 'Total time', hint: 'min', mode: 'text' },
  { key: 'distance', label: 'Distance', hint: '5 km', mode: 'text' },
  { key: 'rpe', label: 'RPE', hint: '1–10', mode: 'decimal' },
] as const
/** These mostly change a little from one time to the next. */
const STEPS = [
  { key: 'sets', label: 'Sets', hint: '', mode: 'numeric', step: 1 },
  { key: 'reps', label: 'Reps', hint: '', mode: 'text', step: 1 },
  { key: 'weight', label: 'Weight', hint: 'kg', mode: 'decimal', step: settings.logging.weightStep },
] as const
const stepFrom = (key: 'sets' | 'reps' | 'weight', step: number) => stepped(props.exercise[key], props.plan?.[key] ?? props.last?.exercises[0]?.[key], step)
const visible = computed(() => fields.filter(({ key }) => !props.only || props.only.includes(key)))

// Not v-model, which ignores the word still being typed on Android keyboards.
const set = (key: keyof Exercise, event: Event) =>
  emit('change', { ...props.exercise, [key]: (event.target as HTMLInputElement | HTMLTextAreaElement).value })

function copyLast(from: Exercise) {
  const copy = { ...props.exercise }
  for (const field of LOAD_FIELDS) copy[field] = from[field] ?? ''
  emit('change', copy)
}

const matches = computed(() => {
  const typed = props.exercise.name.trim().toLowerCase()
  if (props.only || !typed || (props.names ?? []).some((name) => name.toLowerCase() === typed)) return []
  return (props.names ?? []).filter((name) => name.toLowerCase().includes(typed)).slice(0, 6)
})
</script>

<template>
  <div class="space-y-3">
    <label v-if="!only" class="field-label">
      Exercise
      <input class="field" :value="exercise.name" :readonly="disabled" autocapitalize="sentences" autocomplete="off" placeholder="Squat, row, yoga…" @input="set('name', $event)" />
    </label>
    <!-- Typing narrows the known names down. Anything else typed is a new one. -->
    <div v-if="matches.length > 0" class="flex flex-wrap gap-2" role="group" aria-label="Known exercises">
      <button v-for="name in matches" :key="name" type="button" class="press min-h-12 rounded-full border-2 border-line px-4 text-sm font-semibold" :disabled="disabled" @click="emit('change', { ...exercise, name })">{{ name }}</button>
    </div>
    <div v-if="last" class="rounded-2xl border-2 border-line p-3">
      <p class="text-sm text-muted">Last time, {{ formatDate(last.date) }}</p>
      <div v-for="(done, index) in last.exercises" :key="index" class="flex flex-wrap items-center justify-between gap-x-3">
        <p class="log-text font-semibold">{{ [formatLoad(done), done.rpe && `RPE ${done.rpe}`, done.notes].filter(Boolean).join(' · ') || 'No numbers' }}</p>
        <button v-if="formatLoad(done)" type="button" class="press min-h-12 shrink-0 px-2 text-sm font-semibold underline" :disabled="disabled" @click="copyLast(done)">Use these</button>
      </div>
    </div>
    <div v-if="!only" class="space-y-2">
      <div v-for="{ key, label, hint, mode, step } in STEPS" :key="key" class="flex items-end gap-2">
        <label class="field-label flex-1">
          {{ label }}
          <input class="field" :value="exercise[key] ?? ''" :readonly="disabled" :inputmode="mode" autocomplete="off" :placeholder="plan?.[key] ?? hint" @input="set(key, $event)" />
        </label>
        <button
          v-for="by in [-step, step]"
          :key="by"
          type="button"
          class="stepper press"
          :disabled="disabled || stepFrom(key, by) === undefined"
          :aria-label="`${label} ${by > 0 ? 'up' : 'down'}`"
          @click="emit('change', { ...exercise, [key]: stepFrom(key, by) })"
        >
          {{ by > 0 ? '+' : '−' }}
        </button>
      </div>
    </div>
    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(5.5rem,100%),1fr))] gap-3">
      <label v-for="{ key, label, hint, mode } in visible" :key="key" class="field-label">
        {{ label }}
        <input class="field" :value="exercise[key] ?? ''" :readonly="disabled" :inputmode="mode" autocomplete="off" :placeholder="plan?.[key] ?? hint" @input="set(key, $event)" />
      </label>
    </div>
    <label class="field-label">
      Notes
      <textarea class="field block resize-none py-3" rows="2" :value="exercise.notes ?? ''" :readonly="disabled" :placeholder="plan?.notes ?? ''" @input="set('notes', $event)" />
    </label>
  </div>
</template>
