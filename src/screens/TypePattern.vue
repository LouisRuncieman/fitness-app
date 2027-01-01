<script setup lang="ts">
import type { TrainingType } from '../program/program'
import { flower } from './flower'

defineProps<{ type: TrainingType }>()

const range = (count: number) => Array.from({ length: count }, (_, i) => i)
/** Lines that go up to the right carry on below the picture, for a card that opens. What would be seen of those on top is beside it. */
const lanes = (from: (x: number, y: number) => string, on: (x: number, y: number) => string) =>
  range(LANES).map((lane) => from(60 + lane * 27 - BELOW * 54, 130 + BELOW * 140) + range(BELOW + 1).map((up) => on(60 + lane * 27 - (BELOW - up) * 54, 130 + (BELOW - up) * 140)).join('')).join('')
const BELOW = 5
const LANES = 6 + BELOW * 2
/** The icons of LineIcon.vue, larger and repeated. The widgets draw the same (TypePattern.java). */
const paths: Record<TrainingType, string> = {
  // Waves, like a route.
  running: lanes((x, y) => `M${x} ${y}`, (x, y) => `C${x} ${y - 70} ${x + 54} ${y - 70} ${x + 54} ${y - 140}`),
  // Plates on a bar, seen from the end.
  powerlifting: [22, 46, 70, 94, 118].map((r) => `M${180 - r} 10a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`).join(''),
  // Straight bars.
  calisthenics: lanes((x, y) => `M${x} ${y}`, (x, y) => `L${x + 54} ${y - 140}`),
  // The old name for the same.
  bodybuilding: [22, 46, 70, 94, 118].map((r) => `M${180 - r} 10a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`).join(''),
  // The flower has a size of its own, below.
  yoga: '',
  // Zigzags.
  conditioning: range(32).map((i) => `M70 ${i * 26}l24 -24l24 24l24 -24l24 24l24 -24l24 24`).join(''),
}
</script>

<template>
  <div v-if="type === 'yoga'" class="pattern flower-box pointer-events-none absolute inset-0" aria-hidden="true">
    <svg class="pattern-middle is-flower"><path :d="flower(600)" /></svg>
  </div>
  <svg
    v-else
    class="pattern pointer-events-none absolute inset-0 size-full fill-none stroke-[10]"
    viewBox="0 0 200 120"
    preserveAspectRatio="xMaxYMin slice"
    aria-hidden="true"
  >
    <path :d="paths[type]" />
  </svg>
</template>
