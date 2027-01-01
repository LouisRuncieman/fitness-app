<script setup lang="ts">
import { computed, ref } from 'vue'
import type { LogEntry } from '../log/log'
import { counts } from '../watch/activity'
import { summaryStats, summaryTitle } from '../watch/workout'
import GarminMark from './GarminMark.vue'
import NoteBox from './NoteBox.vue'
import NumberBox from './NumberBox.vue'

/**
 * A run or yoga from the watch, as a row of the log. It is the watch's own entry, so its numbers are only read.
 * Its RPE is the session's, which has its place above.
 */
const props = defineProps<{ entry: LogEntry; locked: boolean; disabled: boolean }>()
const emit = defineEmits<{ note: [text: string] }>()

const name = computed(() => summaryTitle(props.entry, counts))
const columns = computed(() => {
  const stats = summaryStats(props.entry)
  return (['distance', 'time'] as const).flatMap((kind) => {
    const found = stats.find(({ label }) => label.toLowerCase() === kind)
    return found ? { kind, text: [found.value, found.unit].filter(Boolean).join(' ') } : []
  })
})
const notes = computed(() => props.entry.exercise?.notes)
const isWriting = ref(false)
</script>

<template>
  <li class="pt-3" :data-id="entry.id">
    <div class="flex min-h-9 items-center justify-between gap-2">
      <p class="min-w-0 leading-tight font-semibold wrap-anywhere">{{ name }}</p>
      <GarminMark class="shrink-0" />
    </div>
    <!-- As wide as the columns of the exercises below it. -->
    <div class="mt-1 grid grid-cols-[repeat(2,minmax(0,1fr))_minmax(0,1.35fr)_minmax(0,1fr)] gap-x-1.5 gap-y-1">
      <div v-for="{ kind, text } in columns" :key="kind">
        <p class="text-center text-xs text-muted" aria-hidden="true">{{ kind }}</p>
        <NumberBox class="mt-1" :kind="kind" :text="text" :label="kind" :of="entry.raw_text" :exercise="name" :steps="false" :can-down="false" :can-up="false" fixed :disabled="disabled" />
      </div>
    </div>
    <NoteBox v-if="isWriting" :text="notes ?? ''" :label="`Note on ${name}`" @save="emit('note', $event)" @close="isWriting = false" />
    <p v-else-if="locked && notes" class="log-text mt-1 text-sm text-muted">{{ notes }}</p>
    <button v-else-if="!locked && notes" type="button" class="log-text mt-1 block min-h-9 text-left text-sm text-muted" :disabled="disabled" :aria-label="`Change the note on ${name}: ${notes}`" @click="isWriting = true">{{ notes }}</button>
    <button v-else-if="!locked" type="button" class="pill-button mt-1.5" :disabled="disabled" :aria-label="`Add a note on ${name}`" @click="isWriting = true">+ Note</button>
  </li>
</template>
