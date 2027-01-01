<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { describe } from '../describe'
import { exportLog } from '../log/export'
import type { View } from '../navigation'
import { localDate } from '../program/program'

/** Slides in over the page. A tap beside it, or a drag back to the right, closes it. */
const emit = defineEmits<{ show: [view: View]; close: [] }>()

const panel = ref<HTMLElement>()
onMounted(() => panel.value?.focus({ preventScroll: true }))

/** How far the panel has been dragged towards where it came from. */
const dragged = ref(0)
let from: { x: number; y: number } | undefined
/** Further than this closes it. */
const CLOSES = 80

const start = (event: PointerEvent) => (from = { x: event.clientX, y: event.clientY })
function move(event: PointerEvent) {
  if (!from) return
  const [x, y] = [event.clientX - from.x, event.clientY - from.y]
  // Up and down is scrolling.
  dragged.value = x > Math.abs(y) ? x : 0
}
function end() {
  if (dragged.value > CLOSES) emit('close')
  from = undefined
  dragged.value = 0
}

const items: { view: View; label: string; about: string }[] = [
  { view: 'program', label: 'Program setup', about: 'About you, your basics, a new program' },
  { view: 'settings', label: 'Settings', about: 'Notifications, connected apps, exercises, backup' },
  { view: 'about', label: 'About', about: 'Version and updates' },
]

const exporting = ref(false)
const message = ref('')
const exportError = ref('')

async function exportCsv() {
  exporting.value = true
  message.value = ''
  exportError.value = ''
  try {
    const { exported, unreadable } = await exportLog(localDate(new Date()))
    if (exported === 0) message.value = 'There is nothing in the log to export yet.'
    if (unreadable > 0) message.value += ` ${unreadable} damaged log lines could not be included.`
  } catch (cause) {
    exportError.value = `The log could not be exported. ${describe(cause)}`
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <div class="drawer fixed inset-0 z-20" @keydown.esc="emit('close')">
    <div class="drawer-backdrop absolute inset-0 touch-none bg-black/55" @click="emit('close')" />
    <div
      ref="panel"
      class="drawer-panel touch-pan-y absolute inset-y-0 right-0 w-[min(21rem,85vw)] space-y-3 overflow-y-auto overscroll-contain rounded-l-[1.75rem] border-l border-line bg-card pt-[calc(1.25rem+env(safe-area-inset-top))] pr-[calc(1.25rem+env(safe-area-inset-right))] pb-[calc(6rem+env(safe-area-inset-bottom))] pl-5 outline-none"
      role="dialog"
      aria-labelledby="more-title"
      tabindex="-1"
      :style="dragged ? { translate: `${dragged}px 0`, transition: 'none' } : undefined"
      @pointerdown="start"
      @pointermove="move"
      @pointerup="end"
      @pointercancel="end"
    >
      <h2 id="more-title" class="font-display text-xl">More</h2>
      <ul class="divide-y divide-line">
        <li v-for="{ view, label, about } in items" :key="view">
          <button class="press flex w-full items-center gap-3 py-3.5 text-left" @click="emit('show', view)">
            <span class="min-w-0 flex-1">
              <span class="block font-display text-lg leading-tight">{{ label }}</span>
              <span class="text-sm text-muted">{{ about }}</span>
            </span>
            <svg class="size-5 shrink-0 fill-none stroke-current stroke-[2.6]" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </li>
      </ul>
      <button class="button-quiet w-full" :disabled="exporting" @click="exportCsv">Export log</button>
      <p v-if="message" role="status">{{ message }}</p>
      <p v-if="exportError" role="alert">{{ exportError }}</p>
    </div>
  </div>
</template>
