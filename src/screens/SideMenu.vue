<script setup lang="ts">
import { ref, watch } from 'vue'
import { describe } from '../describe'
import { exportLog } from '../log/export'
import { isCategory, type View } from '../navigation'
import { localDate } from '../program/program'
import AppMark from './AppMark.vue'

const props = defineProps<{ open: boolean; current: View | undefined }>()
const emit = defineEmits<{ close: []; choose: [view: View] }>()

const items: { view: View; label: string }[] = [
  { view: 'home', label: 'Home' },
  { view: 'day', label: 'Program' },
  { view: 'analytics', label: 'Analytics' },
  { view: 'program', label: 'New program' },
  { view: 'tools', label: 'Tools' },
  { view: 'profile', label: 'Profile' },
  { view: 'settings', label: 'Settings' },
  { view: 'about', label: 'About' },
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

// A modal dialog keeps focus and screen readers inside the menu while it is open.
const dialog = ref<HTMLDialogElement>()
watch(
  () => props.open,
  (open) => {
    message.value = ''
    exportError.value = ''
    if (open) dialog.value?.showModal()
    else dialog.value?.close()
  },
)
</script>

<template>
  <!-- A tap on the dialog itself, not its contents, is a tap on the dimmed area outside. -->
  <dialog ref="dialog" class="menu m-0 h-full max-h-none w-[min(80vw,20rem)] max-w-none bg-page text-ink" aria-label="Menu" @close="emit('close')" @click.self="emit('close')">
    <div class="flex min-h-full flex-col px-5 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <p class="mb-8 flex items-center gap-3 font-display text-2xl"><AppMark class="size-10" />Quarter</p>
      <nav class="space-y-1" aria-label="Main">
        <button
          v-for="item in items"
          :key="item.view"
          class="press block min-h-14 w-full rounded-2xl px-4 text-left font-display text-xl aria-[current=page]:bg-accent aria-[current=page]:text-on-accent"
          :aria-current="item.view === (current && isCategory(current) ? 'analytics' : current) ? 'page' : undefined"
          @click="emit('choose', item.view)"
        >
          {{ item.label }}
        </button>
      </nav>
      <div class="mt-auto space-y-2 pt-8">
        <p v-if="message" role="status">{{ message }}</p>
        <p v-if="exportError" role="alert">{{ exportError }}</p>
        <button class="button-quiet w-full" :disabled="exporting" @click="exportCsv">Export log</button>
      </div>
    </div>
  </dialog>
</template>
