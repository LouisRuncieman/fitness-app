<script setup lang="ts">
import { wordsOf, type Line } from '../notifications/lines'

defineProps<{ line: Line; quoteClass: string }>()
</script>

<template>
  <figure>
    <component :is="line.by ? 'blockquote' : 'p'" :class="quoteClass">{{ wordsOf(line) }}</component>
    <figcaption v-if="line.by" class="mt-1 text-sm text-muted">{{ line.by }}</figcaption>
  </figure>
</template>
