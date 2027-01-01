<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { asOne, linesOf, nextValue, roundsOf, setsShown, type Lines, type Place } from '../log/circuit'
import { formatLoad, tidyRpe, type Exercise } from '../log/exercise'
import { exerciseOf } from '../log/history'
import type { LogEntry } from '../log/log'
import { isOwnWeight } from '../progress/lifts'
import { moved, useReorder } from '../reorder'
import settings from '../settings.json'
import RpeStepper from './RpeStepper.vue'

/**
 * The exercises logged on one day. Looked at and edited they are the same: editing adds a − and + beside each
 * number, and a handle. Exercises are dragged into a circuit, out of it, and to another place. A tap on a
 * name or number opens the form for everything else.
 */
const props = defineProps<{
  /** With each circuit in one piece. */
  entries: LogEntry[]
  disabled: boolean
  /** Something is open for editing, here or elsewhere. */
  editing: boolean
  /** Only read. */
  locked: boolean
  /** A circuit with nothing in it yet, to drag exercises into. */
  started?: string
  /** The id of the entry the editor slot belongs to. */
  editorFor?: string
  /** Done once the exercises stand in their new places, or keep the old ones. */
  place: (places: Place[]) => Promise<unknown>
}>()
const emit = defineEmits<{
  edit: [entry: LogEntry]
  remove: [entry: LogEntry]
  step: [entry: LogEntry, key: Key, by: number]
  more: [entry: LogEntry]
  /** A line for each round, or one line again. */
  split: [entry: LogEntry]
  merge: [lines: Lines]
  rounds: [circuit: string, by: number]
  /** By 0 gives it a first one. */
  rpe: [entries: LogEntry[], by: number | undefined]
}>()

/** The kinds of numbers, each with its step for − and +. A time or distance is typed. */
const COLUMNS = {
  sets: { name: 'Sets', by: 1 },
  reps: { name: 'Reps', by: 1 },
  weight: { name: 'Weight', by: settings.logging.weightStep },
  distance: { name: 'Distance' },
  time: { name: 'Time' },
} as const
type Column = keyof typeof COLUMNS
type Key = 'sets' | 'reps' | 'weight'

const fixed = computed(() => props.locked || props.editing)

/** A circuit has one RPE, which each of its exercises keeps. Older ones were rated one by one. */
function rpeOf(entries: LogEntry[]): string | undefined {
  const found = entries.flatMap((entry) => exerciseOf(entry)?.rpe ?? [])
  if (new Set(found).size < 2) return found[0]
  const numbers = found.map((rpe) => parseFloat(rpe.replace(',', '.'))).filter((rpe) => !Number.isNaN(rpe))
  return tidyRpe(numbers.reduce((sum, rpe) => sum + rpe, 0) / numbers.length)
}

/** The numbers of an exercise, one column for each kind, so that what they are is said once. */
function columnsOf(exercises: Exercise[], isInRounds: boolean, isOdd: boolean): { key: Column; label: string }[] {
  const has = (key: Column) => exercises.some((exercise) => exercise[key])
  const isLifted = has('reps') || has('weight') || !(has('time') || has('distance'))
  const sets: Column[] = isInRounds ? [] : ['sets']
  const keys: Column[] = isLifted
    ? [...sets, 'reps', 'weight']
    : has('distance')
      ? // Three times 500 m is mostly three rows.
        [...(isOdd || exercises.some((exercise) => exercise.sets && exercise.sets !== '1') ? sets : []), 'distance', 'time']
      : [...sets, 'time']
  const weight = has('weight') && exercises.some((exercise) => /[a-z]/i.test(exercise.weight ?? '')) ? 'weight' : exercises.some(({ name }) => isOwnWeight(name)) ? '+ kg' : 'kg'
  return keys.filter((key) => !fixed.value || exercises.some((exercise) => valueOf(exercise, key))).map((key) => ({ key, label: key === 'weight' ? weight : key }))
}
/** In a column that also has "bodyweight", a number says its own unit. */
const textOf = (exercise: Exercise, key: Column, label: string) => {
  const value = valueOf(exercise, key)
  return label === 'weight' && value && /^[\d.,–-]+$/.test(value) ? `${value} kg` : value
}
const valueOf = (exercise: Exercise, key: Column) => (key === 'sets' ? setsShown(exercise) : key === 'time' ? exercise.time && formatLoad({ name: '', time: exercise.time }) : exercise[key])

