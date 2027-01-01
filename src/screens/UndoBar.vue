<script setup lang="ts">
/** What was just deleted, at the bottom of the screen for as long as it can be brought back. */
defineProps<{ text: string; disabled?: boolean }>()
const emit = defineEmits<{ undo: [] }>()
</script>

<template>
  <div class="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex min-h-12 items-center justify-between gap-3 rounded-full bg-ink pr-2 pl-5 text-sm text-page" role="status">
    <span class="truncate">{{ text }}</span>
    <button type="button" class="press min-h-12 shrink-0 px-4 font-semibold underline" :disabled="disabled" @click="emit('undo')">Undo</button>
  </div>
</template>
