<script setup lang="ts">
import { ref } from 'vue'
import { nextValue, setsShown, withStep } from '../log/circuit'
import { textOf } from '../log/columns'
import { libraryNames } from '../log/library'
import type { LogEntry } from '../log/log'
import type { Amounts, EventExercise } from '../profile/goals'
import { amountsText, fieldsOf, resultOf, storedAmounts, type Field } from '../profile/results'
import LineIcon from './LineIcon.vue'
import NameSearch from './NameSearch.vue'
import NumberBox from './NumberBox.vue'

/** The exercises of one event, each with its target and result side by side. `day` is the log of the competition's date. */
const props = defineProps<{ exercises: EventExercise[]; day: LogEntry[]; editing: boolean; /** The results are in the log below. */ logged?: boolean }>()
const emit = defineEmits<{ change: [exercises: EventExercise[]] }>()

const isChoosing = ref(false)
const set = (id: string, change: Partial<EventExercise>) => emit('change', props.exercises.map((exercise) => (exercise.id === id ? { ...exercise, ...change } : exercise)))

/* The same boxes as in the log, for what is aimed for and for what was done. */
type Side = 'target' | 'result'
/** One typed here before the log had it stays, to be seen and changed. */
const sidesOf = (exercise: EventExercise): Side[] => (props.logged && !exercise.result ? ['target'] : ['target', 'result'])
const amountsOn = (exercise: EventExercise, side: Side): Amounts => (side === 'target' ? (exercise.target ?? {}) : resultOf(exercise, props.day))
// What the log filled in is kept along with the number that was changed.
const put = (exercise: EventExercise, side: Side, amounts: Amounts) => set(exercise.id, { [side]: storedAmounts(exercise.name, amounts) })
const columns = (exercise: EventExercise) => fieldsOf(exercise, resultOf(exercise, props.day))
const label = (field: Field) => (field === 'weight' ? 'kg' : field === 'calories' ? 'cal' : field)
const STEPS: Partial<Record<Field, number>> = { sets: 1, reps: 1, weight: 2.5 }
const isStepped = (field: Field): field is 'sets' | 'reps' | 'weight' => field in STEPS
const canStep = (amounts: Amounts, field: Field, sign: 1 | -1) => isStepped(field) && nextValue(field, field === 'sets' ? setsShown({ name: '', ...amounts }) : amounts[field], sign * STEPS[field]!) !== undefined
function step(exercise: EventExercise, side: Side, field: Field, sign: 1 | -1) {
  if (!isStepped(field)) return
  const next = withStep({ name: exercise.name, ...amountsOn(exercise, side) }, field, sign * STEPS[field]!)
  if (next) put(exercise, side, next)
}
const textFor = (exercise: EventExercise, side: Side, field: Field) => textOf({ name: exercise.name, ...storedAmounts(exercise.name, amountsOn(exercise, side)) }, field, label(field)) || undefined
const shown = (exercise: EventExercise, side: Side) => amountsText(exercise.name, amountsOn(exercise, side)) || '–'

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
      <template v-if="editing">
        <!-- What the numbers are, once. -->
        <div class="mt-1 grid gap-1.5 text-center text-xs text-muted" :style="{ gridTemplateColumns: `repeat(${columns(exercise).length}, minmax(0, 1fr))` }" aria-hidden="true">
          <span v-for="field in columns(exercise)" :key="field">{{ label(field) }}</span>
        </div>
        <div v-for="side in sidesOf(exercise)" :key="side" class="mt-1" role="group" :aria-label="`${side} of ${exercise.name}`">
          <p class="mb-0.5 text-sm text-muted first-letter:uppercase">{{ side }}</p>
          <div class="grid gap-1.5" :style="{ gridTemplateColumns: `repeat(${columns(exercise).length}, minmax(0, 1fr))` }">
            <NumberBox
              v-for="field in columns(exercise)"
              :key="field"
              class="bg-card!"
              :kind="field"
              :value="amountsOn(exercise, side)[field]"
              :text="textFor(exercise, side, field)"
              :label="label(field)"
              :of="`${exercise.name} ${side}`"
              :exercise="exercise.name"
              :steps="isStepped(field)"
              :narrow="columns(exercise).length > 2"
              :can-down="canStep(amountsOn(exercise, side), field, -1)"
              :can-up="canStep(amountsOn(exercise, side), field, 1)"
              :fixed="false"
              :disabled="false"
              @step="step(exercise, side, field, $event)"
              @set="put(exercise, side, { ...amountsOn(exercise, side), [field]: $event })"
            />
          </div>
        </div>
      </template>
      <dl v-else class="mt-1 grid grid-cols-2 gap-2">
        <div><dt class="text-sm text-muted">Target</dt><dd class="wrap-anywhere">{{ shown(exercise, 'target') }}</dd></div>
        <div><template v-if="sidesOf(exercise).includes('result')"><dt class="text-sm text-muted">Result</dt><dd class="font-display leading-tight wrap-anywhere">{{ shown(exercise, 'result') }}</dd></template></div>
      </dl>
    </div>
    <template v-if="editing">
      <NameSearch v-if="isChoosing" :names="libraryNames()" :disabled="false" @pick="add" @cancel="isChoosing = false" />
      <button v-else type="button" class="press min-h-11 w-full text-sm font-semibold underline" aria-label="Add an exercise to this event" @click="isChoosing = true">+ Exercise</button>
    </template>
  </div>
</template>
