<script setup lang="ts">
import { computed, ref } from 'vue'
import { tidyRpe } from '../log/exercise'
import { programProgress } from '../log/history'
import type { LogEntry } from '../log/log'
import { bareExercise } from '../program/bare'
import { schedule } from '../program/current'
import { lookUp } from '../program/program'
import settings from '../settings.json'
import { dayProgress } from '../watch/workout'
import QuarterRing from './QuarterRing.vue'
import SessionEffort from './SessionEffort.vue'

/** Two goals, the minimum and the whole program, and beside them how hard it was. */
const props = defineProps<{
  date: string
  today: string
  entries: LogEntry[]
  rpe?: number
  canClear?: boolean
  /** The average RPE of the exercises. */
  fallback?: number
  disabled?: boolean
  /** Today's session is the goal, and the minimum is only shown once asked for. */
  show?: 'program' | 'minimum'
}>()
const emit = defineEmits<{
  tick: [kind: 'minimum' | 'program']
  untick: [kind: 'minimum' | 'program']
  rate: [rpe: number | undefined]
  /** Into minimum mode, or back to the whole session. */
  mode: [isMinimum: boolean]
}>()

const editing = ref(false)
/** The rating outlives the workout it was about, but on an empty day it says nothing. */
const rated = computed(() => (props.entries.length > 0 ? props.rpe : undefined))
/** Open until it is filled in, because it is easily forgotten. */
const scaleOpen = computed(() => props.entries.length > 0 && (props.rpe === undefined || editing.value))
function rate(rpe: number | undefined) {
  editing.value = false
  emit('rate', rpe)
}

const plan = computed(() => {
  const result = lookUp(schedule.value, props.date)
  return result.kind === 'session' ? result.day : undefined
})
const minimum = computed(() => plan.value?.minimum ?? `Train for at least ${settings.minimumMinutes} minutes.`)
const bare = computed(() => bareExercise(plan.value))
// Not on competition day, whose minimum asks for no extra training.
const showMinutes = computed(() => new RegExp(`\\b${settings.minimumMinutes} min`).test(minimum.value))

const progress = computed(() => dayProgress(props.entries, settings.minimumMinutes))
const isTicked = computed(() => props.entries.some(({ minimum }) => minimum))
const whole = computed(() => programProgress(plan.value?.exercises ?? [], props.entries))
const heading = computed(() => {
  if (props.entries.length === 0) return 'Minimum'
  if (!showMinutes.value) return 'Logged'
  if (progress.value.done === 1) return 'Minimum done'
  if (progress.value.missing) return `${progress.value.missing} not logged`
  return `${settings.minimumMinutes - (progress.value.minutes ?? 0)} min to go`
})
</script>

