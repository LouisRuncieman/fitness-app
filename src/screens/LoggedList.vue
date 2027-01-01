<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { asOne, linesOf, nextValue, roundsOf, type Lines, type Place } from '../log/circuit'
import { formatLoad, tidyRpe } from '../log/exercise'
import { exerciseOf } from '../log/history'
import type { LogEntry } from '../log/log'
import { isOwnWeight } from '../progress/lifts'
import { moved, useReorder } from '../reorder'
import settings from '../settings.json'
import LineIcon from './LineIcon.vue'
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

const STEPS = [
  { key: 'sets', label: 'sets', name: 'Sets', by: 1 },
  { key: 'reps', label: 'reps', name: 'Reps', by: 1 },
  { key: 'weight', label: 'kg', name: 'Weight', by: settings.logging.weightStep },
] as const
type Key = (typeof STEPS)[number]['key']

const fixed = computed(() => props.locked || props.editing)

/** A circuit has one RPE, which each of its exercises keeps. Older ones were rated one by one. */
function rpeOf(entries: LogEntry[]): string | undefined {
  const found = entries.flatMap((entry) => exerciseOf(entry)?.rpe ?? [])
  if (new Set(found).size < 2) return found[0]
  const numbers = found.map((rpe) => parseFloat(rpe.replace(',', '.'))).filter((rpe) => !Number.isNaN(rpe))
  return tidyRpe(numbers.reduce((sum, rpe) => sum + rpe, 0) / numbers.length)
}

function lineOf(entry: LogEntry, lines: Lines, rounds: number | undefined, rpe: string | undefined) {
  const { exercise } = entry
  const { time, distance } = exercise ?? {}
  // Rowing 45 cal or a plank has no sets to step. In a circuit, its sets are only the rounds.
  const isLifted = !!exercise && !!((!rounds && exercise.sets) || exercise.reps || exercise.weight || !(time || distance))
  const sets = Number(exercise?.sets ?? rounds)
  // The circuit says how many rounds, and only a line that differs says so itself.
  const isByRound = !!rounds && lines.length > 1 && lines.every((line) => Number(line.exercise?.sets ?? 1) === 1)
  const isRounds = !!rounds && (isByRound || (lines.length === 1 && sets === rounds))
  const own = exercise?.rpe && exercise.rpe !== rpe ? `RPE ${exercise.rpe}` : ''
  return {
    entry,
    isLifted,
    /** Done the same every round. */
    times: isRounds && !isByRound && rounds > 1 ? rounds : undefined,
    round: isByRound ? lines.indexOf(entry) + 1 : undefined,
    steps: isLifted ? STEPS.filter(({ key }) => key !== 'sets' || !isRounds) : [],
    plain: isLifted ? [] : [time && formatLoad({ name: '', time }), distance].filter(Boolean),
    note: [!isLifted && rounds && !isRounds && `${sets} sets`, isLifted && formatLoad({ name: '', time, distance }), own, exercise?.notes].filter(Boolean).join(' · '),
  }
}

function unitOf({ exercise }: LogEntry, field: Key, label: string) {
  if (field === 'sets') return exercise!.sets === '1' ? 'set' : label
  if (field === 'reps') return label
  return /[a-z]/i.test(exercise!.weight ?? '') ? 'weight' : isOwnWeight(exercise!.name) ? '+ kg' : label
}

