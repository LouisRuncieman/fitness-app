<script setup lang="ts">
/** The minimum as one big number. A quarter of the ring is lit until something is logged, then all of it. */
defineProps<{ minutes: number; full: boolean }>()
</script>

<template>
  <div class="relative size-28 shrink-0">
    <svg class="size-full -rotate-90 fill-none stroke-[9]" viewBox="0 0 100 100" aria-hidden="true">
      <circle class="stroke-line" cx="50" cy="50" r="44" />
      <circle class="ring stroke-accent" cx="50" cy="50" r="44" pathLength="100" :stroke-dasharray="full ? '100 0' : '25 75'" />
    </svg>
    <p class="absolute inset-0 grid place-content-center text-center">
      <span class="font-display text-5xl leading-none">{{ minutes }}</span>
      <span class="text-xs font-semibold">minutes</span>
    </p>
  </div>
</template>
