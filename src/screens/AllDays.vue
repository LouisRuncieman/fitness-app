<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { programProgress } from '../log/history'
import { log, logProblem } from '../log/current'
import { loadProfile } from '../profile/profile'
import { schedule, shownSpan } from '../program/current'
import { listDays } from '../program/days'
import { addDays, formatDate } from '../program/program'
import { weekOf } from '../progress/days'
import settings from '../settings.json'
import { dayProgress } from '../watch/workout'
import DayTile from './DayTile.vue'
import WeekGrid from './WeekGrid.vue'

const props = defineProps<{ today: string }>()
const emit = defineEmits<{ open: [date: string]; competition: [id: string]; programs: []; ready: [] }>()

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

/** Of the days of this week with something planned. */
const planned = computed(() => thisWeek.value.filter(({ plan }) => plan))
const done = computed(
  () => planned.value.filter(({ plan, entries }) => dayProgress(entries, settings.minimumMinutes).done === 1 || programProgress(plan!, entries).done).length,
)

const list = ref<HTMLElement>()
/** This week at the top, and the weeks gone by above it, a drag away. */
const showToday = () => list.value?.querySelector('.this-week')?.scrollIntoView({ block: 'start' })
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
    <div class="flex items-center justify-between gap-3">
      <p class="text-sm text-muted"><template v-if="span.last >= today && schedule.length > 0">{{ formatDate(span.first, today) }} to {{ formatDate(span.last, today) }}</template></p>
      <button class="tap press shrink-0 text-sm font-semibold underline" @click="emit('programs')">All programs</button>
    </div>

    <WeekGrid v-if="earlier.length > 0" :days="earlier" :today="today" @open="emit('open', $event)" @competition="emit('competition', $event)" />

    <div class="this-week">
      <div class="mb-1.5 flex justify-between gap-2 text-sm font-semibold">
        <h2>This week</h2>
        <p v-if="planned.length > 0" class="text-muted">{{ done }} of {{ planned.length }} done</p>
      </div>
      <ol class="space-y-1.5">
        <DayTile v-for="day in thisWeek" :key="day.date" row :day="day" :today="today" @open="emit('open', $event)" @competition="emit('competition', $event)" />
      </ol>
    </div>

    <WeekGrid v-if="upcoming.length > 0" :days="upcoming" :today="today" @open="emit('open', $event)" @competition="emit('competition', $event)" />
  </section>
</template>
