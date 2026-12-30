<script setup lang="ts">
/** The minimum as one big number, or the minutes done, inside a ring that fills up to the minimum. */
defineProps<{ minutes: number; done: number }>()
</script>

<template>
  <div class="relative size-28 shrink-0">
    <svg class="size-full -rotate-90 fill-none stroke-[9]" viewBox="0 0 100 100" aria-hidden="true">
      <circle class="stroke-line" cx="50" cy="50" r="44" />
      <circle class="ring stroke-accent" cx="50" cy="50" r="44" pathLength="100" :stroke-dasharray="`${done * 100} ${100 - done * 100}`" />
    </svg>
    <p class="absolute inset-0 grid place-content-center text-center">
      <span class="font-display leading-none" :class="minutes > 99 ? 'text-3xl' : 'text-5xl'">{{ minutes }}</span>
      <span class="text-xs font-semibold">minutes</span>
    </p>
  </div>
</template>
