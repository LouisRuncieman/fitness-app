<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { linesOf, nextValue, roundsOf, type Lines } from '../log/circuit'
import { formatLoad, tidyRpe } from '../log/exercise'
import type { LogEntry } from '../log/log'
import { isOwnWeight } from '../progress/lifts'
import { useReorder } from '../reorder'
import settings from '../settings.json'
import LineIcon from './LineIcon.vue'
import RpePill from './RpePill.vue'
import RpeScale from './RpeScale.vue'

/**
 * The exercises logged on one day. Looked at and edited they are the same: editing only adds a − and +
 * beside each number, and a row of buttons. The exercises of a circuit stand along one line.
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
  /** Done once the list has its new order, or keeps the old one. */
  reorder: (from: number, to: number) => Promise<unknown>
}>()
const emit = defineEmits<{
  edit: [entry: LogEntry]
  remove: [entry: LogEntry]
  step: [entry: LogEntry, key: Key, by: number]
  more: [entry: LogEntry]
  vary: [entry: LogEntry]
  rounds: [circuit: string, by: number]
  rate: [entries: LogEntry[], rpe: number | undefined]
  join: [above: Lines, lines: Lines]
  takeOut: [lines: Lines]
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
  const found = entries.flatMap(({ exercise }) => exercise?.rpe ?? [])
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
    round: isByRound ? lines.indexOf(entry) + 1 : undefined,
    steps: isLifted ? STEPS.filter(({ key }) => key !== 'sets' || !isRounds) : [],
    plain: isLifted ? [] : [time && formatLoad({ name: '', time }), distance].filter(Boolean),
    note: [!isLifted && rounds && !isRounds && `${sets} sets`, isLifted && formatLoad({ name: '', time, distance }), own, exercise?.notes].filter(Boolean).join(' · '),
  }
}

const groups = computed(() => {
  const all = linesOf(props.entries)
  return all.map((lines, index) => {
    const { circuit, exercise, raw_text } = lines[0]!
    const members = circuit ? props.entries.filter((entry) => entry.circuit === circuit) : []
    const rounds = circuit ? roundsOf(members) : undefined
    const rpe = rpeOf(circuit ? members : lines)
    return {
      key: lines[0]!.id,
      lines: lines.map((entry) => lineOf(entry, lines, rounds, rpe)),
      entries: lines,
      name: exercise?.name ?? raw_text,
      circuit,
      members,
      rounds,
      rpe,
      // An average of several is not a rating to take back.
      rated: new Set((circuit ? members : lines).map((entry) => entry.exercise?.rpe)).size === 1 ? rpe : undefined,
      opensCircuit: !!circuit && all[index - 1]?.[0]!.circuit !== circuit,
      above: all[index - 1],
    }
  })
})

/** The card whose scale is open. */
const rating = ref<string>()
const rate = (entries: LogEntry[], rpe: number | undefined) => {
  rating.value = undefined
  emit('rate', entries, rpe)
}

const list = ref<HTMLElement>()
const { start, onTouchMove, cancel, onKey, dragged, styleOf } = useReorder(list, (from, to) => props.reorder(from, to))
watch(() => props.entries.map(({ id }) => id).join(), cancel)
watch(fixed, () => (rating.value = undefined))
</script>

