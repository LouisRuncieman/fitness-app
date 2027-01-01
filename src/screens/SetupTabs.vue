<script setup lang="ts">
import type { View } from '../navigation'

/** Program setup is one page: who it is for, the sessions of your own, and the program. */
defineProps<{ current: View }>()
const emit = defineEmits<{ choose: [view: View] }>()

const TABS: { view: View; label: string }[] = [
  { view: 'profile', label: 'About you' },
  { view: 'basics', label: 'Basics' },
  { view: 'program', label: 'New program' },
]
</script>

<template>
  <nav class="mb-3 grid grid-cols-3 gap-2" aria-label="Program setup">
    <button v-for="tab in TABS" :key="tab.view" class="press min-h-12 rounded-2xl px-2 text-sm font-semibold" :class="current === tab.view ? 'bg-ink text-page' : 'bg-card'" :aria-current="current === tab.view ? 'page' : undefined" @click="emit('choose', tab.view)">
      {{ tab.label }}
    </button>
  </nav>
</template>
