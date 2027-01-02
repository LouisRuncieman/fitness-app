<script lang="ts">
import { ref } from 'vue'

/** Kept until the app is closed, so Back finds it as it was. No year is this one, and no month the whole year. */
const chosenYear = ref<number>()
const chosenMonth = ref<number>()
</script>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, watch } from 'vue'
import { log, logProblem } from '../log/current'
import { loadProfile } from '../profile/profile'
import { schedule } from '../program/current'
import { listDays } from '../program/days'
import WeekGrid from './WeekGrid.vue'

/** Everything that was logged, a year at a time, drawn as the program is, with the latest week first. */
const props = defineProps<{ today: string }>()
const emit = defineEmits<{ open: [date: string]; competition: [id: string]; ready: [] }>()
onMounted(loadProfile)

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** The filters fold away into one line, and again as soon as the page moves. */
const isChoosing = ref(false)
const fold = () => (isChoosing.value = false)
onMounted(() => window.addEventListener('scroll', fold, { passive: true }))
onUnmounted(() => window.removeEventListener('scroll', fold))
function chooseMonth(chosen?: number) {
  chosenMonth.value = chosen
  isChoosing.value = false
}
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
/** The latest month first, each a calendar of its own. */
const shownMonths = computed(() =>
  (month.value ? [month.value] : [...months.value].reverse()).map((number) => ({ number, days: ofYear.value.filter(({ date }) => monthOf(date) === number) })),
)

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
    <!-- Stays at the top, with what is chosen and what the columns are. -->
    <div class="log-top sticky z-[5] -mx-1 bg-page px-1 pb-1">
      <button type="button" class="log-choice press flex items-center gap-1.5" aria-label="Choose the year and month" :aria-expanded="isChoosing" @click="isChoosing = !isChoosing">
        {{ month ? `${MONTHS[month - 1]} ${year}` : year }}
        <svg class="size-4 fill-none stroke-current stroke-[2.6]" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7" /></svg>
      </button>
      <!-- Over the page, so that opening it moves nothing. -->
      <div v-if="isChoosing" class="absolute inset-x-0 top-full space-y-3 rounded-b-3xl border-b-2 border-line bg-page px-1 py-3">
        <div class="flex flex-wrap gap-2" role="group" aria-label="Year">
          <button v-for="each in years" :key="each" type="button" class="log-choice press" :aria-pressed="year === each" @click="chosenYear = each">{{ each }}</button>
        </div>
        <div v-if="months.length > 1" class="flex flex-wrap gap-2" role="group" aria-label="Month">
          <button type="button" class="log-choice press" :aria-pressed="!month" @click="chooseMonth()">All</button>
          <button v-for="each in months" :key="each" type="button" class="log-choice press" :aria-pressed="month === each" @click="chooseMonth(each)">{{ MONTHS[each - 1]!.slice(0, 3) }}</button>
        </div>
      </div>
      <div class="mt-2 grid grid-cols-7 gap-1 text-center text-xs font-bold text-muted" aria-hidden="true">
        <span v-for="(letter, index) in 'MTWTFSS'" :key="index">{{ letter }}</span>
      </div>
    </div>
    <p v-if="log && entries.length === 0" class="panel">Nothing is logged yet.</p>
    <div v-for="each in shownMonths" :key="each.number">
      <h2 class="mb-1 font-display text-lg">{{ MONTHS[each.number - 1] }}</h2>
      <WeekGrid class="is-compact" plain :days="each.days" :today="today" @open="emit('open', $event)" @competition="emit('competition', $event)" />
    </div>
  </section>
</template>
