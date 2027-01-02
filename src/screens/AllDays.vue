<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { programProgress } from '../log/history'
import { log, logProblem } from '../log/current'
import { loadProfile } from '../profile/profile'
import { nextProgram, schedule, shownSpan } from '../program/current'
import { listDays } from '../program/days'
import { addDays, formatDate } from '../program/program'
import { weekOf } from '../progress/days'
import settings from '../settings.json'
import { dayProgress } from '../watch/workout'
import DayTile from './DayTile.vue'
import WeekGrid from './WeekGrid.vue'

const props = defineProps<{ today: string }>()
const emit = defineEmits<{ open: [date: string]; competition: [id: string]; setup: []; ready: [] }>()

onMounted(loadProfile)

const span = computed(shownSpan)
/** Only this program. It has today too, so there is always a way to it. */
const days = computed(() =>
  listDays(schedule.value, log.value?.entries ?? [], props.today).filter(({ date }) => date === props.today || (date >= span.value.first && date <= span.value.last)),
)
const monday = computed(() => weekOf(props.today))
const thisWeek = computed(() => days.value.filter(({ date }) => weekOf(date) === monday.value))
const upcoming = computed(() => days.value.filter(({ date }) => date > addDays(monday.value, 6)))
const earlier = computed(() => days.value.filter(({ date }) => date < monday.value))

const next = computed(nextProgram)
const nextDays = computed(() => {
  const span = next.value
  return span ? listDays(schedule.value, [], span.first).filter(({ date }) => date >= span.first && date <= span.last) : []
})
const weeks = computed(() => new Set(nextDays.value.map(({ date }) => weekOf(date))).size)

/** Of the days of this week with something planned. */
const planned = computed(() => thisWeek.value.filter(({ plan }) => plan))
const done = computed(
  () => planned.value.filter(({ plan, entries }) => dayProgress(entries, settings.minimumMinutes).done === 1 || programProgress(plan!, entries).done).length,
)

const list = ref<HTMLElement>()
const showToday = () => list.value?.querySelector('[aria-current=date]')?.scrollIntoView({ block: 'nearest' })
defineExpose({ showToday })

// Today, or where the page was, can only be found once it is all there.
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
  <section ref="list" class="space-y-5">
    <h1 class="sr-only">Program</h1>
    <p v-if="logProblem" role="alert">{{ logProblem }}</p>
    <p v-if="span.last < today" class="panel">This program has finished. Set up the next one under More, Program setup.</p>
    <p v-else-if="schedule.length > 0" class="text-sm text-muted">{{ formatDate(span.first, today) }} to {{ formatDate(span.last, today) }}</p>

    <div>
      <div class="mb-1.5 flex justify-between gap-2 text-sm font-semibold">
        <h2>This week</h2>
        <p v-if="planned.length > 0" class="text-muted">{{ done }} of {{ planned.length }} done</p>
      </div>
      <ol class="space-y-1.5">
        <DayTile v-for="day in thisWeek" :key="day.date" row :day="day" :today="today" @open="emit('open', $event)" @competition="emit('competition', $event)" />
      </ol>
    </div>

    <div v-if="upcoming.length > 0">
      <h2 class="mb-2 font-display text-lg">Upcoming weeks</h2>
      <WeekGrid :days="upcoming" :today="today" @open="emit('open', $event)" @competition="emit('competition', $event)" />
    </div>

    <div v-if="next" class="next-program">
      <h2 class="font-display text-lg">Next program</h2>
      <p class="mb-3 text-sm text-muted">
        <template v-if="next.name">{{ next.name }}. </template>Starts {{ formatDate(next.first, today) }}, {{ weeks }} {{ weeks === 1 ? 'week' : 'weeks' }}.
      </p>
      <WeekGrid :days="nextDays" :today="today" @open="emit('open', $event)" @competition="emit('competition', $event)" />
    </div>
    <!-- A program yet to start is the next one itself. -->
    <button v-else-if="span.first <= today" class="next-program press block w-full text-left" @click="emit('setup')">
      <span class="block font-display text-lg">Next program</span>
      <span class="block text-sm text-muted">None yet. Add one under New program ›</span>
    </button>

    <div v-if="earlier.length > 0">
      <h2 class="mb-2 font-display text-lg">Earlier weeks</h2>
      <WeekGrid :days="earlier" :today="today" @open="emit('open', $event)" @competition="emit('competition', $event)" />
    </div>
  </section>
</template>
