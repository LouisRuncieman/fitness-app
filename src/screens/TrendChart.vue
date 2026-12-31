<script lang="ts">
import { formatShortDate } from '../program/program'

/** The week that is not over yet must not look like a bad one. */
export const weekLabel = ({ from, to }: { from: string; to: string }, today: string) =>
  to === today ? 'This week so far' : `${formatShortDate(from)} to ${formatShortDate(to)}`
</script>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { scaleFor } from '../progress/scale'

export interface Point {
  /** When, in full. */
  label: string
  /** Undefined if there is nothing for this one. */
  value: number | undefined
  /** The value in words. */
  text: string
  /** From 0 to 1, for points that are not evenly spread. */
  at?: number
  /** What is usual for this one. */
  range?: { low: number; high: number }
}

const props = defineProps<{
  title: string
  kind: 'bars' | 'line'
  points: Point[]
  /** Under the first and last point. */
  ends: [string, string]
  goal?: { value: number; label: string }
  format: (value: number) => string
  /** Low values at the top, for pace. */
  lowIsBetter?: boolean
  steps?: number[]
  /** The point to start on, if it is not the latest. */
  first?: number
}>()

const chosen = ref<number>()
// Another range has other points.
watch(
  () => props.points,
  () => (chosen.value = undefined),
)
const latest = computed(() => props.points.reduce((last, { value }, position) => (value === undefined ? last : position), -1))
const index = computed(() => chosen.value ?? props.first ?? latest.value)
const current = computed(() => props.points[index.value])

const scale = computed(() => {
  const values = props.points.flatMap(({ value, range }) => [value ?? [], range ? [range.low, range.high] : []].flat())
  if (props.goal) values.push(props.goal.value)
  return scaleFor(values, props.kind === 'bars', props.steps)
})
/** From the bottom, in %. */
const height = (value: number) => {
  const { low, high } = scale.value
  const share = high > low ? (value - low) / (high - low) : 0.5
  return (props.lowIsBetter ? 1 - share : share) * 100
}
const at = (point: Point, position: number) =>
  // A little in from the sides, so the dots stay whole.
  (point.at === undefined ? (position + 0.5) / props.points.length : 0.02 + point.at * 0.96) * 100

const marks = computed(() => props.points.map((point, position) => ({ ...point, position, x: at(point, position) })).filter((point) => point.value !== undefined))
// Broken where points are missing.
const line = computed(() => marks.value.map(({ x, value, position }, index, all) => `${position - 1 === all[index - 1]?.position ? 'L' : 'M'}${x} ${100 - height(value!)}`).join(''))
const usual = computed(() => {
  const known = marks.value.filter(({ range }) => range)
  if (known.length < 2) return ''
  const edge = (side: 'low' | 'high') => known.map(({ x, range }) => `${x} ${100 - height(range![side])}`)
  return `M${[...edge('high'), ...edge('low').reverse()].join('L')}Z`
})
const lines = computed(() => (props.lowIsBetter ? [...scale.value.ticks].reverse() : scale.value.ticks).map((value) => ({ value, y: height(value) })))

function choose(event: PointerEvent) {
  if (event.type === 'pointermove' && event.buttons === 0 && event.pointerType !== 'mouse') return
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const x = ((event.clientX - box.left) / box.width) * 100
  const nearest = [...marks.value].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]
  if (nearest) chosen.value = nearest.position
}

function step(by: number) {
  const place = marks.value.findIndex(({ position }) => position === index.value)
  chosen.value = marks.value[Math.min(marks.value.length - 1, Math.max(0, place + by))]?.position
}
</script>

<template>
  <figure class="min-w-0">
    <figcaption class="font-semibold">{{ title }}</figcaption>
    <template v-if="current">
      <p class="flex flex-wrap items-baseline gap-x-2" aria-hidden="true">
        <span class="font-display text-3xl">{{ current.text }}</span>
        <span class="text-sm text-muted">{{ current.label }}</span>
      </p>
      <div class="mt-3 flex gap-2">
        <div
          class="plot relative h-36 flex-1 touch-pan-y"
          role="slider"
          tabindex="0"
          :aria-label="title"
          aria-valuemin="1"
          :aria-valuemax="points.length"
          :aria-valuenow="index + 1"
          :aria-valuetext="`${current.label}: ${current.text}${current.range ? `, usual is ${format(current.range.low)} to ${format(current.range.high)}` : ''}`"
          @pointerdown="choose"
          @pointermove="choose"
          @keydown.left.prevent="step(-1)"
          @keydown.right.prevent="step(1)"
        >
          <span v-for="{ value, y } in lines" :key="value" class="absolute inset-x-0 h-px bg-line" :style="{ bottom: `${y}%` }" />
          <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path v-if="usual" :d="usual" class="fill-line" />
            <path v-if="kind === 'line'" :d="line" class="fill-none stroke-accent" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
          </svg>
          <template v-if="kind === 'bars'">
            <span
              v-for="mark in marks"
              :key="mark.position"
              class="plot-bar"
              :class="{ 'is-chosen': mark.position === index }"
              :style="{ left: `${mark.x}%`, height: `${height(mark.value!)}%`, width: `min(1.5rem, calc(${100 / points.length}% - 2px))` }"
            />
          </template>
          <template v-else>
            <span
              v-for="mark in marks.filter(({ position }) => marks.length <= 24 || position === index)"
              :key="mark.position"
              class="plot-dot"
              :class="{ 'is-chosen': mark.position === index }"
              :style="{ left: `${mark.x}%`, bottom: `${height(mark.value!)}%` }"
            />
          </template>
          <template v-if="goal">
            <span class="absolute inset-x-0 border-t-[1.5px] border-dashed border-ink" :style="{ bottom: `${height(goal.value)}%` }" />
            <span class="absolute left-0 rounded-sm bg-card px-1 text-xs font-semibold" :style="{ bottom: `calc(${height(goal.value)}% + 3px)` }">{{ goal.label }}</span>
          </template>
        </div>
        <!-- The invisible copies give the column its width. -->
        <div class="relative text-xs text-muted" aria-hidden="true">
          <span v-for="{ value } in lines" :key="value" class="invisible block h-0">{{ format(value) }}</span>
          <span v-for="{ value, y } in lines" :key="value" class="absolute left-0 translate-y-1/2" :style="{ bottom: `${y}%` }">{{ format(value) }}</span>
        </div>
      </div>
      <p class="mt-2 flex justify-between gap-2 text-xs text-muted" aria-hidden="true"><span>{{ ends[0] }}</span><span>{{ ends[1] }}</span></p>
      <slot />
      <details class="text-sm">
        <summary class="flex min-h-12 cursor-pointer items-center font-semibold">All numbers</summary>
        <table class="w-full">
          <tbody>
            <tr v-for="mark in [...marks].reverse()" :key="mark.position" class="border-t border-line">
              <th class="py-2 pr-3 text-left font-normal" scope="row">{{ mark.label }}</th>
              <td class="py-2 text-right font-semibold tabular-nums">{{ mark.text }}</td>
            </tr>
          </tbody>
        </table>
      </details>
    </template>
  </figure>
</template>
