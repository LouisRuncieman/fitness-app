<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { circuitTitle } from '../log/circuit'
import { exerciseKey, formatFeel, formatLoad, stepped } from '../log/exercise'
import type { LogEntry } from '../log/log'
import { isOwnWeight } from '../progress/lifts'
import { useReorder } from '../reorder'
import settings from '../settings.json'

/**
 * The exercises logged on one day. Several lines of one exercise in a row, such as 2×8 and then 3×4 heavier,
 * stand under one name. Unless `locked`, their numbers are stepped in place, and they can be moved.
 */
const props = defineProps<{
  entries: LogEntry[]
  disabled: boolean
  /** Something is open for editing, here or elsewhere. */
  editing: boolean
  /** The day is over or done, so only read. */
  locked?: boolean
  /** The id of the entry the editor slot belongs to. */
  editorFor?: string
  /** The circuit the form slot belongs to. */
  addingTo?: string
  /** The form is open, so there is nothing to add with. */
  adding?: boolean
  /** Done once the list has its new order, or keeps the old one. */
  reorder: (from: number, to: number) => Promise<unknown>
}>()
const emit = defineEmits<{ edit: [entry: LogEntry]; remove: [entry: LogEntry]; step: [entry: LogEntry, key: Key, by: number]; more: [entry: LogEntry]; add: [circuit: string] }>()

const STEPS = [
  { key: 'sets', label: 'Sets', by: 1 },
  { key: 'reps', label: 'Reps', by: 1 },
  { key: 'weight', label: 'kg', by: settings.logging.weightStep },
] as const
type Key = (typeof STEPS)[number]['key']

const rows = computed(() =>
  props.entries.map((entry, index) => {
    const { exercise, circuit } = entry
    const isSameAs = (other?: LogEntry) => !!exercise && !!other?.exercise && other.circuit === circuit && exerciseKey(other.exercise.name) === exerciseKey(exercise.name)
    // Rowing 45 cal or a plank has no sets to step.
    const isLifted = !!exercise && !!(exercise.sets || exercise.reps || exercise.weight || !(exercise.time || exercise.distance))
    return {
      entry,
      name: exercise?.name ?? entry.raw_text,
      load: exercise ? [formatLoad(exercise), formatFeel(exercise)].filter(Boolean).join(' · ') : '',
      rest: exercise ? [formatLoad({ name: '', time: exercise.time, distance: exercise.distance }), formatFeel(exercise)].filter(Boolean).join(' · ') : '',
      isLifted,
      isFirst: !isSameAs(props.entries[index - 1]),
      isLast: !isSameAs(props.entries[index + 1]),
      opensBox: !!circuit && props.entries[index - 1]?.circuit !== circuit,
      closesBox: !!circuit && props.entries[index + 1]?.circuit !== circuit,
      // Moved apart, a circuit has two boxes, and only the last one is added to.
      endsCircuit: !!circuit && props.entries.map((other) => other.circuit).lastIndexOf(circuit) === index,
    }
  }),
)

const list = ref<HTMLElement>()
const { start, onTouchMove, cancel, onKey, dragged, styleOf } = useReorder(list, (from, to) => props.reorder(from, to))
watch(() => props.entries.map(({ id }) => id).join(), cancel)
</script>

<template>
  <ul ref="list" aria-label="Logged">
    <li
      v-for="({ entry, name, load, rest, isLifted, isFirst, isLast, opensBox, closesBox, endsCircuit }, index) in rows"
      :key="entry.id"
      class="relative bg-card py-2"
      :class="{
        'border-t border-line': isFirst && index > 0 && !entry.circuit,
        // The moves of a circuit stand in one box, set in from the rest.
        'ml-2 border-x-2 border-line px-3': entry.circuit,
        'mt-2 rounded-t-2xl border-t-2': opensBox,
        'mb-2 rounded-b-2xl border-b-2': closesBox,
        'is-dragged': dragged === index,
        'transition-transform duration-150': dragged !== undefined && dragged !== index,
      }"
      :style="styleOf(index)"
      :data-text="entry.raw_text"
    >
      <!-- Over the first of the moves that were done round and round. -->
      <p v-if="opensBox" class="mb-1 text-sm font-semibold text-muted">{{ circuitTitle(entries.filter(({ circuit }) => circuit === entry.circuit)) }}</p>
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0 flex-1">
          <p v-if="isFirst" class="font-display text-lg leading-tight wrap-anywhere">{{ name }}</p>
          <p v-if="locked || !isLifted" class="log-text">{{ load }}</p>
        </div>
        <button
          v-if="!locked && !editing && entries.length > 1"
          type="button"
          class="-my-2 -mr-2 grid size-12 shrink-0 cursor-grab touch-pan-y place-items-center select-none text-muted"
          :disabled="disabled"
          :aria-label="`Move ${entry.raw_text}: hold and drag, or use the arrow keys`"
          @pointerdown="start($event, index)"
          @touchmove="onTouchMove"
          @keydown="onKey($event, index, entries.length)"
          @contextmenu.prevent
        >
          <svg class="size-6 stroke-current stroke-[2.6]" stroke-linecap="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14M5 15h14" /></svg>
        </button>
      </div>
      <slot v-if="editorFor === entry.id" name="editor" />
      <template v-if="!locked && !editing">
        <div v-if="isLifted" class="mt-1 grid grid-cols-3 gap-2" role="group" :aria-label="`Numbers of ${entry.raw_text}`">
          <div v-for="{ key, label, by } in STEPS" :key="key" class="rounded-2xl bg-page text-center">
            <p class="pt-1 font-semibold">{{ entry.exercise![key] ?? '–' }} <span class="text-xs text-muted">{{ key === 'sets' && entry.circuit ? 'Rounds' : key === 'weight' && isOwnWeight(entry.exercise!.name) ? '+ kg' : label }}</span></p>
            <div class="flex">
              <button
                v-for="change in [-by, by]"
                :key="change"
                type="button"
                class="press min-h-11 flex-1 text-2xl disabled:opacity-30"
                :disabled="disabled || stepped(entry.exercise![key], undefined, change < 0 ? 0 : change) === undefined"
                :aria-label="`${label === 'kg' ? 'Weight' : label} ${change > 0 ? 'up' : 'down'}: ${entry.raw_text}`"
                @click="emit('step', entry, key, change)"
              >
                {{ change > 0 ? '+' : '−' }}
              </button>
            </div>
          </div>
        </div>
        <p v-if="isLifted && rest" class="log-text mt-1 text-sm">{{ rest }}</p>
        <div class="flex flex-wrap items-center gap-x-4 text-sm text-muted">
          <button class="press min-h-12 pr-2 font-semibold" :disabled="disabled" :aria-label="`Edit ${entry.raw_text}`" @click="emit('edit', entry)">Edit</button>
          <button class="press min-h-12 pr-2" :disabled="disabled" :aria-label="`Delete ${entry.raw_text}`" @click="emit('remove', entry)">Delete</button>
          <button v-if="isLifted && isLast" class="press ml-auto min-h-12 pl-2 font-semibold underline" :disabled="disabled" :aria-label="`Add different sets of ${name}`" @click="emit('more', entry)">+ Different sets</button>
        </div>
      </template>
      <!-- Also on a day that is only read, as under the log. -->
      <template v-if="endsCircuit && !editing">
        <slot v-if="addingTo === entry.circuit" name="form" />
        <button v-else-if="!adding" type="button" class="button-quiet mb-1 min-h-11 w-full py-1" aria-label="Add to the circuit" @click="emit('add', entry.circuit!)">+ Add</button>
      </template>
    </li>
  </ul>
</template>
