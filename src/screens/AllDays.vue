<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { exportLog } from '../log/export'
import type { LogEntry } from '../log/log'
import { readLog } from '../log/storage'
import { program } from '../program/bundled'
import { listDays, type DayRow } from '../program/days'
import { EFFORT_LABELS, formatDate, formatShortDate } from '../program/program'
import settings from '../settings.json'
import { dayProgress } from '../watch/workout'
import DaysTrained from './DaysTrained.vue'
import TypePattern from './TypePattern.vue'

const props = defineProps<{ today: string }>()
const emit = defineEmits<{ open: [date: string] }>()

const entries = ref<LogEntry[]>([])
const loaded = ref(false)
const exporting = ref(false)
const message = ref('')
const loadError = ref('')
const exportError = ref('')

const days = computed(() => listDays(program, entries.value, props.today))

const describe = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause))

async function exportCsv() {
  exporting.value = true
  message.value = ''
  exportError.value = ''
  try {
    const { exported, unreadable } = await exportLog(props.today)
    if (exported === 0) message.value = 'There is nothing in the log to export yet.'
    if (unreadable > 0) message.value += ` ${unreadable} damaged log lines could not be included.`
  } catch (cause) {
    exportError.value = `The log could not be exported. ${describe(cause)}`
  } finally {
    exporting.value = false
  }
}

onMounted(async () => {
  try {
    entries.value = (await readLog()).entries
    loaded.value = true
  } catch (cause) {
    loadError.value = `The saved log could not be read. ${describe(cause)}`
  }
})

const nothingLogged = (day: DayRow) => loaded.value && day.date < props.today && day.entries.length === 0

const minimumDone = (day: DayRow) => dayProgress(day.entries, settings.minimumMinutes).done === 1

function describeDay(day: DayRow) {
  const parts = [day.plan ? `${day.plan.session}, ${EFFORT_LABELS[day.plan.effort]}` : 'no session planned']
  if (day.date === props.today) parts.push('today')
  if (minimumDone(day)) parts.push('minimum done')
  else if (day.entries.length > 0) parts.push('minimum not reached')
  else if (nothingLogged(day)) parts.push('nothing logged')
  return `Open ${formatDate(day.date)}: ${parts.join(', ')}`
}
</script>

<template>
  <section>
    <h1 class="sr-only">All days</h1>
    <p v-if="loadError" class="mb-3" role="alert">{{ loadError }}</p>

    <DaysTrained v-if="loaded" :entries="entries" :first="program[0]?.date ?? today" :today="today" @open="emit('open', $event)" />

    <!-- Tiles share each row in proportion to their effort, so the order never changes and no gaps appear. -->
    <ol class="flex flex-wrap gap-2">
      <li
        v-for="day in days"
        :key="day.date"
        class="tile flex"
        :class="`effort-${day.plan?.effort ?? 1}`"
        :aria-current="day.date === today ? 'date' : undefined"
      >
        <button
          class="press relative flex w-full flex-col justify-between gap-2 overflow-hidden rounded-[1.25rem] p-3 text-left"
          :class="[
            day.plan ? `type-${day.plan.type}` : 'bg-card',
            { faded: nothingLogged(day), 'outline-4 outline-offset-[-4px] outline-ink': day.date === today },
          ]"
          :aria-label="describeDay(day)"
          @click="emit('open', day.date)"
        >
          <TypePattern v-if="day.plan" :type="day.plan.type" />
          <span class="relative flex w-full justify-between gap-1 text-[0.8125rem] leading-tight font-semibold">
            {{ day.date === today ? 'Today' : formatShortDate(day.date) }}
            <svg v-if="minimumDone(day)" class="size-5 shrink-0 fill-none stroke-current stroke-[3.5]" viewBox="0 0 24 24">
              <path d="M4 13l5 5L20 6" />
            </svg>
          </span>
          <span class="title relative font-display leading-none">{{ day.plan?.session ?? 'No session' }}</span>
        </button>
      </li>
    </ol>

    <div class="mt-4 space-y-3">
      <button class="button-quiet w-full" :disabled="exporting" @click="exportCsv">Export log (CSV)</button>
      <p v-if="message" role="status">{{ message }}</p>
      <p v-if="exportError" role="alert">{{ exportError }}</p>
    </div>
  </section>
</template>