const cards = computed(() =>
  linesOf(props.entries).map((lines) => {
    const { circuit, exercise, raw_text } = lines[0]!
    const members = circuit ? props.entries.filter((entry) => entry.circuit === circuit) : []
    const rounds = circuit ? roundsOf(members) : undefined
    const rpe = rpeOf(circuit ? members : lines)
    return { kind: 'card' as const, key: lines[0]!.id, lines: lines.map((entry) => lineOf(entry, lines, rounds, rpe)), entries: lines, name: exercise?.name ?? raw_text, circuit, rpe, isSame: !!asOne(lines) }
  }),
)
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
const rows = computed(() => {
  const all = cards.value
  return all.flatMap((card, index): Row[] => {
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
})
const placesIn = (list: Row[]): Place[] => {
  let circuit: string | undefined
  return list.flatMap((row) => {
    if (row.kind === 'card') return { lines: row.entries, ...(circuit && { circuit }) }
    circuit = row.kind === 'head' ? row.circuit : undefined
    return []
  })
}
/** Starts a circuit with one exercise, to drag others into, or ends the whole circuit. */
const toggle = (circuit: string, own?: Lines) =>
  void props.place(cards.value.map((card) => ({ lines: card.entries, ...(own === card.entries ? { circuit } : card.circuit && card.circuit !== circuit && { circuit: card.circuit }) })))

const list = ref<HTMLElement>()
const { start, onTouchMove, cancel, onKey, dragged, target, styleOf } = useReorder(list, (from, to) => props.place(placesIn(moved(rows.value, from, to))))
watch(() => props.entries.map(({ id, circuit }) => `${id} ${circuit}`).join(), cancel)
/** Whether an exercise stands in a circuit, or would if it were let go now. */
const isInside = (row: Card, index: number) =>
  dragged.value === index && target.value !== undefined ? !!placesIn(moved(rows.value, index, target.value)).find(({ lines }) => lines === row.entries)?.circuit : !!row.circuit
const newCircuit = () => crypto.randomUUID()
/** The last set goes with its line, after asking. */
const step = (entry: LogEntry, key: Key, by: number) => (key === 'sets' && by < 0 && entry.exercise?.sets === '1' ? emit('remove', entry) : emit('step', entry, key, by))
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
          <button v-if="!fixed" type="button" class="press -my-1 min-h-11 w-8 text-xl disabled:opacity-30" aria-label="Rounds down" :disabled="disabled || row.rounds === 1" @click="emit('rounds', row.circuit, -1)">−</button>
          <span class="text-muted">{{ row.rounds }} {{ row.rounds === 1 ? 'round' : 'rounds' }}</span>
          <button v-if="!fixed" type="button" class="press -my-1 min-h-11 w-8 text-xl disabled:opacity-30" aria-label="Rounds up" :disabled="disabled" @click="emit('rounds', row.circuit, 1)">+</button>
          <RpeStepper class="ml-auto" :rpe="row.rpe" of="the circuit" :locked="fixed" :disabled="disabled" @step="emit('rpe', row.members, $event)" @clear="emit('rpe', row.members, undefined)" />
          <button v-if="!fixed" type="button" class="icon-button -mr-2 shrink-0 text-ink" aria-label="End the circuit" :disabled="disabled" @click="toggle(row.circuit)"><LineIcon name="circuit" /></button>
        </div>
      </div>

      <!-- Where the line stops, so that the next circuit is another one. -->
      <div v-else-if="row.kind === 'end'" class="min-h-3">
        <p v-if="row.isAlone && !fixed" class="in-circuit pt-2 text-sm text-muted">Drag exercises in here.</p>
      </div>

      <div v-else :class="[rows[index - 1]?.kind === 'head' ? 'pt-0.5' : 'pt-3', { 'in-circuit': isInside(row, index) }]">
        <div class="flex min-h-9 items-center gap-1">
          <component :is="fixed ? 'p' : 'button'" :type="fixed ? undefined : 'button'" class="min-w-0 flex-1 text-left leading-tight font-semibold wrap-anywhere" :class="{ 'min-h-9': !fixed }" :disabled="fixed ? undefined : disabled" :aria-label="fixed ? undefined : `Edit ${row.entries[0]!.raw_text}`" @click="!fixed && emit('edit', row.entries[0]!)">{{ row.name }}</component>
          <template v-if="!row.circuit">
            <RpeStepper :rpe="row.rpe" :of="row.name" :locked="fixed" :disabled="disabled" @step="emit('rpe', row.entries, $event)" @clear="emit('rpe', row.entries, undefined)" />
            <button v-if="!fixed" type="button" class="icon-button shrink-0" :disabled="disabled" :aria-label="`Start a circuit with ${row.name}`" @click="toggle(newCircuit(), row.entries)"><LineIcon name="circuit" /></button>
          </template>
          <button
            v-if="!fixed && cards.length > 1"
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

        <div v-for="{ entry, times, round, steps, plain, note } in row.lines" :key="entry.id" :data-text="entry.raw_text">
          <div class="mt-1 flex items-center gap-1.5">
            <!-- "×3" is the same every round. A tap gives each round its own line, and back while they are still alike. -->
            <component
              :is="!fixed && steps.length > 0 && (times || row.isSame) ? 'button' : 'span'"
              v-if="times || round"
              class="grid h-11 w-6 shrink-0 place-items-center text-sm font-semibold text-muted"
              :class="{ 'underline decoration-dotted underline-offset-4': !fixed && steps.length > 0 && (times || row.isSame) }"
              :aria-label="fixed ? undefined : times ? `Each round its own numbers: ${row.name}` : `Every round the same: ${row.name}`"
              @click="!fixed && steps.length > 0 && (times ? emit('split', entry) : row.isSame && emit('merge', row.entries))"
              >{{ times ? `×${times}` : `R${round}` }}</component
            >
            <div class="grid flex-1 gap-1.5" :class="steps.length === 2 ? 'grid-cols-2' : 'grid-cols-3'" role="group" :aria-label="`Numbers of ${entry.raw_text}`">
              <component :is="fixed ? 'p' : 'button'" v-for="text in plain" :key="text" :type="fixed ? undefined : 'button'" class="grid h-11 place-items-center rounded-xl bg-page px-2 text-center leading-none font-semibold" :disabled="fixed ? undefined : disabled" :aria-label="fixed ? undefined : `Change ${text} of ${entry.raw_text}`" @click="!fixed && emit('edit', entry)">{{ text }}</component>
              <template v-for="{ key: field, label, name: spoken, by } in steps" :key="field">
                <div v-if="!fixed || entry.exercise![field]" class="flex h-11 items-stretch rounded-xl bg-page text-center">
                  <button v-if="!fixed" type="button" class="press w-8 shrink-0 text-xl disabled:opacity-30" :disabled="disabled || nextValue(entry.exercise![field], -by) === undefined" :aria-label="`${spoken} down: ${entry.raw_text}`" @click="step(entry, field, -by)">−</button>
                  <!-- A tap on the number opens the form, for one that is many steps away. -->
                  <component :is="fixed ? 'p' : 'button'" :type="fixed ? undefined : 'button'" class="min-w-0 flex-1 self-center leading-none" :disabled="fixed ? undefined : disabled" :aria-label="fixed ? undefined : `Type ${spoken.toLowerCase()} of ${entry.raw_text}`" @click="!fixed && emit('edit', entry)">
                    <span class="block truncate font-semibold">{{ entry.exercise![field] ?? '–' }}</span>
                    <span class="block text-xs text-muted">{{ unitOf(entry, field, label) }}</span>
                  </component>
                  <button v-if="!fixed" type="button" class="press w-8 shrink-0 text-xl disabled:opacity-30" :disabled="disabled || nextValue(entry.exercise![field], by) === undefined" :aria-label="`${spoken} up: ${entry.raw_text}`" @click="step(entry, field, by)">+</button>
                </div>
              </template>
            </div>
          </div>
          <p v-if="note" class="log-text mt-1 text-sm text-muted">{{ note }}</p>
          <slot v-if="editorFor === entry.id" name="editor" />
        </div>
        <button v-if="!fixed && !row.circuit && row.lines.at(-1)!.isLifted" type="button" class="pill-button mt-1.5" :disabled="disabled" :aria-label="`Add a set of ${row.name}`" @click="emit('more', row.entries.at(-1)!)">+ Add set</button>
      </div>
    </li>
  </ul>
</template>
