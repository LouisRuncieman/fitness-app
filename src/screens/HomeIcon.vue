<script setup lang="ts">
/** Says at a glance what a card on Home is about, in one of the app's colours. */
defineProps<{ name: keyof typeof ICONS }>()
</script>
<script lang="ts">
import type { TrainingType } from '../program/program'

/** Drawn on a grid of 24. Lines, unless they are filled. */
const ICONS: Record<'goal' | 'streak' | 'sleep' | 'status' | 'week' | 'battery' | 'vo2', { type: TrainingType; path: string; isFilled?: true }> = {
  // A flag.
  goal: { type: 'running', path: 'M6 21V4M6 5h12l-3 4 3 4H6' },
  // The same flame, moon and bolt as in StatWidgets.java.
  streak: { type: 'bodybuilding', isFilled: true, path: 'M13 1C14 7 21 9 20 16 19 21 15 23 12 23 8 23 4 20 4 15 4 11 7 9 7.5 6 9.5 7 10 9 10 11 12.5 9 13.5 5 13 1Z' },
  sleep: { type: 'conditioning', isFilled: true, path: 'M9 2C-1 6 0 22 12 22.5 17 22.5 21 19 22 14.5 13 18 5 11 9 2Z' },
  battery: { type: 'yoga', isFilled: true, path: 'M14 1 4 14H11L9 23 20 9H13Z' },
  // A gauge.
  status: { type: 'calisthenics', path: 'M4 18a9 9 0 1 1 16 0M12 15l4-6' },
  // A calendar.
  week: { type: 'powerlifting', path: 'M4 6h16v14H4zM4 11h16M8 3v4M16 3v4' },
  // Lungs.
  vo2: { type: 'running', path: 'M12 3v9M12 10l-3 2M12 10l3 2M9 7C5 8 3 13 3 18c0 3 6 3 6-1zM15 7c4 1 6 6 6 11 0 3-6 3-6-1z' },
}
</script>

<template>
  <span class="home-icon" :class="`type-${ICONS[name].type}`" aria-hidden="true">
    <svg class="size-5" :class="ICONS[name].isFilled ? 'fill-current' : 'fill-none stroke-current stroke-[2.4]'" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path :d="ICONS[name].path" /></svg>
  </span>
</template>
