<script lang="ts">
import { addDays, axisDate, formatDate } from '../program/program'
import { weeksFrom } from '../progress/days'

const THIS_WEEK = 'This week so far'
/** The week that is not over yet must not look like a bad one. */
export const weekLabel = ({ from, to }: { from: string; to: string }, today: string) =>
  to === today ? THIS_WEEK : `${axisDate(from, today)} to ${axisDate(to, today)}`
/** A week that is short of days adds up to less, so it is left out of an average of sums. */
export const isPartWeek = ({ from, to }: { from: string; to: string }) => to < addDays(from, 6)

/** What a bar each is for: the days of a single week, or else the weeks. */
export function barsFrom(from: string, today: string): { each: 'day' | 'week'; spans: { from: string; to: string; label: string; partial: boolean }[] } {
  if (today > addDays(from, 6)) return { each: 'week', spans: weeksFrom(from, today).map((week) => ({ ...week, label: weekLabel(week, today), partial: isPartWeek(week) })) }
  const spans = []
  // A day without training is a day's zero, and counts in the average like any other.
  for (let day = from; day <= today; day = addDays(day, 1)) spans.push({ from: day, to: day, label: formatDate(day, today), partial: day === today })
  return { each: 'day', spans }
}
</script>

<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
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
  /** Not over yet, so it is left out of the average. The week that is not over needs no telling. */
  partial?: boolean
  /** The day of the workout this is, to open it from here. */
  date?: string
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
  /** What the number above the chart is. */
  summary?: 'average' | 'latest' | 'highest'
  /** The average, where the chart's page counts it its own way. */
  average?: number
  /** A value in words for that number, if the axis says it too briefly. */
  say?: (value: number) => string
  /** For the highest: the real one, where the points are averages that fall short of it. */
  peak?: string
  /** The heading above already says what this is. */
  untitled?: boolean
}>()

/** Given by a page whose charts can lead to a day. */
const openDay = inject<(date: string) => void>('openDay')
const chosen = ref<number>()
// Another range has other points.
watch(
  () => props.points,
  () => (chosen.value = undefined),
)
const latest = computed(() => props.points.reduce((last, { value }, position) => (value === undefined ? last : position), -1))
/** Where the keys start from, and what is read out. */
const index = computed(() => chosen.value ?? latest.value)
const current = computed(() => props.points[index.value])
/** Of the whole chart, so a tap on a day never changes it. */
const headline = computed(() => {
  const known = props.points.filter(({ value }) => value !== undefined)
  if (known.length === 0) return ''
  const kind = props.summary ?? 'average'
  if (kind === 'latest') return known.at(-1)!.text
  if (kind === 'highest') return props.peak ?? known.reduce((best, point) => (point.value! > best.value! ? point : best)).text
  const over = known.filter((point) => !(point.partial || point.label === THIS_WEEK))
  const values = (over.length > 0 ? over : known).map(({ value }) => value!)
  return (props.say ?? props.format)(props.average ?? values.reduce((sum, value) => sum + value, 0) / values.length)
})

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

/** The tapped point, with its value beside it. */
const picked = computed(() => marks.value.find(({ position }) => position === chosen.value))

function nearestTo(event: MouseEvent) {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const x = ((event.clientX - box.left) / box.width) * 100
  return [...marks.value].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]
}