function cardOf(lines: Lines) {
  const { circuit, exercise, raw_text } = lines[0]!
  const members = circuit ? props.entries.filter((entry) => entry.circuit === circuit) : []
  const rounds = circuit ? roundsOf(members) : undefined
  const rpe = rpeOf(circuit ? members : lines)
  // The circuit says how many rounds, and only an exercise that differs says so itself.
  const isByRound = !!rounds && lines.length > 1 && lines.every((line) => Number(line.exercise?.sets ?? 1) === 1)
  const isInRounds = !!rounds && (isByRound || (lines.length === 1 && Number(exercise?.sets ?? rounds) === rounds))
  const exercises = lines.flatMap((line) => line.exercise ?? [])
  const columns = exercises.length > 0 ? columnsOf(exercises, isInRounds, !!rounds && !isInRounds) : []
  return {
    kind: 'card' as const,
    key: lines[0]!.id,
    entries: lines,
    name: exercise?.name ?? raw_text,
    circuit,
    rpe,
    columns,
    /** As many as there is room for, so that they stand below each other from card to card. */
    grid: Math.max(columns.length, rounds ? 2 : 3),
    /** Whether each round can have its own line, or the lines be one again. */
    canSwitch: !!exercise && (!isByRound || !!asOne(lines)),
    lines: lines.map((entry, index) => {
      const own = entry.exercise?.rpe && entry.exercise.rpe !== rpe ? `RPE ${entry.exercise.rpe}` : ''
      const rest = (['time', 'distance'] as const).filter((key) => !columns.some((column) => column.key === key)).map((key) => entry.exercise && valueOf(entry.exercise, key))
      return {
        entry,
        /** "×3" is the same every round. */
        round: isByRound ? `R${index + 1}` : isInRounds && rounds! > 1 ? `×${rounds}` : undefined,
        note: [...rest, own, entry.exercise?.notes].filter(Boolean).join(' · '),
      }
    }),
  }
}

const cards = computed(() => linesOf(props.entries).map(cardOf))
type Card = (typeof cards.value)[number]
/** What stands below what. A circuit has a head and an end, and an exercise is in it when it is dropped between them. */
interface Edge {
  key: string
  circuit: string
  members: LogEntry[]
  rounds: number
  rpe?: string
  /** Of one exercise, with nothing dragged in yet. */
  isAlone: boolean
}
type Row = Card | (Edge & { kind: 'head' }) | (Edge & { kind: 'end' })
const rows = computed((): Row[] => {
  const all = cards.value
  const { started } = props
  const empty = started && !fixed.value && !all.some(({ circuit }) => circuit === started) ? { circuit: started, members: [], rounds: 1, isAlone: true } : undefined
  const filled = all.flatMap((card, index): Row[] => {
    const { circuit, rpe } = card
    if (!circuit) return [card]
    const members = props.entries.filter((entry) => entry.circuit === circuit)
    const edge = { circuit, members, rounds: roundsOf(members), isAlone: all.filter((other) => other.circuit === circuit).length === 1, ...(rpe && { rpe }) }
    return [
      ...(all[index - 1]?.circuit !== circuit ? [{ kind: 'head' as const, key: `head ${circuit}`, ...edge }] : []),
      card,
      ...(all[index + 1]?.circuit !== circuit ? [{ kind: 'end' as const, key: `end ${circuit}`, ...edge }] : []),
    ]
  })
  return empty ? [...filled, { kind: 'head', key: `head ${empty.circuit}`, ...empty }, { kind: 'end', key: `end ${empty.circuit}`, ...empty }] : filled
})
const placesIn = (list: Row[]): Place[] => {
  let circuit: string | undefined
  return list.flatMap((row) => {
    if (row.kind === 'card') return { lines: row.entries, ...(circuit && { circuit }) }
    circuit = row.kind === 'head' ? row.circuit : undefined
    return []
  })
}
const list = ref<HTMLElement>()
const { start, onTouchMove, cancel, onKey, dragged, target, styleOf } = useReorder(list, (from, to) => props.place(placesIn(moved(rows.value, from, to))))
watch(() => rows.value.map(({ key }) => key).join(), cancel)
/** Whether an exercise stands in a circuit, or would if it were let go now. */
const isInside = (row: Card, index: number) =>
  dragged.value === index && target.value !== undefined ? !!placesIn(moved(rows.value, index, target.value)).find(({ lines }) => lines === row.entries)?.circuit : !!row.circuit

