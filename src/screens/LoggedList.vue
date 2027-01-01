<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { asOne, linesOf, nextValue, roundsOf, setsShown, type Lines, type Place, type RpeChange } from '../log/circuit'
import { formatLoad, parseExercise, rpeStyle, tidyRpe, type Exercise } from '../log/exercise'
import { exerciseOf, type LastTime } from '../log/history'
import { holdBuzz } from '../haptics'
import type { LogEntry } from '../log/log'
import { measuresOf } from '../log/units'
import { formatShortDate } from '../program/program'
import { isOwnWeight } from '../progress/lifts'
import { moved, useReorder } from '../reorder'
import settings from '../settings.json'
import LineIcon from './LineIcon.vue'
import NameSearch from './NameSearch.vue'
import NoteBox from './NoteBox.vue'
import NumberBox from './NumberBox.vue'

/**
 * The exercises logged on one day. Looked at and edited they are the same, and everything is changed in its
 * place: a tap on a number or name types another, − and + step, and the handle moves the exercise. Dropped on
 * another one it makes a circuit. Held still, it offers a note and the bin.
 */
const props = defineProps<{
  /** With each circuit in one piece. */
  entries: LogEntry[]
  disabled: boolean
  /** Only read. */
  locked: boolean
  /** All there are to choose from. */
  names: string[]
  last: (name: string) => LastTime | undefined
  /** Done once the exercises stand in their new places, or keep the old ones. */
  place: (places: Place[]) => Promise<unknown>
}>()
const emit = defineEmits<{
  set: [entry: LogEntry, key: Column, value: string]
  step: [entry: LogEntry, key: Key, by: number]
  note: [entry: LogEntry, text: string]
  rename: [lines: Lines, name: string]
  remove: [lines: Lines]
  more: [entry: LogEntry]
  /** A line for each round, or one line again. */
  split: [entry: LogEntry]
  merge: [lines: Lines]
  rounds: [circuit: string, by: number]
  /** Of one line, or of a whole circuit. */
  rpe: [entries: LogEntry[], change: RpeChange]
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

const fixed = computed(() => props.locked)

/** A circuit has one RPE, which each of its exercises keeps. Older ones were rated one by one. */
const rpeOf = (entries: LogEntry[]) => rpeIn(entries.flatMap((entry) => exerciseOf(entry) ?? []))
function rpeIn(exercises: Exercise[]): string | undefined {
  const found = exercises.flatMap(({ rpe }) => rpe ?? [])
  if (new Set(found).size < 2) return found[0]
  const numbers = found.map((rpe) => parseFloat(rpe.replace(',', '.'))).filter((rpe) => !Number.isNaN(rpe))
  return tidyRpe(numbers.reduce((sum, rpe) => sum + rpe, 0) / numbers.length)
}

const MEASURES = ['reps', 'weight', 'distance', 'time'] as const
type Measure = (typeof MEASURES)[number]
/** Columns that were asked for, or typed in. They stay while editing, also when their number is cleared. By entry id. */
const kept = ref<Record<string, Measure[]>>({})
const keep = (id: string, key: Measure) => (kept.value = { ...kept.value, [id]: [...(kept.value[id] ?? []), key] })

/** The numbers of an exercise, one column for each kind, so that what they are is said once. */
function columnsOf(lines: Lines, exercises: Exercise[], isInRounds: boolean, isOdd: boolean): { key: Column; label: string }[] {
  const has = (key: Column) => exercises.some((exercise) => exercise[key])
  const isWanted = (key: Measure) => has(key) || (!fixed.value && lines.some(({ id }) => kept.value[id]?.includes(key)))
  const { planned } = lines[0]!
  const plan = planned ? parseExercise(planned) : undefined
  const usual = measuresOf(exercises[0]!.name)
  // Without any number yet, the plan says what it is measured in, or else the name.
  const wanted = [MEASURES.filter(isWanted), MEASURES.filter((key) => plan?.[key]), usual].find((keys) => keys.length > 0)!
  const isUsual = wanted.some((key) => usual.includes(key))
  const isShown = (key: Measure) => {
    if (wanted.includes(key) || (!fixed.value && plan?.[key]) || (isUsual && usual.includes(key))) return true
    // A lift has reps and a weight, and what goes far also takes time.
    if (key === 'weight') return wanted.includes('reps') && usual.includes('weight')
    // A plank with only a weight still has to say how long.
    if (usual.includes('time') && !usual.includes('distance') && wanted.join() === 'weight') return key === 'time'
    if (key === 'reps') return !isUsual && wanted.includes('weight') && wanted.length === 1
    return key === 'time' && wanted.length === 1 && wanted[0] === 'distance' && !usual.includes('weight')
  }
  // Three times 500 m is mostly three rows.
  const isGo = wanted.includes('distance') && !wanted.includes('reps') && !wanted.includes('weight')
  const showsSets = !isInRounds && (!isGo || isOdd || exercises.some(({ sets }) => sets && sets !== '1'))
  const keys: Column[] = [...(showsSets ? (['sets'] as const) : []), ...MEASURES.filter(isShown)]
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
  const { circuit, raw_text } = lines[0]!
  // The oldest entries are only words, which say their numbers too.
  const exercise = exerciseOf(lines[0]!)
  const members = circuit ? props.entries.filter((entry) => entry.circuit === circuit) : []
  const rounds = circuit ? roundsOf(members) : undefined
  const rpe = circuit ? rpeOf(members) : undefined
  // The circuit says how many rounds, and only an exercise that differs says so itself.
  const isByRound = !!rounds && lines.length > 1 && lines.every((line) => Number(exerciseOf(line)?.sets ?? 1) === 1)
  const isInRounds = !!rounds && (isByRound || (lines.length === 1 && Number(exercise?.sets ?? rounds) === rounds))
  const exercises = lines.flatMap((line) => exerciseOf(line) ?? [])
  const columns = exercises.length > 0 ? columnsOf(lines, exercises, isInRounds, !!rounds && !isInRounds) : []
  return {
    kind: 'card' as const,
    key: lines[0]!.id,
    entries: lines,
    name: exercise?.name ?? raw_text,
    circuit,
    rpe,
    columns,
    /** They stand below each other from card to card, with the RPE always last. A circuit has one RPE, at its top. */
    grid: rounds ? `repeat(${Math.max(columns.length, 2)}, minmax(0, 1fr))` : [...[0, 1, 2].map((index) => widthOf(columns[index]?.key ?? (index === 2 ? 'weight' : 'reps'))), ...columns.slice(3).map(({ key }) => widthOf(key)), widthOf('reps')].join(' '),
    isNarrow: !rounds,
    hasSteps: columns.length < 4,
    /** Whether each round can have its own line, or the lines be one again. */
    canSwitch: !!exercise && (!isByRound || !!asOne(lines)),
    /** Nothing says how much yet, so it can still be measured in something else. */
    others: fixed.value || !exercise || exercises.some((did) => MEASURES.some((key) => did[key])) ? [] : (['reps', 'time', 'distance'] as const).filter((key) => !columns.some((column) => column.key === key)),
    /** What was planned and what was done last time, to go by while filling it in. */
    hints: fixed.value || !exercise ? [] : hintsOf(lines[0]!, exercise),
    lines: lines.map((entry, index) => {
      const did = exerciseOf(entry)
      const own = circuit && did?.rpe && did.rpe !== rpe ? `RPE ${did.rpe}` : ''
      return {
        entry,
        exercise: did,
        /** "×3" is the same every round. */
        round: isByRound ? `R${index + 1}` : isInRounds && rounds! > 1 ? `×${rounds}` : undefined,
        more: own,
        notes: did?.notes,
      }
    }),
  }
}

/** A weight has the longest numbers. */
const widthOf = (key: Column) => `minmax(0, ${key === 'weight' ? 1.35 : 1}fr)`

function hintsOf({ planned, raw_text }: LogEntry, { name }: Exercise): string[] {
  const before = props.last(name)
  // One RPE for all of it is said once.
  const isOne = new Set(before?.exercises.map((did) => did.rpe)).size < 2
  const loads = before?.exercises.map((did) => [formatLoad(did), !isOne && did.rpe && `RPE ${did.rpe}`].filter(Boolean).join(' ')).filter(Boolean).join(', ')
  const rpe = isOne && before?.exercises[0]?.rpe
  const notes = [...new Set(before?.exercises.flatMap(({ notes: note }) => note ?? []))].join(' · ')
  return [
    ...(planned && planned !== raw_text ? [`Plan: ${planned.startsWith(`${name} `) ? planned.slice(name.length + 1) : planned}`] : []),
    ...(before && (loads || rpe || notes) ? [`${formatShortDate(before.date)}: ${[loads, rpe && `RPE ${rpe}`, notes && `“${notes}”`].filter(Boolean).join(' · ')}`] : []),
  ]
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
}
type Row = Card | (Edge & { kind: 'head' }) | (Edge & { kind: 'end' })
const rows = computed((): Row[] => {
  const all = cards.value
  return all.flatMap((card, index): Row[] => {
    const { circuit, rpe } = card
    if (!circuit) return [card]
    const members = props.entries.filter((entry) => entry.circuit === circuit)
    const edge = { circuit, members, rounds: roundsOf(members), ...(rpe && { rpe }) }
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
/** Dropped on another one, the two make a circuit. */
function join(from: number, onto: number) {
  const circuit = crypto.randomUUID()
  const [card, other] = [rows.value[from] as Card, rows.value[onto] as Card]
  const places = placesIn(rows.value.filter((row) => row !== card))
  return props.place(places.flatMap((place) => (place.lines === other.entries ? [{ lines: place.lines, circuit }, { lines: card.entries, circuit }] : place)))
}
/** One in a circuit takes others in by standing beside them. */
const canJoin = (from: number, index: number) => {
  const [row, other] = [rows.value[from], rows.value[index]]
  return row?.kind === 'card' && other?.kind === 'card' && !other.circuit
}

const list = ref<HTMLElement>()
/** What is open: the small card of an exercise or a line, its note, or its name. By entry id. */
const open = ref<{ what: 'menu' | 'line' | 'note' | 'name'; id: string }>()
const isOpen = (what: 'menu' | 'line' | 'note' | 'name', id: string) => open.value?.what === what && open.value.id === id
const close = () => (open.value = undefined)
const { start, onTouchMove, cancel, onKey, dragged, target, onto, styleOf } = useReorder(list, (from, to, other) => (other === undefined ? props.place(placesIn(moved(rows.value, from, to))) : join(from, other)), {
  canJoin,
  lift: (index) => (open.value = { what: 'menu', id: rows.value[index]!.key }),
  move: () => {
    close()
    // Letting go is not a tap on the handle.
    isHeld = true
  },
})
watch(() => rows.value.map(({ key }) => key).join(), cancel)
watch(fixed, close)
/** Whether an exercise stands in a circuit, or would if it were let go now. */
const isInside = (row: Card, index: number) => {
  if (onto.value !== undefined && (index === onto.value || index === dragged.value)) return true
  return dragged.value === index && target.value !== undefined && target.value !== index ? !!placesIn(moved(rows.value, index, target.value)).find(({ lines }) => lines === row.entries)?.circuit : !!row.circuit
}
function grab(event: PointerEvent, index: number) {
  // A finger only takes the focus when it lets go. What was being typed is saved now, before the list is measured.
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  start(event, index)
}
/** The arrow to the right does what dropping it on the one above does. */
function onHandleKey(event: KeyboardEvent, index: number) {
  if (event.key !== 'ArrowRight') return onKey(event, index, rows.value.length)
  if (canJoin(index, index - 1)) void join(index, index - 1)
}

// A line held still offers the bin, as the handle does for the whole exercise.
let hold: ReturnType<typeof setTimeout> | undefined
let heldAt = { x: 0, y: 0 }
/** The exercise whose menu the press of this tap has just closed. */
let closed: string | undefined
const stopHold = () => clearTimeout(hold)
function startHold(event: PointerEvent, id: string) {
  if (fixed.value || (event.target as HTMLElement).matches('input')) return
  heldAt = { x: event.clientX, y: event.clientY }
  stopHold()
  hold = setTimeout(() => {
    holdBuzz()
    open.value = { what: 'line', id }
    // Letting go is not a tap on what is under the finger.
    isHeld = true
  }, HOLD_LINE_MS)
}
const moveHold = (event: PointerEvent) => Math.hypot(event.clientX - heldAt.x, event.clientY - heldAt.y) > 10 && stopHold()
const HOLD_LINE_MS = 450
let isHeld = false

// What is below moves up under the finger, which may tap once more.
const SETTLE_MS = 600
let lastGone = -Infinity
function remove(lines: Lines) {
  lastGone = performance.now()
  close()
  emit('remove', lines)
}
watch(
  () => props.entries.length,
  (now, before) => {
    // Brought back.
    if (now > before) lastGone = -Infinity
  },
)
const onTap = (event: Event) => {
  if (isHeld || performance.now() - lastGone < SETTLE_MS) event.stopPropagation()
  isHeld = false
}
const onPress = (event: Event) => {
  isHeld = false
  closed = open.value?.what === 'menu' ? open.value.id : undefined
  const isMenu = open.value?.what === 'menu' || open.value?.what === 'line'
  if (isMenu && !(event.target as HTMLElement).closest('[role=menu]')) close()
}
// Not with @click.capture: Vue then takes a button drawn in the same millisecond for one that came after the tap.
onMounted(() => {
  list.value!.addEventListener('click', onTap, true)
  document.addEventListener('pointerdown', onPress, true)
})
onUnmounted(() => {
  stopHold()
  document.removeEventListener('pointerdown', onPress, true)
})

/** A tap on the handle opens its menu, and another closes it. Without a finger, as from a keyboard, there was no press before it. */
function tapHandle(event: MouseEvent, id: string) {
  if (event.detail === 0 && isOpen('menu', id)) return close()
  if (closed !== id) open.value = { what: 'menu', id }
  closed = undefined
}
const canStepRpe = (rpe: string | undefined, by: 1 | -1) => (by > 0 ? !rpe || parseFloat(rpe) < 10 : !!rpe && parseFloat(rpe) > 1)
function clearRpe(entries: LogEntry[]) {
  // A second tap would land on what is under the small card.
  lastGone = performance.now()
  close()
  emit('rpe', entries, { to: '' })
}

const writeNote = (id: string) => (open.value = { what: 'note', id })
function rename(lines: Lines, name: string) {
  close()
  if (name !== exerciseOf(lines[0]!)?.name) emit('rename', lines, name)
}

function setNumber(entry: LogEntry, key: Column, value: string) {
  if (key !== 'sets') keep(entry.id, key)
  emit('set', entry, key, value)
}

/** More above an exercise than inside one, so that it is clear whose rows they are. A circuit holds its own together. */
function gapOf(index: number) {
  const [before, row] = [rows.value[index - 1], rows.value[index]!]
  if (before?.kind === 'head') return 'pt-0.5'
  if (!before || (row.kind === 'card' && row.circuit)) return 'pt-3'
  return before.kind === 'end' ? 'pt-4' : 'pt-7'
}
const sizeOf = (key: Column) => { const column = COLUMNS[key]; return 'by' in column ? column.by : 0 }
const canStep = (exercise: Exercise, key: Column, sign: 1 | -1) => sizeOf(key) > 0 && nextValue(key as Key, valueOf(exercise, key), sign * sizeOf(key)) !== undefined
</script>

<template>
  <ul ref="list" aria-label="Logged">
    <li
      v-for="(row, index) in rows"
      :key="row.key"
      class="relative bg-card"
      :class="{ 'z-10': open && row.kind === 'card' && row.entries.some(({ id }) => id === open!.id), 'is-dragged': dragged === index, 'transition-transform duration-150': dragged !== undefined && dragged !== index }"
      :style="styleOf(index)"
    >
      <div v-if="row.kind === 'head'" :class="gapOf(index)">
        <div class="in-circuit relative flex min-h-9 items-center gap-1 text-sm font-semibold" role="group" aria-label="Circuit" @pointerdown="row.rpe && startHold($event, row.key)" @pointermove="moveHold" @pointerup="stopHold" @pointercancel="stopHold" @contextmenu="!fixed && $event.preventDefault()">
          <span class="mr-1">Circuit</span>
          <button v-if="!fixed" type="button" class="step press min-h-11 w-7" aria-label="Rounds down" :disabled="disabled || row.rounds === 1" @click="emit('rounds', row.circuit, -1)">−</button>
          <span class="whitespace-nowrap text-muted">{{ row.rounds }} {{ row.rounds === 1 ? 'round' : 'rounds' }}</span>
          <button v-if="!fixed" type="button" class="step press min-h-11 w-7" aria-label="Rounds up" :disabled="disabled" @click="emit('rounds', row.circuit, 1)">+</button>
          <span v-if="fixed && row.rpe" class="rpe ml-auto shrink-0 rounded-xl px-2.5 py-1 leading-tight" :style="rpeStyle(row.rpe)">RPE {{ row.rpe }}</span>
          <template v-else-if="!fixed">
            <span class="mr-1 ml-auto text-xs font-normal text-muted" aria-hidden="true">RPE</span>
            <NumberBox class="w-17 text-base" kind="rpe" :value="row.rpe" :text="row.rpe" label="RPE" of="the circuit" exercise="" steps narrow :can-down="canStepRpe(row.rpe, -1)" :can-up="canStepRpe(row.rpe, 1)" :fixed="false" :disabled="disabled" @step="emit('rpe', row.members, { by: $event })" @set="emit('rpe', row.members, { to: $event })" />
          </template>
          <div v-if="isOpen('line', row.key)" class="pop-card right-0" role="menu">
            <button type="button" role="menuitem" class="press min-h-11 px-2 text-sm font-semibold whitespace-nowrap" :disabled="disabled" aria-label="Take away the RPE of the circuit" @click="clearRpe(row.members)">No RPE</button>
          </div>
        </div>
      </div>

      <!-- Where the line stops, so that the next circuit is another one. -->
      <div v-else-if="row.kind === 'end'" class="min-h-3" />

      <div v-else :class="[gapOf(index), { 'in-circuit': isInside(row, index) }]">
        <NameSearch v-if="isOpen('name', row.key)" :names="names" :from="row.name" :disabled="disabled" @pick="rename(row.entries, $event)" @cancel="close" />
        <div v-else class="relative flex min-h-9 items-center gap-1">
          <component :is="fixed ? 'p' : 'button'" :type="fixed ? undefined : 'button'" class="min-w-0 flex-1 text-left leading-tight font-semibold wrap-anywhere" :class="{ 'min-h-9': !fixed }" :disabled="fixed ? undefined : disabled" :aria-label="fixed ? undefined : `Change ${row.name} into another exercise`" @click="!fixed && (open = { what: 'name', id: row.key })">{{ row.name }}</component>
          <button
            v-if="!fixed"
            type="button"
            class="-my-1 -mr-2 grid h-11 w-9 shrink-0 cursor-grab touch-pan-y place-items-center select-none text-muted"
            :disabled="disabled"
            :aria-label="`Move ${row.entries[0]!.raw_text}: hold and drag, or use the arrow keys. Tap for a note or to delete`"
            aria-haspopup="menu"
            @pointerdown="grab($event, index)"
            @touchmove="onTouchMove"
            @keydown="onHandleKey($event, index)"
            @click="tapHandle($event, row.key)"
            @contextmenu.prevent
          >
            <svg class="size-5 stroke-current stroke-[2.6]" stroke-linecap="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14M5 15h14" /></svg>
          </button>
          <div v-if="isOpen('menu', row.key)" class="pop-card right-8" role="menu">
            <button type="button" role="menuitem" class="icon-button" :disabled="disabled" :aria-label="`Write a note on ${row.name}`" @click="writeNote((row.lines.find(({ notes }) => notes) ?? row.lines[0]!).entry.id)"><LineIcon name="note" /></button>
            <button type="button" role="menuitem" class="icon-button" :disabled="disabled" :aria-label="`Delete ${row.name}`" @click="remove(row.entries)"><LineIcon name="bin" /></button>
          </div>
        </div>
        <p v-for="hint in row.hints" :key="hint" class="log-text text-sm leading-snug text-muted">{{ hint }}</p>

        <!-- What the numbers are, once. -->
        <div v-if="row.columns.length > 0 || (!row.circuit && row.lines.some(({ exercise }) => exercise?.rpe))" class="mt-1 flex gap-1.5 text-center text-xs text-muted" aria-hidden="true">
          <span v-if="row.lines[0]!.round" class="w-6 shrink-0" />
          <div class="grid flex-1 gap-1.5" :style="{ gridTemplateColumns: row.grid }">
            <span v-for="{ key, label } in row.columns" :key="key">{{ label }}</span>
            <span v-if="!row.circuit" class="col-[-2/-1]">RPE</span>
          </div>
        </div>
        <div v-for="{ entry, exercise, round, more, notes } in row.lines" :key="entry.id" :data-id="entry.id" :data-text="entry.raw_text">
          <div v-if="row.columns.length > 0 || round || (!row.circuit && exercise?.rpe)" class="relative mt-1 flex items-center gap-1.5" @pointerdown="startHold($event, entry.id)" @pointermove="moveHold" @pointerup="stopHold" @pointercancel="stopHold" @contextmenu="!fixed && $event.preventDefault()">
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
            <div class="grid flex-1 gap-1.5" :style="{ gridTemplateColumns: row.grid }" role="group" :aria-label="`Numbers of ${entry.raw_text}`">
              <NumberBox
                v-for="{ key: column, label } in row.columns"
                :key="column"
                :kind="column"
                :value="exercise?.[column]"
                :text="exercise && textOf(exercise, column, label)"
                :label="label"
                :of="entry.raw_text"
                :exercise="row.name"
                :steps="sizeOf(column) > 0 && row.hasSteps"
                :narrow="row.isNarrow"
                :can-down="!!exercise && canStep(exercise, column, -1)"
                :can-up="!!exercise && canStep(exercise, column, 1)"
                :fixed="fixed"
                :disabled="disabled"
                @step="emit('step', entry, column as Key, $event * sizeOf(column))"
                @set="setNumber(entry, column, $event)"
              />
              <NumberBox v-if="!row.circuit" class="col-[-2/-1]" kind="rpe" :value="exercise?.rpe" :text="exercise?.rpe" label="RPE" :of="entry.raw_text" :exercise="row.name" :steps="row.hasSteps" narrow :can-down="canStepRpe(exercise?.rpe, -1)" :can-up="canStepRpe(exercise?.rpe, 1)" :fixed="fixed" :disabled="disabled" @step="emit('rpe', [entry], { by: $event })" @set="emit('rpe', [entry], { to: $event })" />
            </div>
            <div v-if="isOpen('line', entry.id)" class="pop-card right-0" role="menu">
              <button v-if="!row.circuit && exercise?.rpe" type="button" role="menuitem" class="press min-h-11 px-2 text-sm font-semibold whitespace-nowrap" :disabled="disabled" :aria-label="`Take away the RPE of ${entry.raw_text}`" @click="clearRpe([entry])">No RPE</button>
              <button type="button" role="menuitem" class="icon-button" :disabled="disabled" :aria-label="`Delete the line ${entry.raw_text}`" @click="remove([entry])"><LineIcon name="bin" /></button>
            </div>
          </div>
          <p v-if="more" class="log-text mt-1 text-sm text-muted">{{ more }}</p>
          <NoteBox v-if="isOpen('note', entry.id)" :text="notes ?? ''" :label="`Note on ${row.name}`" @save="emit('note', entry, $event)" @close="isOpen('note', entry.id) && close()" />
          <component :is="fixed ? 'p' : 'button'" v-else-if="notes" :type="fixed ? undefined : 'button'" class="log-text mt-1 block text-left text-sm text-muted" :class="{ 'min-h-9': !fixed }" :aria-label="fixed ? undefined : `Change the note on ${row.name}: ${notes}`" @click="!fixed && writeNote(entry.id)">{{ notes }}</component>
        </div>
        <div v-if="row.others.length > 0" class="mt-1.5 flex flex-wrap gap-2">
          <button v-for="key in row.others" :key="key" type="button" class="pill-button" :disabled="disabled" :aria-label="`Measure ${row.name} in ${key}`" @click="kept = { ...kept, [row.key]: [key] }">{{ COLUMNS[key].name }}</button>
        </div>
        <button v-else-if="!fixed && !row.circuit && row.columns.length > 0" type="button" class="pill-button mt-1.5" :disabled="disabled" :aria-label="`Add a set of ${row.name}`" @click="emit('more', row.entries.at(-1)!)">+ Add set</button>
      </div>
    </li>
  </ul>
</template>