/** How far a finger goes sideways before it is a slide and not a tap. */
const SLOP_PX = 6
let from: { x: number; y: number } | undefined
let slid = false
function press(event: PointerEvent) {
  slid = false
  from = { x: event.clientX, y: event.clientY }
}
function slide(event: PointerEvent) {
  if (!from) return
  const across = Math.abs(event.clientX - from.x)
  // Up and down is the page scrolling, which highlights nothing.
  if (!slid && (across < SLOP_PX || across < Math.abs(event.clientY - from.y) * 1.5)) return
  if (!slid) (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
  slid = true
  chosen.value = nearestTo(event)?.position
}
const release = () => (from = undefined)

/** On a click, which the browser leaves out when the finger scrolled. */
function choose(event: MouseEvent) {
  // A mouse clicks after a drag as well.
  if (slid) return void (slid = false)
  const nearest = nearestTo(event)
  // A tap on the picked one puts it away.
  if (nearest) chosen.value = nearest.position === chosen.value ? undefined : nearest.position
}

function step(by: number) {
  const place = marks.value.findIndex(({ position }) => position === index.value)
  chosen.value = marks.value[Math.min(marks.value.length - 1, Math.max(0, place + by))]?.position
}
</script>

<template>
  <figure class="min-w-0">
    <figcaption class="font-semibold" :class="{ 'sr-only': untitled }">{{ title }}</figcaption>
    <template v-if="current">
      <p class="flex flex-wrap items-baseline gap-x-2" aria-hidden="true">
        <span class="headline font-display text-2xl">{{ headline }}</span>
        <span class="text-sm text-muted">{{ summary ?? 'average' }}</span>
      </p>
      <div class="mt-14 flex gap-2">
        <div
          class="plot relative h-36 flex-1 touch-pan-y"
          role="slider"
          tabindex="0"
          :aria-label="title"
          aria-valuemin="1"
          :aria-valuemax="points.length"
          :aria-valuenow="index + 1"
          :aria-valuetext="`${current.label}: ${current.text}${current.range ? `, usual is ${format(current.range.low)} to ${format(current.range.high)}` : ''}`"
          @click="choose"
          @pointerdown="press"
          @pointermove="slide"
          @pointerup="release"
          @pointercancel="release"
          @keydown.left.prevent="step(-1)"
          @keydown.right.prevent="step(1)"
          @keydown.esc="chosen = undefined"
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
              :class="{ 'is-chosen': mark.position === chosen }"
              :style="{ left: `${mark.x}%`, height: `${height(mark.value!)}%`, width: `min(1.5rem, calc(${100 / points.length}% - 2px))` }"
            />
          </template>
          <template v-else>
            <span
              v-for="mark in marks.filter(({ position }) => marks.length <= 24 || position === chosen)"
              :key="mark.position"
              class="plot-dot"
              :class="{ 'is-chosen': mark.position === chosen }"
              :style="{ left: `${mark.x}%`, bottom: `${height(mark.value!)}%` }"
            />
          </template>
          <template v-if="goal">
            <span class="absolute inset-x-0 border-t-[1.5px] border-dashed border-ink" :style="{ bottom: `${height(goal.value)}%` }" />
            <span class="absolute left-0 rounded-sm bg-card px-1 text-xs font-semibold" :style="{ bottom: `calc(${height(goal.value)}% + 3px)` }">{{ goal.label }}</span>
          </template>
          <!-- Just above what was tapped, and turned inwards near the sides. -->
          <span
            v-if="picked"
            class="plot-value"
            :style="{ left: `${picked.x}%`, bottom: `calc(${height(picked.value!)}% + 10px)`, translate: picked.x < 30 ? '-0.75rem' : picked.x > 70 ? 'calc(-100% + 0.75rem)' : '-50%' }"
            aria-hidden="true"
          >
            <strong class="block text-sm">{{ picked.text }}</strong>
            <span class="block">{{ picked.label }}</span>
          </span>
        </div>
        <!-- The invisible copies give the column its width. -->
        <div class="relative text-xs text-muted" aria-hidden="true">
          <span v-for="{ value } in lines" :key="value" class="invisible block h-0">{{ format(value) }}</span>
          <span v-for="{ value, y } in lines" :key="value" class="absolute left-0 translate-y-1/2" :style="{ bottom: `${y}%` }">{{ format(value) }}</span>
        </div>
      </div>
      <p class="mt-2 flex justify-between gap-2 text-xs text-muted" aria-hidden="true"><span>{{ ends[0] }}</span><span>{{ ends[1] }}</span></p>
      <button v-if="openDay && picked?.date" class="press mt-2 flex min-h-12 w-full items-center justify-center rounded-full border-2 border-line text-sm font-semibold" @click="openDay(picked.date)">
        Open {{ formatDate(picked.date) }}
      </button>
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
