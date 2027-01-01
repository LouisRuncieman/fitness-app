<script setup lang="ts">
/** Named amounts side by side. The name and the number are always written, so the colour is only a reminder. */
defineProps<{ rows: { label: string; text: string; share: number; color?: string }[]; outlined?: boolean }>()
</script>

<template>
  <ul class="space-y-3">
    <li v-for="row in rows" :key="row.label">
      <p class="flex flex-wrap justify-between gap-x-3">
        <span>{{ row.label }}</span>
        <span class="font-semibold tabular-nums">{{ row.text }}</span>
      </p>
      <div class="mt-1 h-3 overflow-hidden rounded-r bg-page">
        <!-- The colours of the types are too bright for a light card without an outline. -->
        <div class="h-full rounded-r" :class="{ 'border-2 border-ink': outlined && row.share > 0 }" :style="{ width: `${row.share * 100}%`, background: row.color ?? 'var(--accent)' }" />
      </div>
    </li>
  </ul>
</template>