<template>
  <section class="panel px-3" aria-label="Goals">
    <!-- Fewer beside each other only if large text leaves no room. -->
    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(5.5rem,100%),1fr))] gap-x-2 gap-y-5">
      <!-- With the program done and no time on record, the minimum still needs its tick. -->
      <div v-if="show !== 'program' || (whole.done && progress.done < 1)" class="goal flex flex-col items-center text-center">
        <QuarterRing v-if="showMinutes" :done="progress.done">
          <!-- Done, but nothing says for how long. -->
          <svg v-if="progress.done === 1 && progress.minutes === undefined" class="size-9 fill-none stroke-current stroke-[3.5]" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 6" /></svg>
          <template v-else>
            <span class="font-display leading-none" :class="(progress.minutes ?? 0) > 99 ? 'text-xl' : 'text-3xl'">{{ progress.minutes ?? settings.minimumMinutes }}</span>
            <span class="text-xs leading-tight font-semibold">min</span>
          </template>
        </QuarterRing>
        <h2 class="my-2 font-display leading-tight">{{ heading }}</h2>
        <button v-if="date <= today && progress.done < 1" class="button-quiet mt-auto px-3 text-sm" :disabled="disabled" @click="emit('tick', 'minimum')">Tick it off</button>
        <button v-else-if="isTicked" class="press mt-auto min-h-12 px-4 text-sm font-semibold" aria-label="Undo the minimum’s tick" :disabled="disabled" @click="emit('untick', 'minimum')">Undo</button>
      </div>
      <div v-if="show !== 'minimum' && (plan || whole.ticked)" class="goal flex flex-col items-center text-center">
        <QuarterRing :done="whole.done ? 1 : whole.total > 0 ? whole.logged / whole.total : 0">
          <span v-if="whole.total > 0 && !whole.done" class="font-display text-xl" aria-hidden="true">{{ whole.logged }}/{{ whole.total }}</span>
          <svg v-else class="size-9 fill-none stroke-[3.5]" :class="whole.done ? 'stroke-current' : 'stroke-line'" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 6" /></svg>
        </QuarterRing>
        <h2 class="my-2 font-display leading-tight">{{ whole.done ? 'Program done' : 'Program' }}</h2>
        <p v-if="whole.total > 0 && !whole.done" class="sr-only">{{ whole.logged }} of {{ whole.total }} exercises logged.</p>
        <button v-if="!whole.done && date <= today" class="button-quiet mt-auto px-3 text-sm" :disabled="disabled" @click="emit('tick', 'program')">Did it all</button>
        <button v-else-if="whole.ticked" class="press mt-auto min-h-12 px-4 text-sm font-semibold" aria-label="Undo the program’s tick" :disabled="disabled" @click="emit('untick', 'program')">Undo</button>
      </div>
      <!-- Not a goal but a measure, so it has no ring. -->
      <div v-if="date <= today" class="goal flex flex-col items-center text-center">
        <p class="grid size-18 shrink-0 place-content-center rounded-full bg-page font-display text-3xl" :class="{ 'text-muted': rated === undefined }">
          {{ rated === undefined ? '–' : tidyRpe(rated) }}
        </p>
        <h2 class="my-2 font-display leading-tight"><abbr class="no-underline" title="How hard the session was, from 1 to 10">RPE</abbr></h2>
        <button v-if="rated !== undefined && !editing" class="press mt-auto min-h-12 px-4 text-sm font-semibold" aria-label="Edit session RPE" :disabled="disabled" @click="editing = true">Edit</button>
      </div>
    </div>
    <template v-if="show === 'program' && !whole.done">
      <!-- A thumbs up, and no more: the whole session is what gets celebrated. -->
      <p v-if="progress.done === 1" class="mt-4 flex items-center gap-2 border-t border-line px-2 pt-3 text-sm font-semibold" role="status">
        <svg class="size-6 shrink-0 fill-none stroke-current stroke-[1.6]" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 11l3.6-8c1.9 0 3.1 1.5 2.7 3.4L13.7 10h5.7a1.8 1.8 0 0 1 1.7 2.3l-2.2 7.2A2 2 0 0 1 17 21H8zM3 11h5v10H3z" /></svg>
        <span class="min-w-0 flex-1">Minimum done, good work. The rest is there if you’re up to it.</span>
        <button v-if="isTicked" class="press min-h-12 shrink-0 px-2 underline" aria-label="Undo the minimum’s tick" :disabled="disabled" @click="emit('untick', 'minimum')">Undo</button>
      </p>
      <button v-else class="press mt-2 min-h-12 w-full text-sm font-semibold underline" @click="emit('mode', true)">Exhausted? Just the minimum</button>
    </template>
    <!-- It has served its purpose once either goal is reached. -->
    <div v-if="show !== 'program' && !whole.done && (progress.done < 1 || !showMinutes)" class="mt-4 border-t border-line px-2 pt-3 text-sm">
      <p v-if="bare"><span class="font-semibold">The minimum: {{ bare }}, {{ settings.minimumMinutes }} min</span><span class="mt-1 block text-muted">{{ minimum }}</span></p>
      <p v-else><span class="font-semibold">The minimum:</span> {{ minimum }}</p>
    </div>
    <button v-if="show === 'minimum'" class="press mt-2 min-h-12 w-full text-sm font-semibold underline" @click="emit('mode', false)">Back to the whole session</button>
    <SessionEffort v-if="scaleOpen" class="mt-4 border-t border-line px-2 pt-4" :rpe="rpe" :can-clear="!!canClear" :fallback="fallback" :disabled="!!disabled" @rate="rate" @cancel="editing = false" />
  </section>
</template>
