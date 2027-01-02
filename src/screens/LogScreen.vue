<script lang="ts">
import { ref } from 'vue'

/** So many days take a moment to draw. */
const PAGE = 30
/** Kept until the app is closed, so Back finds the list as it was. */
const shown = ref(PAGE)
</script>

<script setup lang="ts">
import { computed, nextTick, watch } from 'vue'
import { tidyRpe } from '../log/exercise'
import { log, logProblem } from '../log/current'
import { byDate } from '../log/log'
import { formatDate } from '../program/program'

/** Everything that was logged, newest first. */
defineProps<{ today: string }>()
const emit = defineEmits<{ open: [date: string]; ready: [] }>()

// A day on which things were only crossed off has its place too.
const days = computed(() => {
  const logged = byDate(log.value?.entries ?? [])
  const dates = new Set([...logged.keys(), ...[...(log.value?.skipped ?? [])].filter(([, texts]) => texts.length > 0).map(([date]) => date)])
  return [...dates].sort((a, b) => b.localeCompare(a)).map((date) => [date, logged.get(date) ?? []] as const)
})

watch(
  () => !!log.value || logProblem.value !== '',
  async (isReady) => {
    if (!isReady) return
    await nextTick()
    emit('ready')
  },
  { immediate: true },
)
</script>

<template>
  <section class="space-y-3">
    <h1 class="sr-only">Log</h1>
    <p v-if="logProblem" class="panel" role="alert">{{ logProblem }}</p>
    <p v-else-if="log && days.length === 0" class="panel">Nothing is logged yet.</p>
    <div v-for="[date, entries] in days.slice(0, shown)" :key="date" class="log-day panel">
      <button class="press flex min-h-11 w-full items-center justify-between gap-3 text-left" :aria-label="`Open ${formatDate(date)}`" @click="emit('open', date)">
        <span class="font-display text-lg">{{ formatDate(date, today) }}</span>
        <span v-if="log!.efforts.has(date)" class="text-sm text-muted">RPE {{ tidyRpe(log!.efforts.get(date)!) }}</span>
        <span class="text-muted" aria-hidden="true">›</span>
      </button>
      <ul class="divide-y divide-line">
        <li v-for="entry in entries" :key="entry.id" class="log-text py-1.5">{{ entry.raw_text }}</li>
        <li v-for="(text, index) in log!.skipped.get(date) ?? []" :key="index" class="log-text py-1.5 text-muted">Didn’t do: {{ text }}</li>
      </ul>
    </div>
    <button v-if="days.length > shown" class="button-quiet w-full" @click="shown += PAGE">Show more</button>
  </section>
</template>
