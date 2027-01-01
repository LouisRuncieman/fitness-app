<script setup lang="ts">
/** The one mark of a day: a whole tick for the whole session, a dashed one for the minimum only. */
defineProps<{ full: boolean }>()
</script>

<template>
  <svg class="fill-none stroke-current stroke-[4]" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 6" :stroke-dasharray="full ? undefined : '0.5 6'" :stroke-linecap="full ? 'butt' : 'round'" /></svg>
</template>