<template>
  <ul ref="list" aria-label="Logged">
    <li
      v-for="({ key, lines, entries: own, name, circuit, members, rounds, rpe, rated, opensCircuit, above }, index) in groups"
      :key="key"
      class="relative bg-card pt-3"
      :class="{ 'is-dragged': dragged === index, 'transition-transform duration-150': dragged !== undefined && dragged !== index }"
      :style="styleOf(index)"
    >
      <!-- One line down the whole circuit, which stops before the next one. -->
      <div :class="{ 'border-l-2 border-ink/40 pl-3': circuit, '-mt-3 pt-3': circuit && !opensCircuit }">
        <template v-if="opensCircuit">
          <div class="mb-2 flex min-h-7 items-center gap-2 text-sm font-semibold" role="group" aria-label="Circuit">
            <span>Circuit</span>
            <span class="flex items-center text-muted">
              <button v-if="!fixed" type="button" class="press -my-2 min-h-11 w-9 text-xl disabled:opacity-30" aria-label="Rounds down" :disabled="disabled || rounds === 1" @click="emit('rounds', circuit!, -1)">−</button>
              {{ rounds }} {{ rounds === 1 ? 'round' : 'rounds' }}
              <button v-if="!fixed" type="button" class="press -my-2 min-h-11 w-9 text-xl disabled:opacity-30" aria-label="Rounds up" :disabled="disabled" @click="emit('rounds', circuit!, 1)">+</button>
            </span>
            <RpePill class="ml-auto" :rpe="rpe" of="the circuit" :locked="fixed" :disabled="disabled" :open="rating === circuit" @open="rating = rating === circuit ? undefined : circuit" />
          </div>
          <RpeScale v-if="rating === circuit" :rpe="rated" of="the circuit" :disabled="disabled" @rate="rate(members, $event)" />
        </template>

        <div class="flex min-h-7 items-center gap-2">
          <p class="min-w-0 flex-1 leading-tight font-semibold wrap-anywhere">{{ name }}</p>
          <RpePill v-if="!circuit" :rpe="rpe" :of="name" :locked="fixed" :disabled="disabled" :open="rating === key" @open="rating = rating === key ? undefined : key" />
          <button
            v-if="!fixed && groups.length > 1"
            type="button"
            class="-my-2 -mr-2 grid h-11 w-9 shrink-0 cursor-grab touch-pan-y place-items-center select-none text-muted"
            :disabled="disabled"
            :aria-label="`Move ${own[0]!.raw_text}: hold and drag, or use the arrow keys`"
            @pointerdown="start($event, index)"
            @touchmove="onTouchMove"
            @keydown="onKey($event, index, groups.length)"
            @contextmenu.prevent
          >
            <svg class="size-5 stroke-current stroke-[2.6]" stroke-linecap="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14M5 15h14" /></svg>
          </button>
        </div>
        <RpeScale v-if="!circuit && rating === key" :rpe="rated" :of="name" :disabled="disabled" @rate="rate(own, $event)" />

        <div v-for="{ entry, isLifted, round, steps, plain, note } in lines" :key="entry.id" :data-text="entry.raw_text">
          <div class="mt-1 flex items-center gap-1.5">
            <span v-if="round" class="w-5 shrink-0 text-xs font-semibold text-muted" :aria-label="`Round ${round}`">R{{ round }}</span>
            <div class="grid flex-1 gap-1.5" :class="steps.length === 2 ? 'grid-cols-2' : 'grid-cols-3'" role="group" :aria-label="`Numbers of ${entry.raw_text}`">
              <component :is="fixed ? 'p' : 'button'" v-for="text in plain" :key="text" :type="fixed ? undefined : 'button'" class="grid h-11 place-items-center rounded-xl bg-page px-2 text-center leading-none font-semibold" :disabled="fixed ? undefined : disabled" :aria-label="fixed ? undefined : `Change ${text} of ${entry.raw_text}`" @click="!fixed && emit('edit', entry)">{{ text }}</component>
              <template v-for="{ key: field, label, name: spoken, by } in steps" :key="field">
                <div v-if="!fixed || entry.exercise![field]" class="flex h-11 items-stretch rounded-xl bg-page text-center">
                  <button v-if="!fixed" type="button" class="press w-8 shrink-0 text-xl disabled:opacity-30" :disabled="disabled || nextValue(entry.exercise![field], -by) === undefined" :aria-label="`${spoken} down: ${entry.raw_text}`" @click="emit('step', entry, field, -by)">−</button>
                  <!-- A tap on the number opens the form, for one that is many steps away. -->
                  <component :is="fixed ? 'p' : 'button'" :type="fixed ? undefined : 'button'" class="min-w-0 flex-1 self-center leading-none" :disabled="fixed ? undefined : disabled" :aria-label="fixed ? undefined : `Type ${spoken.toLowerCase()} of ${entry.raw_text}`" @click="!fixed && emit('edit', entry)">
                    <span class="block truncate font-semibold">{{ entry.exercise![field] ?? '–' }}</span>
                    <span class="block text-xs text-muted">{{ field === 'weight' && /[a-z]/i.test(entry.exercise!.weight ?? '') ? 'weight' : field === 'weight' && isOwnWeight(entry.exercise!.name) ? '+ kg' : field === 'sets' && entry.exercise!.sets === '1' ? 'set' : label }}</span>
                  </component>
                  <button v-if="!fixed" type="button" class="press w-8 shrink-0 text-xl disabled:opacity-30" :disabled="disabled || nextValue(entry.exercise![field], by) === undefined" :aria-label="`${spoken} up: ${entry.raw_text}`" @click="emit('step', entry, field, by)">+</button>
                </div>
              </template>
            </div>
            <button v-if="!fixed && lines.length > 1" type="button" class="icon-button -mr-2 w-8 shrink-0" :disabled="disabled" :aria-label="`Delete ${entry.raw_text}`" @click="emit('remove', entry)"><LineIcon name="cross" /></button>
          </div>
          <p v-if="note" class="log-text mt-1 text-sm text-muted">{{ note }}</p>
          <slot v-if="editorFor === entry.id" name="editor" />
          <template v-else-if="!fixed && entry === own.at(-1)">
            <div class="mt-1 flex flex-wrap items-center gap-2">
              <button v-if="isLifted && !circuit" type="button" class="pill-button" :disabled="disabled" :aria-label="`Add a set of ${name}`" @click="emit('more', entry)">+ Add set</button>
              <button v-if="isLifted && circuit && own.length === 1 && Number(own[0]!.exercise?.sets ?? rounds) > 1" type="button" class="pill-button" :disabled="disabled" :aria-label="`Different each round: ${name}`" @click="emit('vary', entry)">Vary rounds</button>
              <button v-if="circuit" type="button" class="pill-button" :disabled="disabled" :aria-label="`Take ${name} out of the circuit`" @click="emit('takeOut', own)">Take out</button>
              <button v-else-if="above" type="button" class="pill-button" :disabled="disabled" :aria-label="`Make a circuit of ${name} and the one above`" @click="emit('join', above, own)">Circuit with above</button>
              <span class="-mr-2 ml-auto flex">
                <button v-if="lines.length === 1" type="button" class="icon-button" :disabled="disabled" :aria-label="`Edit ${entry.raw_text}`" @click="emit('edit', entry)"><LineIcon name="edit" /></button>
                <button v-if="lines.length === 1" type="button" class="icon-button" :disabled="disabled" :aria-label="`Delete ${entry.raw_text}`" @click="emit('remove', entry)"><LineIcon name="cross" /></button>
              </span>
            </div>
          </template>
        </div>
      </div>
    </li>
  </ul>
</template>
