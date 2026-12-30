<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { createEntries, type LogEntry } from '../log/log'
import { addEntries, deleteEntry, readLog } from '../log/storage'

const props = defineProps<{ date: string }>()

// Android may close the app at any moment, so unsaved text is kept too.
const DRAFT_KEY = 'log-draft'
const text = ref(localStorage.getItem(DRAFT_KEY) ?? '')
watch(text, (value) => localStorage.setItem(DRAFT_KEY, value), { flush: 'sync' })

const entries = ref<LogEntry[]>([])
const unreadable = ref(0)
const busy = ref(false)
const error = ref('')

const todays = computed(() => entries.value.filter((entry) => entry.date === props.date))

async function load() {
  const contents = await readLog()
  entries.value = contents.entries
  unreadable.value = contents.unreadable
}

async function run(action: () => Promise<void>, failure: string) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (cause) {
    error.value = `${failure} ${cause instanceof Error ? cause.message : String(cause)}`
  } finally {
    busy.value = false
  }
}

const save = () =>
  run(async () => {
    const added = createEntries(text.value, props.date, new Date(), () => crypto.randomUUID())
    if (added.length === 0) return
    await addEntries(added)
    text.value = ''
    entries.value.push(...added)
  }, 'Not saved. Your text is still in the box.')

const remove = (entry: LogEntry) =>
  run(async () => {
    if (!confirm(`Delete "${entry.raw_text}"?`)) return
    await deleteEntry(entry.id)
    entries.value = entries.value.filter(({ id }) => id !== entry.id)
  }, 'Not deleted.')

onMounted(() => run(load, 'The log could not be read.'))
</script>

<template>
  <section>
    <h2><label for="log">Log what you did</label></h2>
    <textarea id="log" v-model="text" rows="4" :readonly="busy" placeholder="One exercise per line" />
    <button :disabled="busy || text.trim() === ''" @click="save">Save</button>
    <p v-if="error" role="alert">{{ error }}</p>

    <ul v-if="todays.length > 0" aria-label="Logged today">
      <li v-for="entry in todays" :key="entry.id">
        <span>{{ entry.raw_text }}</span>
        <button :disabled="busy" :aria-label="`Delete ${entry.raw_text}`" @click="remove(entry)">Delete</button>
      </li>
    </ul>
    <p v-if="unreadable > 0">{{ unreadable }} damaged log lines could not be read. They are still in the file.</p>
  </section>
</template>
