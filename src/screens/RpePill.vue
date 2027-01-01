<script setup lang="ts">
import { rpeStyle } from '../log/exercise'

/** How hard it was, from green to red. Small, because most exercises go without. */
defineProps<{ rpe?: string; of: string; locked?: boolean; disabled: boolean; open?: boolean }>()
const emit = defineEmits<{ open: [] }>()
</script>

<template>
  <span v-if="locked && rpe" class="rpe shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold" :style="rpeStyle(rpe)">RPE {{ rpe }}</span>
  <!-- The space around it is for the finger. -->
  <button v-else-if="!locked" type="button" class="press -my-2.5 grid min-h-11 shrink-0 place-items-center text-sm font-semibold" :disabled="disabled" :aria-expanded="open" :aria-label="`RPE of ${of}${rpe ? `: ${rpe}` : ''}`" @click="emit('open')">
    <span class="rounded-full px-2.5 py-0.5" :class="rpe ? 'rpe' : 'text-muted'" :style="rpe ? rpeStyle(rpe) : undefined">{{ rpe ? `RPE ${rpe}` : '+ RPE' }}</span>
  </button>
</template>
