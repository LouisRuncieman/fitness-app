<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { LogEntry } from '../log/log'
import { readLog } from '../log/storage'

/** What was logged on a past day. Give it a new key to show another day. */
const props = defineProps<{ date: string }>()

const entries = ref<LogEntry[]>()
const error = ref('')

onMounted(async () => {
  try {
    entries.value = (await readLog()).entries.filter(({ date }) => date === props.date)
  } catch (cause) {
    error.value = `The saved log could not be read. ${cause instanceof Error ? cause.message : String(cause)}`
  }
})
</script>

<template>
  <section>
    <h2>Logged</h2>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-else-if="entries">
      <p v-if="entries.length === 0">Nothing logged.</p>
      <ul v-else>
        <li v-for="entry in entries" :key="entry.id">
          <span>{{ entry.raw_text }}</span>
        </li>
      </ul>
    </template>
  </section>
</template>
