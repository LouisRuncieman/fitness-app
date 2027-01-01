<script setup lang="ts">
import type { Line } from '../notifications/lines'
import type { TrainingType } from '../program/program'

/** One large mark in the colour of the day's training stands for the quotation marks. */
defineProps<{ line: Line; quoteClass: string; type?: TrainingType }>()
</script>

<template>
  <figure class="flex gap-3">
    <span class="quote-mark font-display" :style="{ color: type ? `var(--${type})` : 'var(--accent)' }" aria-hidden="true">“</span>
    <div class="min-w-0">
      <component :is="line.by ? 'blockquote' : 'p'" :class="quoteClass">{{ line.text.replace('--', ' ') }}</component>
      <figcaption v-if="line.by" class="mt-1 text-sm text-muted">{{ line.by }}</figcaption>
    </div>
  </figure>
</template>