// What is below moves up under the finger, which may still be tapping.
const SETTLE_MS = 600
let lastGone = -Infinity
let isGoing = false
// The time counts from when the rows have moved, however long the saving takes.
watch(
  () => props.entries.map(({ id }) => id).join(),
  () => {
    if (isGoing) lastGone = performance.now()
    isGoing = false
  },
)
const onTap = (event: Event) => {
  if (performance.now() - lastGone < SETTLE_MS) event.stopPropagation()
}
// Not with @click.capture: Vue then takes a button drawn in the same millisecond for one that came after the tap.
onMounted(() => list.value!.addEventListener('click', onTap, true))
/** Less than one set is none, so the line goes. */
function step(entry: LogEntry, key: Key, by: number) {
  if (key !== 'sets' || by > 0 || setsShown(entry.exercise!) !== '1') return emit('step', entry, key, by)
  lastGone = performance.now()
  isGoing = true
  emit('remove', entry)
}
const sizeOf = (key: Column) => { const column = COLUMNS[key]; return 'by' in column ? column.by : 0 }
const stepBy = (entry: LogEntry, key: Column, sign: 1 | -1) => step(entry, key as Key, sign * sizeOf(key))
const canStep = (entry: LogEntry, key: Column, sign: 1 | -1) => nextValue(valueOf(entry.exercise!, key), sign * sizeOf(key)) !== undefined
</script>

