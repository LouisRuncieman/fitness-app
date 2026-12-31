<script setup lang="ts">
/** A small, plain icon in the colour of the text beside it. */
defineProps<{ name: keyof typeof ICONS }>()
</script>
<script lang="ts">
import type { TrainingType } from '../program/program'

/** Lines on a grid of 24. */
const ICONS: Record<TrainingType | 'goal' | 'streak' | 'sleep' | 'status' | 'week' | 'battery' | 'vo2', string> = {
  // A shoe.
  running: 'M3 7c2 1.5 4 1 5.5-1.5L10 5c2 4 5 6 8.5 6.8 2 .5 3 2.2 3 5.2H3c-.8-3.5-.8-7 0-10zM11.5 9.5l2-1.5',
  // A barbell.
  powerlifting: 'M2 12h20M5 9v6M8 6v12M16 6v12M19 9v6',
  // Rings.
  calisthenics: 'M6.5 3v9M17.5 3v9M6.5 12a3.5 3.5 0 1 0 .01 0M17.5 12a3.5 3.5 0 1 0 .01 0',
  // A dumbbell.
  bodybuilding: 'M9 12h6M4 8h5v8H4zM15 8h5v8h-5z',
  // A lotus.
  yoga: 'M12 20C7 15 7 9 12 4c5 5 5 11 0 16zM12 20C7 20 3 17 2 11c2 0 4 .6 5.7 1.7M12 20c5 0 9-3 10-9-2 0-4 .6-5.7 1.7',
  // A kettlebell.
  conditioning: 'M8.5 10.5L7.5 6C7 4 8 3 9.5 3h5C16 3 17 4 16.5 6l-1 4.5M12 9.5a6.5 6.5 0 0 1 4.5 11h-9A6.5 6.5 0 0 1 12 9.5z',
  // A flag.
  goal: 'M6 21V4M6 5h12l-3 4 3 4H6',
  // A flame.
  streak: 'M13 2c.5 5 6 7 6 12.5a7 7 0 0 1-14 0C5 11 7.5 9.5 8 7c1.5 1 2 2.5 2 4 2-2 3.5-5 3-9z',
  // A moon.
  sleep: 'M10 3a9 9 0 1 0 11 11A8 8 0 0 1 10 3z',
  // A gauge.
  status: 'M4 18a9 9 0 1 1 16 0M12 15l4-6',
  // A calendar.
  week: 'M4 6h16v14H4zM4 11h16M8 3v4M16 3v4',
  // A bolt.
  battery: 'M13 3L5 14h6l-1 7 8-11h-6z',
  // Lungs.
  vo2: 'M12 3v9M12 10l-3 2M12 10l3 2M9 7C5 8 3 13 3 18c0 3 6 3 6-1zM15 7c4 1 6 6 6 11 0 3-6 3-6-1z',
}
</script>

<template>
  <svg class="size-[1.25em] shrink-0 fill-none stroke-current stroke-[1.75]" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[name]" /></svg>
</template>
