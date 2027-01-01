<script setup lang="ts">
import { ref, watch } from 'vue'
import { circuitTitle } from '../log/circuit'
import type { LogEntry } from '../log/log'
import { useReorder } from '../reorder'

/** The exercises logged on one day, which can be dragged into another order. */
const props = defineProps<{
  entries: LogEntry[]
  disabled: boolean
  /** Something is open for editing, here or elsewhere. */
  editing: boolean
  /** The id of the entry the editor slot belongs to. */
  editorFor?: string
  /** Done once the list has its new order, or keeps the old one. */
  reorder: (from: number, to: number) => Promise<unknown>
}>()
const emit = defineEmits<{ edit: [entry: LogEntry]; remove: [entry: LogEntry] }>()

const list = ref<HTMLElement>()
const { start, onTouchMove, cancel, onKey, dragged, styleOf } = useReorder(list, (from, to) => props.reorder(from, to))
watch(() => props.entries.map(({ id }) => id).join(), cancel)
</script>

<template>
  <ul ref="list" aria-label="Logged" class="divide-y divide-line">
    <li
      v-for="(entry, index) in entries"
      :key="entry.id"
      class="relative bg-card py-3"
      :class="{ 'is-dragged': dragged === index, 'transition-transform duration-150': dragged !== undefined && dragged !== index }"
      :style="styleOf(index)"
    >
      <!-- Over the first of the moves that were done round and round. -->
      <p v-if="entry.circuit && entries[index - 1]?.circuit !== entry.circuit" class="mb-1 text-sm font-semibold text-muted">{{ circuitTitle(entries.filter(({ circuit }) => circuit === entry.circuit)) }}</p>
      <div class="flex items-start justify-between gap-2" :class="{ 'border-l-4 border-accent pl-3': entry.circuit }">
        <span class="log-text">{{ entry.raw_text }}</span>
        <button
          v-if="!editing && entries.length > 1"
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
      <div v-if="!editing" class="flex flex-wrap items-center gap-x-4 text-sm text-muted">
        <button class="press min-h-12 pr-2 font-semibold" :disabled="disabled" :aria-label="`Edit ${entry.raw_text}`" @click="emit('edit', entry)">Edit</button>
        <button class="press min-h-12 pr-2" :disabled="disabled" :aria-label="`Delete ${entry.raw_text}`" @click="emit('remove', entry)">Delete</button>
      </div>
    </li>
  </ul>
</template>
