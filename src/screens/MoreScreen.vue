<script setup lang="ts">
import { ref } from 'vue'
import { describe } from '../describe'
import { exportLog } from '../log/export'
import type { View } from '../navigation'
import { localDate } from '../program/program'

const emit = defineEmits<{ show: [view: View] }>()

const items: { view: View; label: string; about: string }[] = [
  { view: 'all', label: 'All days', about: 'The whole program, and what you did' },
  { view: 'profile', label: 'Profile', about: 'You, your goals and competitions' },
  { view: 'program', label: 'New program', about: 'Follow another one, or change this one' },
  { view: 'settings', label: 'Settings', about: 'Notifications, Garmin, Health Connect, backup' },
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
  <div class="space-y-3">
    <h1 class="sr-only">More</h1>
    <ul class="panel divide-y divide-line py-2">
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
    <p v-if="message" class="px-2" role="status">{{ message }}</p>
    <p v-if="exportError" class="px-2" role="alert">{{ exportError }}</p>
  </div>
</template>
