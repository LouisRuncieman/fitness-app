<script lang="ts">
import { ref } from 'vue'

/** Kept until the app is closed, so Back finds it as it was. No year is this one, and no month the whole year. */
const chosenYear = ref<number>()
const chosenMonth = ref<number>()
</script>

<script setup lang="ts">
import { computed, nextTick, onMounted, watch } from 'vue'
import { log, logProblem } from '../log/current'
import { loadProfile } from '../profile/profile'
import { schedule } from '../program/current'
import { listDays } from '../program/days'
import WeekGrid from './WeekGrid.vue'

/** Everything that was logged, a year at a time, drawn as the program is, with the latest week first. */
const props = defineProps<{ today: string }>()
const emit = defineEmits<{ open: [date: string]; competition: [id: string]; ready: [] }>()
onMounted(loadProfile)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const yearOf = (date: string) => Number(date.slice(0, 4))
const monthOf = (date: string) => Number(date.slice(5, 7))

const entries = computed(() => (log.value?.entries ?? []).filter(({ date }) => date <= props.today))
const years = computed(() => [...new Set([yearOf(props.today), ...entries.value.map(({ date }) => yearOf(date))])].sort((a, b) => b - a))
const year = computed(() => (chosenYear.value && years.value.includes(chosenYear.value) ? chosenYear.value : yearOf(props.today)))

/** Every day of the year from the first planned or logged, none left out, and none to come. */
const ofYear = computed(() => {
  const isOfYear = ({ date }: { date: string }) => yearOf(date) === year.value && date <= props.today
  const logged = entries.value.filter(isOfYear)
  const planned = schedule.value.filter(isOfYear)
  if (logged.length === 0 && planned.length === 0) return []
  const last = year.value === yearOf(props.today) ? props.today : `${year.value}-12-31`
  return listDays(planned, logged, last)
})
const months = computed(() => [...new Set(ofYear.value.map(({ date }) => monthOf(date)))].sort((a, b) => a - b))
const month = computed(() => (chosenMonth.value && months.value.includes(chosenMonth.value) ? chosenMonth.value : undefined))
const days = computed(() => ofYear.value.filter(({ date }) => !month.value || monthOf(date) === month.value))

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
    <div class="flex flex-wrap gap-2" role="group" aria-label="Year">
      <button v-for="each in years" :key="each" type="button" class="log-choice press" :aria-pressed="year === each" @click="chosenYear = each">{{ each }}</button>
    </div>
    <div v-if="months.length > 1" class="flex flex-wrap gap-2" role="group" aria-label="Month">
      <button type="button" class="log-choice press" :aria-pressed="!month" @click="chosenMonth = undefined">All</button>
      <button v-for="each in months" :key="each" type="button" class="log-choice press" :aria-pressed="month === each" @click="chosenMonth = each">{{ MONTHS[each - 1] }}</button>
    </div>
    <p v-if="log && entries.length === 0" class="panel">Nothing is logged yet.</p>
    <WeekGrid v-if="days.length > 0" class="is-compact" newest-first :days="days" :today="today" @open="emit('open', $event)" @competition="emit('competition', $event)" />
  </section>
</template>
