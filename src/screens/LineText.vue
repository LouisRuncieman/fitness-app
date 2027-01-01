<script setup lang="ts">
import type { Line } from '../notifications/lines'
import type { TrainingType } from '../program/program'

/** One large mark in the colour of the day's training stands for the quotation marks. On that colour itself, everything is in the colour of the text. */
defineProps<{ line: Line; quoteClass: string; type?: TrainingType; onColour?: boolean }>()
</script>

<template>
  <figure class="flex gap-3">
    <span class="quote-mark font-display" :style="{ color: onColour ? 'inherit' : type ? `var(--${type})` : 'var(--accent)' }" aria-hidden="true">“</span>
    <div class="min-w-0">
      <component :is="line.by ? 'blockquote' : 'p'" :class="quoteClass">{{ line.text.replace('--', ' ') }}</component>
      <figcaption v-if="line.by" class="mt-1 text-sm" :class="{ 'text-muted': !onColour }">{{ line.by }}</figcaption>
    </div>
  </figure>
</template>
