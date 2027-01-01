<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { oneMore, withRpe, withStep, type Lines, type Place, type RpeChange } from '../log/circuit'
import { log } from '../log/current'
import { formatExercise, tidy, type Exercise } from '../log/exercise'
import { exerciseOf, lastTimes, likeLastTime } from '../log/history'
import { libraryNames } from '../log/library'
import type { LogEntry } from '../log/log'
import { savePlan } from '../log/storage'
import { dayPlans, loadProgram, plansLoaded, program } from '../program/current'
import type { ProgramDay } from '../program/program'
import LoggedList from './LoggedList.vue'
import NameSearch from './NameSearch.vue'
import PlannedList from './PlannedList.vue'
import UndoBar from './UndoBar.vue'
import { useAction } from './useAction'

/**
 * The log of a day to come: what is planned. It is changed as the log is, but that changes the day's plan, and
 * nothing counts as done. Use a key with the date.
 */
const props = defineProps<{ date: string; plan: ProgramDay }>()

const { busy, error, run } = useAction()
const findLast = computed(() => lastTimes(log.value?.entries ?? []))
const last = (name: string) => findLast.value(name, props.date)
const names = computed(libraryNames)

const toRow = (exercise: Exercise): LogEntry => ({ id: crypto.randomUUID(), date: props.date, logged_at: '', raw_text: formatExercise(exercise), exercise })
/** While editing, the planned exercises as rows of a log. They are in no log. */
const rows = ref<LogEntry[]>()
const isAdding = ref(false)
/** What was there before something was deleted. */
const undo = ref<{ text: string; rows: LogEntry[] }>()
const UNDO_MS = 10_000
let forget: ReturnType<typeof setTimeout> | undefined
watch(undo, (offer) => {
  clearTimeout(forget)
  if (offer) forget = setTimeout(() => (undo.value = undefined), UNDO_MS)
})
onUnmounted(() => clearTimeout(forget))
const isEdited = computed(() => !!dayPlans.value.get(props.date)?.edited)

const edit = () => (rows.value = props.plan.exercises.map(toRow))
async function finish() {
  isAdding.value = false
  undo.value = undefined
  // A box that was open saves itself before this.
  await nextTick()
  rows.value = undefined
}

/** Shown at once and then written, one after the other, so a second tap never waits for the first. */
async function write(next: LogEntry[]) {
  rows.value = next
  error.value = ''
  try {
    // What was prescribed is kept with the change, so it must be the real one.
    await loadProgram()
    const prescribed = program.value.find(({ date }) => date === props.date)
    dayPlans.value = await savePlan(props.date, prescribed, { ...props.plan, exercises: next.map(({ exercise }) => exercise!) })
  } catch {
    error.value = 'Not saved. Try again.'
  }
}
/** Other numbers for some rows, as they are by now. */
const change = (lines: Lines, become: (exercise: Exercise) => Exercise | undefined) => {
  undo.value = undefined
  return write(
    rows.value!.map((row) => {
      const next = lines.some(({ id }) => id === row.id) && become(row.exercise!)
      if (!next) return row
      const exercise = tidy(next)
      return { ...row, exercise, raw_text: formatExercise(exercise) }
    }),
  )
}
const remove = (lines: Lines) => {
  const before = rows.value!
  const offer = { text: `${exerciseOf(lines[0]!)!.name} deleted`, rows: before }
  const done = write(before.filter(({ id }) => !lines.some((line) => line.id === id)))
  undo.value = offer
  return done
}
const bringBack = () => {
  const { rows: before } = undo.value!
  undo.value = undefined
  return write(before)
}
const more = ({ id }: LogEntry) => write(rows.value!.flatMap((row) => (row.id === id ? [row, toRow(oneMore(row.exercise!))] : row)))
const place = (places: Place[]) => write(places.flatMap(({ lines }) => lines.map(({ id }) => rows.value!.find((row) => row.id === id)!)))
const add = (name: string) => {
  isAdding.value = false
  return write([...rows.value!, toRow(tidy(likeLastTime(name, last)))])
}
const reset = () =>
  run(async () => {
    await loadProgram()
    dayPlans.value = await savePlan(props.date, program.value.find(({ date }) => date === props.date))
    await finish()
  }, 'Not saved.')
</script>

<template>
  <section class="panel">
    <div class="flex items-center justify-between gap-3">
      <h2 class="font-display text-xl">Log</h2>
      <button v-if="plansLoaded" type="button" class="press -my-2 min-h-12 px-2 text-sm font-semibold underline" :aria-label="rows ? 'Finish editing the plan' : 'Edit the plan'" @click="rows ? finish() : edit()">{{ rows ? 'Done' : 'Edit' }}</button>
    </div>
    <template v-if="rows">
      <LoggedList
        v-if="rows.length > 0"
        flat
        :entries="rows"
        :disabled="busy"
        :locked="false"
        :names="names"
        :last="last"
        :place="place"
        @set="(row, key, value) => change([row], (exercise) => ({ ...exercise, [key]: value }))"
        @step="(row, key, by) => change([row], (exercise) => withStep(exercise, key, by))"
        @note="(row, notes) => change([row], (exercise) => ({ ...exercise, notes }))"
        @rename="(lines, name) => change(lines, (exercise) => ({ ...exercise, name }))"
        @remove="remove"
        @more="more"
        @rpe="(row, by: RpeChange) => change([row], (exercise) => withRpe(exercise, by))"
      />
      <NameSearch v-if="isAdding" class="mt-3" :names="names" :disabled="busy" @pick="add" @cancel="isAdding = false" />
      <button v-else type="button" class="button-quiet mt-3 min-h-11 w-full py-1" aria-label="Add an exercise" @click="isAdding = true">+ Add</button>
      <button v-if="isEdited" type="button" class="press mt-2 min-h-12 w-full text-sm font-semibold underline" :disabled="busy" @click="reset">Back to the program’s plan</button>
    </template>
    <PlannedList v-else-if="plan.exercises.length > 0" class="mt-3" title="Planned" read-only :plans="plan.exercises" :skipped="[]" :last="last" :can-tick="() => false" :disabled="false" />
    <p v-else class="mt-2 text-muted">No exercises planned.</p>
    <p v-if="error" class="mt-3" role="alert">{{ error }}</p>
    <UndoBar v-if="undo" :text="undo.text" @undo="bringBack" />
  </section>
</template>
