<script setup lang="ts">
import { computed } from 'vue'
import { knownOf, MEASURE_KEYS, MEASURES, type MeasureKey } from '../body/measures'
import type { BodyDay } from '../log/log'
import { addDays, axisDate, formatDate } from '../program/program'
import { mean, weeksFrom } from '../progress/days'
import TrendChart, { weekLabel, type Point } from './TrendChart.vue'

const props = defineProps<{ body: ReadonlyMap<string, BodyDay>; from: string; today: string }>()

const WEEKLY_FROM = 28
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

/** One chart for each thing that was measured in this time. */
const charts = computed(() =>
  MEASURE_KEYS.flatMap((key: MeasureKey) => {
    const measure = MEASURES[key]
    const known = knownOf(props.body, key, props.today).filter(({ date }) => date >= props.from)
    if (known.length === 0) return []
    const first = known[0]!.date
    const length = daysBetween(first, props.today)
    const point = (label: string, value: number | undefined): Point => ({ label, value, text: value === undefined ? '' : measure.format(value) })
    /** Without today, which is not over. */
    const averageOf = (from: string, to: string) => mean(known.flatMap(({ date, value }) => (date >= from && date <= to && (!measure.isTotal || date < props.today) ? [value] : [])))
    const isWeekly = measure.isTotal && length >= WEEKLY_FROM
    const points = !measure.isTotal
      ? // Measured now and then, so the line goes from one to the next.
        known.map(({ date, value }): Point => ({ ...point(formatDate(date, props.today), value), at: length > 0 ? daysBetween(first, date) / length : 0.5 }))
      : isWeekly
        ? weeksFrom(first, props.today).map((week) => point(weekLabel(week, props.today), averageOf(week.from, week.to)))
        : Array.from({ length: length + 1 }, (_, index) => addDays(first, index)).map((date) => point(formatDate(date, props.today), props.body.get(date)?.[key]))
    const average = averageOf(first, props.today)
    return [
      {
        key,
        title: measure.isTotal ? `${measure.title}, ${isWeekly ? 'average day of each week' : 'each day'}` : measure.title,
        kind: measure.isTotal ? ('bars' as const) : ('line' as const),
        points,
        ends: [axisDate(first, props.today), 'Today'] as [string, string],
        format: measure.format,
        average,
        about: measure.about,
      },
    ]
  }),
)

/** The card on Home that leads to a chart, where its name is not the same. */
const CARD_OF: Partial<Record<string, string>> = { systolic: 'pressure', diastolic: 'pressure', oxygen: 'breaths' }
</script>

<template>
  <p v-if="charts.length === 0" class="panel">Nothing measured in this time. Weight, blood pressure, calories and the rest show up here once Garmin or Health Connect has them.</p>
  <div v-for="chart in charts" :key="chart.key" class="panel" :data-graph="CARD_OF[chart.key] ?? chart.key">
    <TrendChart :title="chart.title" :kind="chart.kind" :points="chart.points" :ends="chart.ends" :format="chart.format" :average="chart.average">
      <p class="mt-2 text-sm text-muted">{{ chart.about }}</p>
    </TrendChart>
  </div>
</template>
