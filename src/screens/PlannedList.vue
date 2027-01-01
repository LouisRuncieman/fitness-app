<script setup lang="ts">
import { computed } from 'vue'
import { formatExercise, type Exercise } from '../log/exercise'
import type { LastTime } from '../log/history'
import LineIcon from './LineIcon.vue'

/** The part of the log still to be filled in: the planned exercises, each ready to log. */
const props = defineProps<{
  title: string
  plans: Exercise[]
  /** The planned ones that will not be done. */
  skipped: Exercise[]
  last: (name: string) => LastTime | undefined
  /** Whether it can be logged without filling in numbers. */
  canTick: (plan: Exercise) => boolean
  disabled: boolean
  /** Something is open for editing, here or elsewhere. */
  editing: boolean
  /** The exercise the editor slot belongs to. */
  editorFor?: Exercise
}>()
const emit = defineEmits<{ did: [plan: Exercise, isChanged: boolean]; didAll: []; skip: [plan: Exercise]; unskip: [plan: Exercise] }>()

const ready = computed(() => props.plans.filter(props.canTick).length)

const lastText = (name: string) => {
  const last = props.last(name)
  return last && (last.exercises.map((done) => formatExercise({ ...done, name: '' })).filter(Boolean).join(', ') || 'no numbers')
}
</script>

<template>
  <div>
    <template v-if="plans.length > 0">
      <h3 class="font-semibold">{{ title }}</h3>
      <ul class="divide-y divide-line" aria-label="Planned, not done yet">
        <li v-for="(plan, index) in plans" :key="index" class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
          <!-- Muted, with an empty dashed edge: filled in already, but not in the log. -->
          <div class="flex-[1_1_7rem] border-l-2 border-dashed border-muted pl-3 text-muted">
            <p class="log-text">{{ formatExercise(plan) }}</p>
            <p v-if="lastText(plan.name)" class="text-sm">Last time: {{ lastText(plan.name) }}</p>
          </div>
          <div v-if="!editing" class="ml-auto flex shrink-0">
            <button type="button" class="icon-button" :disabled="disabled" :aria-label="`Did it: ${plan.name}`" @click="emit('did', plan, false)"><LineIcon name="tick" /></button>
            <button type="button" class="icon-button" :disabled="disabled" :aria-label="`Not doing: ${plan.name}`" @click="emit('skip', plan)"><LineIcon name="cross" /></button>
            <button type="button" class="icon-button" :disabled="disabled" :aria-label="`Change: ${plan.name}`" @click="emit('did', plan, true)"><LineIcon name="edit" /></button>
          </div>
          <slot v-if="editorFor === plan" name="editor" />
        </li>
      </ul>
      <button v-if="!editing && ready > 1" class="button mt-1 w-full" :disabled="disabled" @click="emit('didAll')">Did {{ ready === plans.length ? 'all' : 'these' }} {{ ready }} as planned</button>
    </template>
    <ul v-if="skipped.length > 0" class="text-sm text-muted" :class="{ 'mt-3': plans.length > 0 }" aria-label="Not doing">
      <li v-for="(plan, index) in skipped" :key="index" class="flex items-center justify-between gap-3">
        <span class="log-text">Not doing: {{ formatExercise(plan) }}</span>
        <button v-if="!editing" type="button" class="press min-h-12 shrink-0 px-2 font-semibold" :disabled="disabled" :aria-label="`Undo not doing: ${plan.name}`" @click="emit('unskip', plan)">Undo</button>
      </li>
    </ul>
  </div>
</template>
