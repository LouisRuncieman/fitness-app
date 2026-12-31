<script setup lang="ts">
import { computed } from 'vue'
import { formatExercise, type Exercise } from '../log/exercise'
import type { LastTime } from '../log/history'

/** The planned exercises that are not logged yet, each with a button to log it. */
const props = defineProps<{
  title: string
  plans: Exercise[]
  last: (name: string) => LastTime | undefined
  /** Whether it can be logged without filling in numbers. */
  canTick: (plan: Exercise) => boolean
  disabled: boolean
  /** Something is open for editing, here or elsewhere. */
  editing: boolean
  /** The exercise the editor slot belongs to. */
  editorFor?: Exercise
}>()
const emit = defineEmits<{ did: [plan: Exercise, isChanged: boolean]; didAll: [] }>()

const ready = computed(() => props.plans.filter(props.canTick).length)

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
        <div v-if="!editing" class="flex shrink-0 gap-2">
          <button v-if="canTick(plan)" class="press min-h-12 px-2 text-sm font-semibold underline" :disabled="disabled" :aria-label="`Change: ${plan.name}`" @click="emit('did', plan, true)">Change</button>
          <button class="button-quiet" :disabled="disabled" :aria-label="`Did it: ${plan.name}`" @click="emit('did', plan, false)">Did it</button>
        </div>
        <slot v-if="editorFor === plan" name="editor" />
      </li>
    </ul>
    <button v-if="!editing && ready > 1" class="button mt-3 w-full" :disabled="disabled" @click="emit('didAll')">Did {{ ready === plans.length ? 'all' : 'these' }} {{ ready }} as planned</button>
  </div>
</template>
