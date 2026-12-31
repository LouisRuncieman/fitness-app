<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { describe } from '../describe'
import type { LogEntry } from '../log/log'
import { programProgress } from '../log/history'
import { readLog } from '../log/storage'
import { schedule } from '../program/current'
import { listDays } from '../program/days'
import { EFFORT_LABELS, formatDate, formatShortDate } from '../program/program'
import settings from '../settings.json'
import { dayActivity } from '../watch/activity'
import { dayProgress } from '../watch/workout'
import DaysTrained from './DaysTrained.vue'
import TypePattern from './TypePattern.vue'

const props = defineProps<{ today: string }>()
const emit = defineEmits<{ open: [date: string]; ready: [] }>()

const entries = ref<LogEntry[]>([])
const loaded = ref(false)
const loadError = ref('')

const days = computed(() =>
  listDays(schedule.value, entries.value, props.today).map((day) => ({
    ...day,
    ...dayActivity(day.plan, day.entries, day.date < props.today),
  })),
)
type Tile = (typeof days.value)[number]

onMounted(async () => {
  try {
    entries.value = (await readLog()).entries
    loaded.value = true
  } catch (cause) {
    loadError.value = `The saved log could not be read. ${describe(cause)}`
  }
  await nextTick()
  emit('ready')
})

const nothingLogged = (day: Tile) => loaded.value && day.date < props.today && day.entries.length === 0

const minimumDone = (day: Tile) => dayProgress(day.entries, settings.minimumMinutes).done === 1

/** Not only the minimum. */
const programDone = (day: Tile) => !!day.plan && !day.replaced && programProgress(day.plan.exercises, day.entries).done

function describeDay(day: Tile) {
  const names = [day.main?.label ?? 'nothing planned', ...day.extras.map(({ label }) => label)].join(' and ')
  const parts = [day.plan && !day.replaced ? `${names}, ${EFFORT_LABELS[day.plan.effort]}` : names]
  if (day.replaced) parts.push(`instead of ${day.plan!.session}`)
  if (day.date === props.today) parts.push('today')
  if (programDone(day)) parts.push('program done')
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

    <DaysTrained v-if="loaded" :entries="entries" :first="schedule[0]?.date ?? today" :today="today" @open="emit('open', $event)" />

    <!-- Tiles share each row in proportion to their effort, so the order never changes and no gaps appear. -->
    <ol class="flex flex-wrap gap-2">
      <li
        v-for="day in days"
        :key="day.date"
        class="tile flex"
        :class="`effort-${day.replaced ? 1 : (day.plan?.effort ?? (day.main ? 1 : 0))}`"
        :aria-current="day.date === today ? 'date' : undefined"
      >
        <button
          class="press relative flex w-full flex-col justify-between gap-2 overflow-hidden rounded-[1.25rem] p-3 text-left"
          :class="[
            day.main ? `poster type-${day.main.type}` : 'bg-card',
            { faded: nothingLogged(day), 'outline-4 outline-offset-[-4px] outline-ink': day.date === today && !day.main },
          ]"
          :aria-label="describeDay(day)"
          @click="emit('open', day.date)"
        >
          <TypePattern v-if="day.main" :type="day.main.type" />
          <span class="relative flex w-full justify-between gap-1 text-[0.8125rem] leading-tight font-semibold">
            <span :class="{ 'is-today': day.date === today && day.main }">{{ day.date === today ? 'Today' : formatShortDate(day.date) }}</span>
            <!-- One tick for the minimum, two for the whole program. -->
            <svg v-if="minimumDone(day) || programDone(day)" class="h-5 shrink-0 fill-none stroke-current stroke-[3.5]" :viewBox="programDone(day) ? '0 0 33 24' : '0 0 24 24'">
              <path d="M4 13l5 5L20 6" /><path v-if="programDone(day)" d="M17 17l1 1L29 6" />
            </svg>
          </span>
          <span v-if="day.main" class="relative flex flex-wrap items-end gap-1.5">
            <span class="title min-w-0 font-display leading-none">{{ day.main.label }}</span>
            <span v-for="extra in day.extras" :key="extra.label" class="extra" :class="`type-${extra.type}`">+ {{ extra.label }}</span>
          </span>
          <span v-else class="relative text-xs text-muted">{{ day.date < today ? 'Nothing' : 'No plan' }}</span>
        </button>
      </li>
    </ol>
  </section>
</template>
