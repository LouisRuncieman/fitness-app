<script setup lang="ts">
import { formatExercise, formatLoad, type Exercise } from '../log/exercise'
import LineIcon from './LineIcon.vue'

/** The moves of the minimum, one set or so of each. */
defineProps<{ moves: Exercise[]; anyOne: boolean; disabled: boolean }>()
const emit = defineEmits<{ did: [move: Exercise] }>()
</script>

<template>
  <div v-if="moves.length > 0" class="mt-3">
    <h3 class="text-sm font-semibold text-muted">{{ anyOne ? 'Any one of these will do' : 'A set or two of each' }}</h3>
    <ul class="divide-y divide-line">
      <li v-for="(move, index) in moves" :key="index" class="flex min-h-14 items-center justify-between gap-3 py-1">
        <span class="min-w-0">
          <span class="block font-semibold wrap-anywhere">{{ move.name }}</span>
          <span v-if="formatLoad({ ...move, sets: undefined })" class="block text-sm text-muted">{{ formatLoad({ ...move, sets: undefined }) }}</span>
        </span>
        <button type="button" class="press grid size-12 shrink-0 place-content-center" :aria-label="`Did ${formatExercise(move)}`" :disabled="disabled" @click="emit('did', move)"><LineIcon name="tick" /></button>
      </li>
    </ul>
  </div>
</template>
