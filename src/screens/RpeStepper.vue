<script setup lang="ts">
import { rpeStyle } from '../log/exercise'

/** How hard it was. Small, because most exercises go without. Editing, it steps like the other numbers, and a tap on it takes it away. */
defineProps<{ rpe?: string; of: string; locked: boolean; disabled: boolean }>()
const emit = defineEmits<{ step: [by: number]; clear: [] }>()
</script>

<template>
  <span v-if="locked && rpe" class="rpe shrink-0 rounded-xl px-2.5 py-1 text-sm leading-tight font-semibold" :style="rpeStyle(rpe)">RPE {{ rpe }}</span>
  <button v-else-if="!locked && !rpe" type="button" class="press -my-1 min-h-11 shrink-0 px-1 text-sm font-semibold text-muted" :disabled="disabled" :aria-label="`Add an RPE to ${of}`" @click="emit('step', 0)">+ RPE</button>
  <div v-else-if="!locked" class="rpe flex h-9 shrink-0 items-stretch rounded-xl text-sm font-semibold" role="group" :aria-label="`RPE of ${of}`" :style="rpeStyle(rpe!)">
    <!-- Taller than they look, for the finger. -->
    <button type="button" class="press -my-1 w-8 text-xl disabled:opacity-30" :disabled="disabled || parseFloat(rpe!) <= 1" :aria-label="`RPE down: ${of}`" @click="emit('step', -1)">−</button>
    <button type="button" class="px-0.5" :disabled="disabled" :aria-label="`RPE ${rpe} of ${of}: take it away`" @click="emit('clear')">RPE {{ rpe }}</button>
    <button type="button" class="press -my-1 w-8 text-xl disabled:opacity-30" :disabled="disabled || parseFloat(rpe!) >= 10" :aria-label="`RPE up: ${of}`" @click="emit('step', 1)">+</button>
  </div>
</template>
