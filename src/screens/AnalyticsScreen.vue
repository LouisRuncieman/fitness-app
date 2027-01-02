<script lang="ts">
import { ref, watch } from 'vue'

/** How far back, the same on every page and kept until the app is closed. */
const weeks = ref(4)
</script>
<script setup lang="ts">
import { computed, provide } from 'vue'
import type { LogContents } from '../log/log'
import { CATEGORIES, type Category, type View } from '../navigation'
import { schedule } from '../program/current'
import { addDays } from '../program/program'
import { trainedDays, weekOf } from '../progress/days'
import settings from '../settings.json'
import AnalyticsOverview from './AnalyticsOverview.vue'
import BodyCharts from './BodyCharts.vue'
import GarminCharts from './GarminCharts.vue'
import RecordList from './RecordList.vue'
import RecoveryCharts from './RecoveryCharts.vue'
import RunCharts from './RunCharts.vue'
import StepsChart from './StepsChart.vue'
import StrengthCharts from './StrengthCharts.vue'
import TrainingCharts from './TrainingCharts.vue'

const props = defineProps<{ page: 'analytics' | Category; log: LogContents; today: string; /** The graph asked for by name, from Home or a widget. */ find?: string }>()
const emit = defineEmits<{ open: [date: string]; show: [view: View]; found: [] }>()
provide('openDay', (date: string) => emit('open', date))

/** What Garmin itself adds to a page. */
const GARMIN: { [page in Category]?: 'recovery' | 'fitness' | 'load' } = { training: 'load', running: 'fitness', recovery: 'recovery' }
const RANGES = [
  { weeks: 1, label: '1 week' },
  { weeks: 4, label: '4 weeks' },
  { weeks: 12, label: '12 weeks' },
  { weeks: 52, label: '1 year' },
]

const all = computed(() => trainedDays(props.log.entries, schedule.value, props.today, settings.minimumMinutes, props.log.efforts))
const hasTrained = computed(() => all.value.some(({ minutes }) => minutes > 0))
// Whole weeks, or the first bar would look like a bad week.
const start = computed(() => addDays(weekOf(props.today), (1 - weeks.value) * 7))
/** Not from before the first day. */
const from = computed(() => [start.value, all.value[0]?.date ?? props.today].sort().at(-1)!)
const charts = computed(() => ({ entries: props.log.entries, body: props.log.body, from: from.value, today: props.today }))

const section = ref<HTMLElement>()
watch(
  () => props.find,
  (find) => {
    if (!find) return
    // Once the charts are drawn, and the page has started at its top.
    setTimeout(() => {
      section.value?.querySelector(`[data-graph="${find}"]`)?.scrollIntoView?.({ block: 'start' })
      emit('found')
    })
  },
  { immediate: true },
)
</script>

<template>
  <section ref="section" class="space-y-3">
    <h1 class="sr-only">{{ page === 'analytics' ? 'Analytics' : CATEGORIES[page] }}</h1>
    <p v-if="!hasTrained && page !== 'recovery' && page !== 'body'" class="panel">Your charts start with your first workout. Log one, or let your watch do it.</p>
    <AnalyticsOverview v-else-if="page === 'analytics'" :log="log" :all="all" :today="today" @show="emit('show', $event)" />
    <RecordList v-else-if="page === 'records'" :entries="log.entries" :days="all" @open="emit('open', $event)" />
    <template v-else>
      <!-- Stays under the header, as it counts for every chart on the page. -->
      <div class="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-10 -mx-1 grid grid-cols-[repeat(auto-fit,minmax(min(4.5rem,100%),1fr))] gap-2 bg-page px-1 py-2" role="radiogroup" aria-label="How far back">
        <label
          v-for="range in RANGES"
          :key="range.weeks"
          class="choice range-choice press relative flex min-h-12 items-center justify-center rounded-2xl px-1 text-center font-semibold"
        >
          <input class="sr-only" type="radio" name="range" :value="range.weeks" :checked="weeks === range.weeks" @change="weeks = range.weeks" />
          {{ range.label }}
        </label>
      </div>
      <TrainingCharts v-if="page === 'training'" v-bind="charts" :all="all" :weeks="weeks" />
      <RunCharts v-else-if="page === 'running'" v-bind="charts" />
      <StrengthCharts v-else-if="page === 'strength'" v-bind="charts" />
      <BodyCharts v-else-if="page === 'body'" :body="log.body" :from="start" :today="today" />
      <RecoveryCharts v-else :nights="log.nights" :from="start" :today="today" />
      <StepsChart v-if="page === 'training'" :body="log.body" :from="start" :today="today" />
      <GarminCharts v-if="GARMIN[page]" :body="log.body" :about="GARMIN[page]!" :from="start" :today="today" />
    </template>
  </section>
</template>
