<script setup lang="ts">
import { computed } from 'vue'
import type { BodyDay } from '../log/log'
import { addDays, formatDate, formatShortDate } from '../program/program'
import { mean, weeksFrom } from '../progress/days'
import TrendChart, { weekLabel, type Point } from './TrendChart.vue'

const props = defineProps<{ body: ReadonlyMap<string, BodyDay>; from: string; today: string }>()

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
  if (isDaily.value) return dates.value.map((date) => point(formatDate(date), steps.value.get(date)))
  return weeksFrom(from.value, props.today).map((week) => point(weekLabel(week, props.today), averageOf(dates.value.filter((date) => date >= week.from && date <= week.to))))
})
const average = computed(() => averageOf(dates.value))
const hasAny = computed(() => dates.value.some((date) => steps.value.has(date)))
const ends = computed((): [string, string] => [formatShortDate(from.value), 'Today'])
</script>

<template>
  <div v-if="hasAny" class="panel">
    <TrendChart :title="isDaily ? 'Steps each day' : 'Steps, average day of each week'" kind="bars" :points="points" :ends="ends" :format="text">
      <p class="mt-2 text-sm text-muted"><template v-if="average !== undefined">{{ text(average) }} on an average day. </template>Walking does not count towards your daily minimum.</p>
    </TrendChart>
  </div>
</template>
