<script setup lang="ts">
import type { TrainingType } from '../program/program'

defineProps<{ type: TrainingType }>()

const range = (count: number) => Array.from({ length: count }, (_, i) => i)
const paths: Record<TrainingType, string> = {
  // Waves, like a route.
  running: range(5).map((i) => `M${40 + i * 30} -10C${40 + i * 30} 60 ${110 + i * 30} 50 ${110 + i * 30} 130`).join(''),
  // Plates on a bar, seen from the end.
  powerlifting: [22, 46, 70, 94, 118].map((r) => `M${180 - r} 10a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`).join(''),
  // Straight bars.
  calisthenics: range(6).map((i) => `M${60 + i * 28} -10L${110 + i * 28} 130`).join(''),
  // Stacked chevrons.
  bodybuilding: range(5).map((i) => `M80 ${10 + i * 26}L140 ${-20 + i * 26}L200 ${10 + i * 26}`).join(''),
  // Nested petals.
  yoga: [20, 42, 64, 86].map((r) => `M140 ${120 - r * 1.5}Q${140 + r * 1.3} ${120 - r * 0.3} 140 130Q${140 - r * 1.3} ${120 - r * 0.3} 140 ${120 - r * 1.5}`).join(''),
  // Jagged bursts of work.
  conditioning: range(5).map((i) => `M70 ${i * 26}l26 -22l26 22l26 -22l26 22l26 -22`).join(''),
}
</script>

<template>
  <svg
    class="pointer-events-none absolute inset-0 size-full fill-none stroke-current stroke-[11] opacity-[0.17]"
    viewBox="0 0 200 120"
    preserveAspectRatio="xMaxYMin slice"
    aria-hidden="true"
  >
    <path :d="paths[type]" />
  </svg>
</template>