<template>
  <ul ref="list" aria-label="Logged">
    <li
      v-for="(row, index) in rows"
      :key="row.key"
      class="relative bg-card"
      :class="{ 'is-dragged': dragged === index, 'transition-transform duration-150': dragged !== undefined && dragged !== index }"
      :style="styleOf(index)"
    >
      <div v-if="row.kind === 'head'" class="pt-3">
        <div class="in-circuit flex min-h-9 items-center gap-1 text-sm font-semibold" role="group" aria-label="Circuit">
          <span class="mr-1">Circuit</span>
          <template v-if="row.members.length > 0">
          <button v-if="!fixed" type="button" class="press -my-1 min-h-11 w-8 text-xl disabled:opacity-30" aria-label="Rounds down" :disabled="disabled || row.rounds === 1" @click="emit('rounds', row.circuit, -1)">−</button>
          <span class="text-muted">{{ row.rounds }} {{ row.rounds === 1 ? 'round' : 'rounds' }}</span>
          <button v-if="!fixed" type="button" class="press -my-1 min-h-11 w-8 text-xl disabled:opacity-30" aria-label="Rounds up" :disabled="disabled" @click="emit('rounds', row.circuit, 1)">+</button>
          <RpeStepper class="ml-auto" :rpe="row.rpe" of="the circuit" :locked="fixed" :disabled="disabled" @step="emit('rpe', row.members, $event)" @clear="emit('rpe', row.members, undefined)" />
          </template>
        </div>
      </div>

      <!-- Where the line stops, so that the next circuit is another one. -->
      <div v-else-if="row.kind === 'end'" class="min-h-3">
        <p v-if="row.isAlone && !fixed" class="in-circuit pt-2 text-sm text-muted">Drag exercises in here.</p>
      </div>

      <div v-else :class="[rows[index - 1]?.kind === 'head' ? 'pt-0.5' : 'pt-3', { 'in-circuit': isInside(row, index) }]">
        <div class="flex min-h-9 items-center gap-1">
          <component :is="fixed ? 'p' : 'button'" :type="fixed ? undefined : 'button'" class="min-w-0 flex-1 text-left leading-tight font-semibold wrap-anywhere" :class="{ 'min-h-9': !fixed }" :disabled="fixed ? undefined : disabled" :aria-label="fixed ? undefined : `Edit ${row.entries[0]!.raw_text}`" @click="!fixed && emit('edit', row.entries[0]!)">{{ row.name }}</component>
          <RpeStepper v-if="!row.circuit" :rpe="row.rpe" :of="row.name" :locked="fixed" :disabled="disabled" @step="emit('rpe', row.entries, $event)" @clear="emit('rpe', row.entries, undefined)" />
          <button
            v-if="!fixed && rows.length > 1"
            type="button"
            class="-my-1 -mr-2 grid h-11 w-9 shrink-0 cursor-grab touch-pan-y place-items-center select-none text-muted"
            :disabled="disabled"
            :aria-label="`Move ${row.entries[0]!.raw_text}: hold and drag, or use the arrow keys`"
            @pointerdown="start($event, index)"
            @touchmove="onTouchMove"
            @keydown="onKey($event, index, rows.length)"
            @contextmenu.prevent
          >
            <svg class="size-5 stroke-current stroke-[2.6]" stroke-linecap="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14M5 15h14" /></svg>
          </button>
        </div>

        <!-- What the numbers are, once. -->
        <div v-if="row.columns.length > 0" class="mt-1 flex gap-1.5 text-center text-xs text-muted" aria-hidden="true">
          <span v-if="row.lines[0]!.round" class="w-6 shrink-0" />
          <div class="grid flex-1 gap-1.5" :style="{ gridTemplateColumns: `repeat(${row.grid}, minmax(0, 1fr))` }">
            <span v-for="{ key, label } in row.columns" :key="key">{{ label }}</span>
          </div>
        </div>
        <div v-for="{ entry, round, note } in row.lines" :key="entry.id" :data-text="entry.raw_text">
          <div v-if="row.columns.length > 0 || round" class="mt-1 flex items-center gap-1.5">
            <!-- A tap on "×3" gives each round its own line, and back while they are still alike. -->
            <component
              :is="!fixed && row.canSwitch ? 'button' : 'span'"
              v-if="round"
              class="grid h-9 w-6 shrink-0 place-items-center text-sm font-semibold text-muted"
              :class="{ 'underline decoration-dotted underline-offset-4': !fixed && row.canSwitch }"
              :aria-label="fixed || !row.canSwitch ? undefined : row.lines.length === 1 ? `Each round its own numbers: ${row.name}` : `Every round the same: ${row.name}`"
              @click="!fixed && row.canSwitch && (row.lines.length === 1 ? emit('split', entry) : emit('merge', row.entries))"
              >{{ round }}</component
            >
            <div class="grid flex-1 gap-1.5" :style="{ gridTemplateColumns: `repeat(${row.grid}, minmax(0, 1fr))` }" role="group" :aria-label="`Numbers of ${entry.raw_text}`">
              <div v-for="{ key: column, label } in row.columns" :key="column" class="flex h-9 items-stretch rounded-xl bg-page text-center">
                <!-- Taller than they look, for the finger. -->
                <button v-if="!fixed && 'by' in COLUMNS[column]" type="button" class="press -my-1 w-8 shrink-0 text-xl disabled:opacity-30" :disabled="disabled || !canStep(entry, column, -1)" :aria-label="`${COLUMNS[column].name} down: ${entry.raw_text}`" @click="stepBy(entry, column, -1)">−</button>
                <!-- A tap on the number opens the form, for one that is many steps away. -->
                <component :is="fixed ? 'p' : 'button'" :type="fixed ? undefined : 'button'" class="min-w-0 flex-1 self-center truncate leading-9 font-semibold" :disabled="fixed ? undefined : disabled" :aria-label="fixed ? undefined : `Type ${COLUMNS[column].name.toLowerCase()} of ${entry.raw_text}`" @click="!fixed && emit('edit', entry)">{{ (entry.exercise && textOf(entry.exercise, column, label)) ?? '–' }}<span class="sr-only"> {{ label }}</span></component>
                <button v-if="!fixed && 'by' in COLUMNS[column]" type="button" class="press -my-1 w-8 shrink-0 text-xl disabled:opacity-30" :disabled="disabled || !canStep(entry, column, 1)" :aria-label="`${COLUMNS[column].name} up: ${entry.raw_text}`" @click="stepBy(entry, column, 1)">+</button>
              </div>
            </div>
          </div>
          <p v-if="note" class="log-text mt-1 text-sm text-muted">{{ note }}</p>
          <slot v-if="editorFor === entry.id" name="editor" />
        </div>
        <button v-if="!fixed && !row.circuit && row.columns.length > 0" type="button" class="pill-button mt-1.5" :disabled="disabled" :aria-label="`Add a set of ${row.name}`" @click="emit('more', row.entries.at(-1)!)">+ Add set</button>
      </div>
    </li>
  </ul>
</template>
