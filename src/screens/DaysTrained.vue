<script setup lang="ts">
import { computed } from 'vue'
import type { LogEntry } from '../log/log'
import { formatDate } from '../program/program'
import settings from '../settings.json'
import { trainedWeeks } from '../watch/trained'

const props = defineProps<{ entries: LogEntry[]; first: string; today: string }>()
const emit = defineEmits<{ open: [date: string] }>()

const trained = computed(() => trainedWeeks(props.entries, props.first, props.today, settings.minimumMinutes))
const LABELS = { done: 'minimum done', part: 'started, minimum not reached', none: 'nothing logged', later: 'to come', outside: '' }
</script>

<template>
  <div class="panel mb-3">
    <h2 class="font-display text-xl">Days trained</h2>
    <p class="mt-1"><span class="font-display text-4xl">{{ trained.done }}</span> of {{ trained.total }} {{ trained.total === 1 ? 'day' : 'days' }}</p>
    <div class="mt-3 grid grid-cols-7 text-center text-[min(0.875rem,4.5vw)] text-muted" aria-hidden="true">
      <span v-for="(letter, index) in 'MTWTFSS'" :key="index">{{ letter }}</span>
    </div>
    <ol class="grid grid-cols-7">
      <li v-for="day in trained.days" :key="day.date">
        <button
          v-if="day.state !== 'outside'"
          class="press grid min-h-12 w-full place-items-center px-0"
          :aria-label="`Open ${formatDate(day.date)}: ${LABELS[day.state]}`"
          :aria-current="day.date === today ? 'date' : undefined"
          @click="emit('open', day.date)"
        >
          <span class="day-dot" :class="[`is-${day.state}`, { 'is-today': day.date === today }]">
            <svg v-if="day.state === 'done'" class="w-3/5 fill-none stroke-current stroke-[3.5]" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 6" /></svg>
            <template v-else>{{ Number(day.date.slice(8)) }}</template>
          </span>
        </button>
      </li>
    </ol>
  </div>
</template>
