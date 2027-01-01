<script setup lang="ts">
/** A small icon in the colour of the text beside it. */
defineProps<{ name: keyof typeof ICONS }>()
</script>
<script lang="ts">
import type { TrainingType } from '../program/program'

/** On a grid of 24. Each training type has the lines of its own pattern (TypePattern.vue), and the rest are drawn in the same way. */
const ICONS: Record<TrainingType | 'goal' | 'streak' | 'sleep' | 'status' | 'week' | 'battery' | 'vo2' | 'steps' | 'weight' | 'pressure' | 'calories' | 'floors' | 'breaths' | 'tick' | 'cross' | 'edit' | 'note' | 'bin', string> = {
  // Waves.
  running: 'M3 21C3 12 10 12 10 3M9 21C9 12 16 12 16 3M15 21C15 12 22 12 22 3',
  // Plates on a bar, seen from the end.
  powerlifting: 'M2.5 12a9.5 9.5 0 1 0 19 0a9.5 9.5 0 1 0-19 0M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0',
  // Straight bars.
  calisthenics: 'M2 21L9 3M9 21L16 3M16 21L23 3',
  // Stacked chevrons.
  bodybuilding: 'M2.5 12a9.5 9.5 0 1 0 19 0a9.5 9.5 0 1 0-19 0M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0',
  // A flower.
  yoga: 'M9.4 12.4a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0M7.8 6.9C6.0 1.7 17.9 1.7 16.1 6.9C20.4 3.6 24.1 14.9 18.6 14.7C23.1 17.8 13.5 24.8 12.0 19.6C10.4 24.8 0.8 17.8 5.3 14.7C-0.1 14.9 3.5 3.6 7.8 6.9z',
  // Zigzags.
  conditioning: 'M2 8l5-5 5 5 5-5 5 5M2 15l5-5 5 5 5-5 5 5M2 22l5-5 5 5 5-5 5 5',
  // A flag in the wind.
  goal: 'M4 22V3M4 4C9 0 14 8 21 4M4 9.5C9 5.5 14 13.5 21 9.5M4 15C9 11 14 19 21 15',
  // A flame.
  streak: 'M13 1.5C14 8 21 9 20 15.5 19 20 15.5 22.5 12 22.5S4 20 4 14.5C4 11 7 9 7.5 6M12 11c.5 3 3.5 3.5 3.5 6.5a3.5 3.5 0 0 1-7 0C8.5 15 11 14 12 11z',
  // A moon.
  sleep: 'M10 2.5A10 10 0 1 0 21.5 14.5 9 9 0 0 1 10 2.5zM6.5 11.5a7 7 0 0 0 6.5 6.5',
  // Rising bars.
  status: 'M3 21L6 14M9 21L14 9M15 21L22 4',
  // Seven days.
  week: 'M4 10L7 2.5M9.5 10l3-7.5M15 10l3-7.5M2 21.5L5 14M7.5 21.5l3-7.5M13 21.5l3-7.5M18.5 21.5l3-7.5',
  // A battery.
  battery: 'M2 5.5h17v13H2zM22.5 9.5v5M6 15.5l2.5-7M11 15.5l2.5-7',
  // Stairs.
  steps: 'M1.5 14H7V8.5h5.5V3H18M4.5 21.5H11V16h5.5v-5.5h6',
  // Breaths.
  vo2: 'M2 6c4-5 6 5 10 0s6 5 10 0M2 12.5c4-5 6 5 10 0s6 5 10 0M2 19c4-5 6 5 10 0s6 5 10 0',
  // A scale, with its dial.
  weight: 'M3 3h18v18.5H3zM6.5 12a5.5 5.5 0 0 1 11 0zM12 12l2.5-4',
  // A heart, in a heart.
  pressure: 'M12 21.5C2 14 1.5 9 2.5 6.5 4.5 2 10 2 12 6.5 14 2 19.5 2 21.5 6.5 22.5 9 22 14 12 21.5zM12 15.5C8 12.5 7 11 7.5 9.5M12 15.5C16 12.5 17 11 16.5 9.5',
  // A spark.
  calories: 'M14 1.5L4.5 13.5H11L9 22.5 19.5 10H13z',
  // Chevrons up.
  floors: 'M4 9l8-6.5L20 9M4 15.5L12 9l8 6.5M12 15.5v7',
  // Air, going out.
  breaths: 'M2 8h11c5 0 5-6 1.5-6M2 13h16c5 0 5 7 1 7M2 18h8c4 0 4 4.5 1 4.5',
  // A tick, a cross and a pencil, for the buttons of a planned exercise.
  tick: 'M4 13l5 5L20 6',
  cross: 'M6 6l12 12M18 6L6 18',
  // Lines on a page, and a bin.
  note: 'M4 3h16v12l-6 6H4zM14 21v-6h6M8 8h8M8 12h5',
  bin: 'M3 6h18M9 6V3h6v3M5.5 6l1 15h11l1-15M10 10.5v6M14 10.5v6',
  edit: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19zM13.5 7l3.5 3.5',
}
</script>

<template>
  <svg class="size-[1em] shrink-0 fill-none stroke-current stroke-[2.6]" viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[name]" /></svg>
</template>
