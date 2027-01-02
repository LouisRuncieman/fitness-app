<script setup lang="ts">
import { computed } from 'vue'
import { formatExercise, type Exercise, type PlannedExercise } from '../log/exercise'
import { roundsFrom } from '../log/plan'
import type { LastTime } from '../log/history'
import LineIcon from './LineIcon.vue'

/** The part of the log still to be filled in: the planned exercises, each ready to log. */
const props = defineProps<{
  title: string
  plans: PlannedExercise[]
  /** The planned ones that will not be done. */
  skipped: Exercise[]
  last: (name: string) => LastTime | undefined
  /** Whether it can be logged without filling in numbers. */
  canTick: (plan: Exercise) => boolean
  disabled: boolean
  /** While the log is being edited, what is crossed off is still a plan. Otherwise it is what happened. */
  editing?: boolean
  /** For a day to come: only to see. */
  readOnly?: boolean
}>()
const emit = defineEmits<{ did: [plan: Exercise, isChanged: boolean]; didAll: []; skip: [plan: Exercise]; unskip: [plan: Exercise] }>()

const ready = computed(() => props.plans.filter(props.canTick).length)

const lastText = (name: string) => {
  const last = props.last(name)
  if (!last) return undefined
  const loads = last.exercises.map((done) => formatExercise({ ...done, name: '', notes: '' })).filter(Boolean).join(', ') || 'no numbers'
  const notes = [...new Set(last.exercises.flatMap(({ notes: note }) => note ?? []))].join(' · ')
  return notes ? `${loads} · “${notes}”` : loads
}
</script>

<template>
  <div>
    <template v-if="plans.length > 0">
      <h3 class="font-semibold">{{ title }}</h3>
      <ul class="divide-y divide-line" aria-label="Planned, not done yet">
        <li v-for="(plan, index) in plans" :key="index" class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3" :class="{ 'pl-3': plan.circuit }">
          <p v-if="plan.circuit && plan.circuit !== plans[index - 1]?.circuit" class="-ml-3 w-full text-sm font-semibold">Circuit{{ roundsFrom(plans, index) ? `, ${roundsFrom(plans, index)} rounds` : '' }}</p>
          <!-- Muted, with an empty dashed edge: filled in already, but not in the log. -->
          <div class="flex-[1_1_7rem] border-l-2 border-dashed border-muted pl-3 text-muted">
            <p class="log-text">{{ formatExercise(plan) }}</p>
            <p v-if="lastText(plan.name)" class="text-sm">Last time: {{ lastText(plan.name) }}</p>
          </div>
          <div v-if="!readOnly" class="ml-auto flex shrink-0">
            <button type="button" class="icon-button" :disabled="disabled" :aria-label="plan.circuit ? `Did the circuit with ${plan.name}` : `Did it: ${plan.name}`" @click="emit('did', plan, false)"><LineIcon name="tick" /></button>
            <button type="button" class="icon-button" :disabled="disabled" :aria-label="`Not doing: ${plan.name}`" @click="emit('skip', plan)"><LineIcon name="cross" /></button>
            <button type="button" class="icon-button" :disabled="disabled" :aria-label="`Change: ${plan.name}`" @click="emit('did', plan, true)"><LineIcon name="edit" /></button>
          </div>
        </li>
      </ul>
      <button v-if="ready > 1 && !readOnly" class="button mt-1 w-full" :disabled="disabled" @click="emit('didAll')">Did {{ ready === plans.length ? 'all' : 'these' }} {{ ready }} as planned</button>
    </template>
    <ul v-if="skipped.length > 0" class="text-sm text-muted" :class="{ 'mt-3': plans.length > 0 }" aria-label="Not doing">
      <li v-for="(plan, index) in skipped" :key="index" class="flex items-center justify-between gap-3">
        <span class="log-text">{{ editing ? 'Not doing' : 'Didn’t do' }}: {{ formatExercise(plan) }}</span>
        <button type="button" class="press min-h-12 shrink-0 px-2 font-semibold" :disabled="disabled" :aria-label="`Undo not doing: ${plan.name}`" @click="emit('unskip', plan)">Undo</button>
      </li>
    </ul>
  </div>
</template>
