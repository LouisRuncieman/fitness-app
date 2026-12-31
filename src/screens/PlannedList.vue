<script setup lang="ts">
import { formatExercise, type Exercise } from '../log/exercise'
import type { LastTime } from '../log/history'

/** The planned exercises that are not logged yet, each with a button to log it. */
const props = defineProps<{
  title: string
  plans: Exercise[]
  last: (name: string) => LastTime | undefined
  disabled: boolean
  /** Something is open for editing, here or elsewhere. */
  editing: boolean
  /** The exercise the editor slot belongs to. */
  editorFor?: Exercise
}>()
const emit = defineEmits<{ did: [plan: Exercise] }>()

const lastText = (name: string) => {
  const last = props.last(name)
  return last && (last.exercises.map((done) => formatExercise({ ...done, name: '' })).filter(Boolean).join(', ') || 'no numbers')
}
</script>

<template>
  <div class="panel">
    <h2 class="font-display text-xl">{{ title }}</h2>
    <ul class="divide-y divide-line" aria-label="Planned, not done yet">
      <li v-for="(plan, index) in plans" :key="index" class="flex flex-wrap items-center justify-between gap-3 py-3 last:pb-0">
        <div class="flex-[1_1_9rem] text-muted">
          <p class="log-text">{{ formatExercise(plan) }}</p>
          <p v-if="lastText(plan.name)" class="text-sm">Last time: {{ lastText(plan.name) }}</p>
        </div>
        <button v-if="!editing" class="button-quiet shrink-0" :disabled="disabled" :aria-label="`Did it: ${plan.name}`" @click="emit('did', plan)">Did it</button>
        <slot v-if="editorFor === plan" name="editor" />
      </li>
    </ul>
  </div>
</template>
