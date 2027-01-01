<script setup lang="ts">
import { computed, ref, useId } from 'vue'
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

/** Only while a name is being typed, not once one is picked. */
const isSearching = ref(false)
function typeName(event: Event) {
  isSearching.value = true
  set('name', event)
}
function pick(name: string) {
  isSearching.value = false
  emit('change', { ...props.exercise, name })
}
const matches = computed(() => {
  const words = props.exercise.name.trim().toLowerCase().split(/\s+/)
  const typed = words.join(' ')
  const names = props.names ?? []
  if (props.only || !typed || !isSearching.value) return []
  // Every word somewhere in it, and those that start with what was typed first.
  const found = names.filter((name) => words.every((word) => name.toLowerCase().includes(word)))
  // Nothing to choose if all that is found is what is already there.
  if (found.length === 1 && found[0]!.toLowerCase() === typed) return []
  return found.sort((a, b) => Number(b.toLowerCase().startsWith(typed)) - Number(a.toLowerCase().startsWith(typed))).slice(0, 8)
})
</script>

<template>
  <div class="space-y-3">
    <label v-if="!only" class="field-label">
      Exercise
      <input class="field" :value="exercise.name" :readonly="disabled" autocapitalize="sentences" autocomplete="off" placeholder="Squat, row, yoga…" @input="typeName" />
    </label>
    <!-- Typing searches the known names. Anything else typed is a new one. -->
    <ul v-if="matches.length > 0" class="max-h-64 divide-y divide-line overflow-y-auto rounded-2xl border-2 border-line" aria-label="Known exercises">
      <li v-for="name in matches" :key="name">
        <button type="button" class="press min-h-12 w-full px-4 text-left font-semibold" :disabled="disabled" @click="pick(name)">{{ name }}</button>
      </li>
    </ul>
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
