<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { BodyDay } from '../log/log'
import { addDays, axisDate, formatDate } from '../program/program'
import { mean, weeksFrom } from '../progress/days'
import TrendChart, { weekLabel, type Point } from './TrendChart.vue'

const props = defineProps<{ body: ReadonlyMap<string, BodyDay>; from: string; today: string; find?: boolean }>()
const emit = defineEmits<{ found: [] }>()

const steps = computed(() => new Map([...props.body].flatMap(([date, { steps }]): [string, number][] => (steps !== undefined && date <= props.today ? [[date, steps]] : []))))
/** Before the first day with steps there was nothing to read. */
const from = computed(() => [props.from, [...steps.value.keys()].sort()[0] ?? props.today].sort().at(-1)!)
const dates = computed(() => {
  const list: string[] = []
  for (let date = from.value; date <= props.today; date = addDays(date, 1)) list.push(date)
  return list
})
const isDaily = computed(() => dates.value.length <= 28)
const text = (value: number) => Math.round(value).toLocaleString('en-GB')
/** Without today, which is not over. */
const averageOf = (list: string[]) => mean(list.filter((date) => date < props.today).flatMap((date) => steps.value.get(date) ?? []))
const points = computed((): Point[] => {
  const point = (label: string, value: number | undefined): Point => ({ label, value, text: value === undefined ? '' : text(value) })
  if (isDaily.value) return dates.value.map((date) => point(formatDate(date, props.today), steps.value.get(date)))
  return weeksFrom(from.value, props.today).map((week) => point(weekLabel(week, props.today), averageOf(dates.value.filter((date) => date >= week.from && date <= week.to))))
})
const average = computed(() => averageOf(dates.value))
const hasAny = computed(() => dates.value.some((date) => steps.value.has(date)))
const ends = computed((): [string, string] => [axisDate(from.value, props.today), 'Today'])

/** Asked for by name, from Home or a widget. */
const panel = ref<HTMLElement>()
watch(
  [() => props.find, panel],
  ([find, element]) => {
    if (!find || !element) return
    // After the page has started at its top.
    setTimeout(() => {
      element.scrollIntoView?.({ block: 'start' })
      emit('found')
    })
  },
  { immediate: true },
)
</script>

<template>
  <div v-if="hasAny" ref="panel" class="panel scroll-mt-[calc(8rem+env(safe-area-inset-top))]">
    <TrendChart :title="isDaily ? 'Steps each day' : 'Steps, average day of each week'" kind="bars" :points="points" :ends="ends" :format="text" :average="average">
      <p class="mt-2 text-sm text-muted">Walking does not count towards your daily minimum.</p>
    </TrendChart>
  </div>
</template>
