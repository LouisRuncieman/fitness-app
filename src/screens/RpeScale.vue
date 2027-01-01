<script setup lang="ts">
import { rpeStyle } from '../log/exercise'

/** 1 to 10 in one row. Tapping the number it already has takes it away. */
defineProps<{ rpe?: string; of: string; disabled: boolean }>()
const emit = defineEmits<{ rate: [rpe: number | undefined] }>()
</script>

<template>
  <div class="my-2 grid grid-cols-10 gap-1" role="group" :aria-label="`RPE of ${of}, from 1 to 10`">
    <button
      v-for="value in 10"
      :key="value"
      type="button"
      class="rpe press min-h-11 rounded-lg text-sm font-semibold"
      :class="{ 'outline-3 outline-ink': rpe === String(value) }"
      :style="rpeStyle(value)"
      :aria-pressed="rpe === String(value)"
      :aria-label="`RPE ${value}`"
      :disabled="disabled"
      @click="emit('rate', rpe === String(value) ? undefined : value)"
    >
      {{ value }}
    </button>
  </div>
</template>
