<script setup lang="ts">
import { ref } from 'vue'
import { libraryNames } from '../log/library'
import type { LogEntry } from '../log/log'
import type { Amounts, EventExercise } from '../profile/goals'
import { amountsText, fieldsOf, resultOf, type Field } from '../profile/results'
import LineIcon from './LineIcon.vue'
import NameSearch from './NameSearch.vue'

/** The exercises of one event, each with its target and result side by side. `day` is the log of the competition's date. */
const props = defineProps<{ exercises: EventExercise[]; day: LogEntry[]; editing: boolean }>()
const emit = defineEmits<{ change: [exercises: EventExercise[]] }>()

const isChoosing = ref(false)
const value = (event: Event) => (event.target as HTMLInputElement).value
const set = (id: string, change: Partial<EventExercise>) => emit('change', props.exercises.map((exercise) => (exercise.id === id ? { ...exercise, ...change } : exercise)))
const setTarget = (exercise: EventExercise, field: Field, text: string) => set(exercise.id, { target: { ...exercise.target, [field]: text } })
// What the log filled in is kept along with the number that was changed.
const setResult = (exercise: EventExercise, field: Field, text: string) => set(exercise.id, { result: { ...resultOf(exercise, props.day), [field]: text } })
const label = (field: Field) => (field === 'weight' ? 'kg' : field === 'calories' ? 'cal' : field)
const shown = (amounts: Amounts | undefined) => amountsText(amounts) || '–'

function add(name: string) {
  isChoosing.value = false
  emit('change', [...props.exercises, { id: crypto.randomUUID(), name }])
}
function move(index: number, by: -1 | 1) {
  const next = [...props.exercises]
  next.splice(index + by, 0, ...next.splice(index, 1))
  emit('change', next)
}
const remove = ({ id, name }: EventExercise) => confirm(`Delete "${name}"?`) && emit('change', props.exercises.filter((exercise) => exercise.id !== id))
</script>

<template>
  <div class="space-y-2">
    <div v-for="(exercise, index) in exercises" :key="exercise.id" class="event-exercise rounded-2xl bg-page p-3">
      <div class="flex items-center gap-1">
        <p class="min-w-0 flex-1 font-semibold wrap-anywhere">{{ exercise.name }}</p>
        <template v-if="editing">
          <button v-if="index > 0" type="button" class="icon-button" :aria-label="`Move ${exercise.name} up`" @click="move(index, -1)">↑</button>
          <button v-if="index < exercises.length - 1" type="button" class="icon-button" :aria-label="`Move ${exercise.name} down`" @click="move(index, 1)">↓</button>
          <button type="button" class="icon-button -mr-2" :aria-label="`Delete ${exercise.name}`" @click="remove(exercise)"><LineIcon name="bin" /></button>
        </template>
      </div>
      <div v-if="editing" class="mt-1 grid grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 text-sm">
        <span /><span class="text-muted">Target</span><span class="text-muted">Result</span>
        <template v-for="field in fieldsOf(exercise, resultOf(exercise, day))" :key="field">
          <span>{{ label(field) }}</span>
          <input class="field mt-0! bg-card!" autocomplete="off" :aria-label="`${exercise.name} target ${field}`" :value="exercise.target?.[field] ?? ''" @input="setTarget(exercise, field, value($event))" />
          <input class="field mt-0! bg-card!" autocomplete="off" :aria-label="`${exercise.name} result ${field}`" :value="resultOf(exercise, day)[field] ?? ''" @input="setResult(exercise, field, value($event))" />
        </template>
      </div>
      <dl v-else class="mt-1 grid grid-cols-2 gap-2">
        <div><dt class="text-sm text-muted">Target</dt><dd class="wrap-anywhere">{{ shown(exercise.target) }}</dd></div>
        <div><dt class="text-sm text-muted">Result</dt><dd class="font-display leading-tight wrap-anywhere">{{ shown(resultOf(exercise, day)) }}</dd></div>
      </dl>
    </div>
    <template v-if="editing">
      <NameSearch v-if="isChoosing" :names="libraryNames()" :disabled="false" @pick="add" @cancel="isChoosing = false" />
      <button v-else type="button" class="press min-h-11 w-full text-sm font-semibold underline" aria-label="Add an exercise to this event" @click="isChoosing = true">+ Exercise</button>
    </template>
  </div>
</template>
