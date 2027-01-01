<script setup lang="ts">
import type { TrainingType } from '../program/program'

defineProps<{ type: TrainingType }>()

const range = (count: number) => Array.from({ length: count }, (_, i) => i)
/** The icons of LineIcon.vue, larger and repeated. The widgets draw the same (TypePattern.java). */
const paths: Record<TrainingType, string> = {
  // Waves, like a route.
  running: range(6).map((i) => `M${60 + i * 27} 130C${60 + i * 27} 60 ${114 + i * 27} 60 ${114 + i * 27} -10`).join(''),
  // Plates on a bar, seen from the end.
  powerlifting: [22, 46, 70, 94, 118].map((r) => `M${180 - r} 10a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`).join(''),
  // Straight bars.
  calisthenics: range(6).map((i) => `M${60 + i * 27} 130L${114 + i * 27} -10`).join(''),
  // The old name for the same.
  bodybuilding: [22, 46, 70, 94, 118].map((r) => `M${180 - r} 10a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`).join(''),
  // Nested petals.
  yoga: [36, 66, 96, 126, 156].map((h) => `M140 130c${-0.49 * h} ${-0.29 * h} ${-0.44 * h} ${-0.68 * h} 0 ${-h}c${0.44 * h} ${0.32 * h} ${0.49 * h} ${0.71 * h} 0 ${h}`).join(''),
  // Zigzags.
  conditioning: range(6).map((i) => `M70 ${i * 26}l24 -24l24 24l24 -24l24 24l24 -24l24 24`).join(''),
}
</script>

<template>
  <svg
    class="pattern pointer-events-none absolute inset-0 size-full fill-none stroke-[10]"
    viewBox="0 0 200 120"
    preserveAspectRatio="xMaxYMin slice"
    aria-hidden="true"
  >
    <path :d="paths[type]" />
  </svg>
</template>
