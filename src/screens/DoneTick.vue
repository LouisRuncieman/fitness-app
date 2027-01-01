<script setup lang="ts">
/** The one mark of a day: a solid circle for the whole session, a dotted one for the minimum only. */
defineProps<{ full: boolean }>()
</script>

<template>
  <svg class="done-tick fill-none" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle v-if="full" cx="12" cy="12" r="12" fill="currentColor" />
    <circle v-else cx="12" cy="12" r="10.8" pathLength="96" stroke="currentColor" stroke-width="2" stroke-dasharray="0.1 7.9" />
    <path d="M7.2 12.5l3.4 3.4L17 8.7" :class="full ? 'on-full' : 'stroke-current'" stroke-width="2.2" />
  </svg>
</template>
