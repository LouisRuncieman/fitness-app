<script setup lang="ts">
/** A ring that fills up, around whatever says how far it is. */
defineProps<{ done: number }>()
</script>

<template>
  <div class="relative size-18 shrink-0">
    <svg class="size-full -rotate-90 fill-none stroke-[9]" viewBox="0 0 100 100" aria-hidden="true">
      <circle class="stroke-line" cx="50" cy="50" r="44" />
      <circle class="ring stroke-accent" cx="50" cy="50" r="44" pathLength="100" :stroke-dasharray="`${done * 100} ${100 - done * 100}`" />
    </svg>
    <div class="absolute inset-0 grid place-content-center text-center"><slot /></div>
  </div>
</template>
