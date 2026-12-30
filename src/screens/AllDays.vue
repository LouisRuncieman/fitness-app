<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { exportLog } from '../log/export'
import type { LogEntry } from '../log/log'
import { readLog } from '../log/storage'
import { program } from '../program/bundled'
import { listDays } from '../program/days'
import { formatDate, formatShortDate } from '../program/program'

const props = defineProps<{ today: string }>()
const emit = defineEmits<{ open: [date: string] }>()

const entries = ref<LogEntry[]>([])
const loaded = ref(false)
const showDetails = ref(false)
const exporting = ref(false)
const message = ref('')
const loadError = ref('')
const exportError = ref('')
const table = ref<HTMLTableElement>()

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
  await nextTick()
  table.value?.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' })
})
</script>

<template>
  <section>
    <h1>All days</h1>
    <p>Tap a session to open that day.</p>
    <button :disabled="exporting" @click="exportCsv">Export log (CSV)</button>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="exportError" role="alert">{{ exportError }}</p>
    <p v-if="loadError" role="alert">{{ loadError }}</p>
    <label class="check"><input v-model="showDetails" type="checkbox" /> Show goals and minimums</label>

    <table ref="table">
      <thead>
        <tr>
          <th scope="col">Date</th>
          <th scope="col">Plan and log</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="day in days" :key="day.date" :aria-current="day.date === today ? 'date' : undefined">
          <th scope="row">
            {{ formatShortDate(day.date) }}
            <template v-if="day.date === today"><br />Today</template>
          </th>
          <td>
            <button
              class="link"
              :aria-label="`Open ${formatDate(day.date)}: ${day.plan?.session ?? 'no session planned'}`"
              @click="emit('open', day.date)"
            >
              {{ day.plan?.session ?? 'No session planned' }}
            </button>
            <template v-if="showDetails && day.plan">
              <p><strong>Goal:</strong> {{ day.plan.goal }}</p>
              <p><strong>Minimum:</strong> {{ day.plan.minimum }}</p>
            </template>
            <p v-for="entry in day.entries" :key="entry.id" class="logged">✓ {{ entry.raw_text }}</p>
            <p v-if="loaded && day.date < today && day.entries.length === 0" class="faint">Nothing logged</p>
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>
