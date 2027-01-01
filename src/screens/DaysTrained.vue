<script setup lang="ts">
import { computed, ref } from 'vue'
import type { LogEntry } from '../log/log'
import { schedule } from '../program/current'
import { formatDate } from '../program/program'
import { streaks, trainedDays } from '../progress/days'
import settings from '../settings.json'
import { trainedMonth } from '../watch/trained'

/** Every day since the first, one month at a time. */
const props = defineProps<{ entries: LogEntry[]; today: string }>()
const emit = defineEmits<{ open: [date: string] }>()

const month = ref(props.today.slice(0, 7))
const first = computed(() => schedule.value[0]?.date ?? props.today)
const monthOf = (of: string) => trainedMonth(props.entries, first.value, props.today, of, settings.minimumMinutes)
const shown = computed(() => monthOf(month.value))
const streak = computed(() => streaks(trainedDays(props.entries, schedule.value, props.today, settings.minimumMinutes)))

const year = computed(() => Number(month.value.slice(0, 4)))
const firstMonth = computed(() => shown.value.start.slice(0, 7))
const thisMonth = computed(() => props.today.slice(0, 7))
const nameOf = (of: string, style: 'short' | 'long') => new Date(`${of}-01T12:00:00`).toLocaleDateString('en-GB', { month: style })
const months = computed(() => Array.from({ length: 12 }, (_, index) => `${year.value}-${String(index + 1).padStart(2, '0')}`))

/** The same month of another year, or the nearest there is. */
function turn(years: number) {
  const moved = `${year.value + years}${month.value.slice(4)}`
  month.value = moved < firstMonth.value ? firstMonth.value : moved > thisMonth.value ? thisMonth.value : moved
}
const LABELS = { done: 'minimum done', part: 'started, minimum not reached', none: 'nothing logged', later: 'to come', outside: '' }
</script>

<template>
  <section class="space-y-3">
    <h1 class="sr-only">Days trained</h1>
    <div class="panel">
      <p><span class="font-display text-4xl">{{ streak.current }}</span> {{ streak.current === 1 ? 'day' : 'days' }} in a row, best {{ streak.best }}</p>
    </div>

    <div class="panel">
      <div class="flex items-center justify-between">
        <button class="clock-step press" aria-label="Year before" :disabled="String(year) <= firstMonth.slice(0, 4)" @click="turn(-1)">‹</button>
        <h2 class="font-display text-xl">{{ year }}</h2>
        <button class="clock-step press" aria-label="Year after" :disabled="String(year) >= thisMonth.slice(0, 4)" @click="turn(1)">›</button>
      </div>
      <div class="mt-3 grid grid-cols-4 gap-1.5" role="group" aria-label="Month">
        <button v-for="of in months" :key="of" class="press min-h-12 rounded-2xl text-sm font-semibold disabled:opacity-35" :class="of === month ? 'bg-ink text-page' : 'bg-page'" :aria-pressed="of === month" :disabled="of < firstMonth || of > thisMonth" @click="month = of">
          {{ nameOf(of, 'short') }}
        </button>
      </div>
    </div>

    <div class="panel">
      <h2 class="font-display text-xl">{{ nameOf(month, 'long') }} {{ year }}</h2>
      <p class="mt-1"><span class="font-display text-4xl">{{ shown.done }}</span> of {{ shown.total }} {{ shown.total === 1 ? 'day' : 'days' }}</p>
      <div class="mt-3 grid grid-cols-7 text-center text-[min(0.875rem,4.5vw)] text-muted" aria-hidden="true">
        <span v-for="(letter, index) in 'MTWTFSS'" :key="index">{{ letter }}</span>
      </div>
      <ol class="grid grid-cols-7">
        <li v-for="day in shown.days" :key="day.date">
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
  </section>
</template>
