<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { rpeStyle, tidyRpe } from '../log/exercise'
import { programProgress } from '../log/history'
import { isWhole, type LogEntry } from '../log/log'
import { bareExercise } from '../program/bare'
import { schedule } from '../program/current'
import { lookUp } from '../program/program'
import settings from '../settings.json'
import { dayProgress, formatDuration } from '../watch/workout'
import DoneTick from './DoneTick.vue'
import GarminMark from './GarminMark.vue'
import LineIcon from './LineIcon.vue'
import QuarterRing from './QuarterRing.vue'
import SessionEffort from './SessionEffort.vue'

/** Whether it was done, then how long it took and the heart rate, then how hard it was. */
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
  /** The workout is being added or edited, so it stays open. */
  holdOpen?: boolean
}>()
const emit = defineEmits<{
  tick: [kind: 'minimum' | 'program']
  untick: [kind: 'minimum' | 'program']
  rate: [rpe: number | undefined]
  /** Into minimum mode, or back to the whole session. */
  mode: [isMinimum: boolean]
}>()

/** Undo is there for a while after a tick. After that, a tap on the tick brings it back. */
const OFFER_MS = 3 * 60_000
const offered = ref(false)
/** Right after the tick it is taken back with Undo. Asked for later, what is done is cleared. */
const word = ref('Undo')
let withdraw: ReturnType<typeof setTimeout> | undefined
function offer(isOffered: boolean, as = 'Clear') {
  word.value = as
  clearTimeout(withdraw)
  offered.value = isOffered
  if (isOffered) withdraw = setTimeout(() => (offered.value = false), OFFER_MS)
}
onUnmounted(() => clearTimeout(withdraw))
function tick(kind: 'minimum' | 'program') {
  offer(true, 'Undo')
  emit('tick', kind)
}

/** The workout itself, opened from its circle. */
const isOpen = ref(false)
const isShown = computed(() => isOpen.value || !!props.holdOpen)
/** What was written about the day’s workouts, on the card with them. */
const notes = computed(() => props.entries.filter(isWhole).flatMap(({ exercise }) => exercise?.notes?.trim() || []))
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
const hasTick = computed(() => isTicked.value || props.entries.some(({ program }) => program))
const whole = computed(() => programProgress(plan.value, props.entries))
/** The day's workouts as one: their time, and the average heart rate over those that have it. */
const workout = computed(() => {
  const watched = props.entries.flatMap(({ watch }) => watch ?? [])
  if (watched.length === 0) {
    // Typed in. In minimum mode the ring already counts it.
    const minutes = props.show === 'minimum' || (!plan.value && !whole.value.ticked) ? undefined : progress.value.minutes
    return minutes ? { time: `${minutes} min` } : undefined
  }
  const measured = watched.filter(({ heartRate }) => heartRate)
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
  const bpm = measured.length > 0 ? Math.round(sum(measured.map(({ heartRate, seconds }) => heartRate! * seconds)) / sum(measured.map(({ seconds }) => seconds))) : undefined
  // Health Connect is only read for what Garmin's app wrote there, so both came from Garmin.
  return { time: formatDuration(sum(watched.map(({ seconds }) => seconds))), bpm, isGarmin: true }
})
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
    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(5rem,100%),1fr))] gap-x-2 gap-y-5">
      <!-- The minutes are only counted out in minimum mode, and on a day with nothing planned. -->
      <div v-if="show === 'minimum' || (!plan && !whole.ticked)" class="goal flex flex-col items-center text-center">
        <QuarterRing v-if="showMinutes" :done="progress.done" @click="isTicked && offer(!offered)">
          <!-- Done, but nothing says for how long. -->
          <svg v-if="progress.done === 1 && progress.minutes === undefined" class="size-9 fill-none stroke-current stroke-[3.5]" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 6" /></svg>
          <template v-else>
            <span class="font-display leading-none" :class="'text-xl'">{{ progress.minutes ?? settings.minimumMinutes }}</span>
            <span class="text-xs leading-tight font-semibold">min</span>
          </template>
        </QuarterRing>
        <h2 class="my-2 font-display leading-tight">
          <button v-if="isTicked" type="button" class="tap press" :aria-expanded="offered" @click="offer(!offered)">{{ heading }}</button>
          <template v-else>{{ heading }}</template>
        </h2>
        <button v-if="progress.done < 1" class="button-quiet mt-auto px-3 text-sm" :disabled="disabled" @click="tick('minimum')">Tick it off</button>
        <button v-else-if="isTicked && offered" class="press mt-auto min-h-12 px-4 text-sm font-semibold" :aria-label="`${word} the minimum’s tick`" :disabled="disabled" @click="emit('untick', 'minimum')">{{ word }}</button>
      </div>
      <!-- One circle for the day: dotted for the minimum, solid for the session. -->
      <div v-else class="goal flex flex-col items-center text-center">
        <!-- A tick that was tapped in can be tapped to take it back. -->
        <button v-if="(whole.done || progress.done === 1) && hasTick" type="button" class="done-button press shrink-0 rounded-full" :aria-label="`${whole.done ? 'Done' : 'Minimum done'}: change`" :aria-expanded="offered" @click="offer(!offered)">
          <DoneTick class="size-18" :full="whole.done" />
        </button>
        <DoneTick v-else-if="whole.done || progress.done === 1" class="size-18 shrink-0" :full="whole.done" />
        <QuarterRing v-else :done="0">
          <span v-if="whole.total > 0" class="font-display text-xl" aria-hidden="true">{{ whole.logged }}/{{ whole.total }}</span>
          <LineIcon v-else class="size-8 text-line" name="tick" />
        </QuarterRing>
        <h2 class="my-2 font-display leading-tight">{{ whole.done ? 'Done' : progress.done === 1 ? 'Minimum done' : (progress.missing ? `${progress.missing} not logged` : whole.total > 0 ? 'Exercises done' : 'Session') }}</h2>
        <p v-if="whole.total > 0 && !whole.done" class="sr-only">{{ whole.logged }} of {{ whole.total }} exercises logged.</p>
        <button v-if="!whole.done" class="button-quiet mt-auto px-3 text-sm" :disabled="disabled" @click="tick('program')">Did it all</button>
        <button v-else-if="whole.ticked && offered" class="press mt-auto min-h-12 px-4 text-sm font-semibold" :aria-label="`${word} the program’s tick`" :disabled="disabled" @click="emit('untick', 'program')">{{ word }}</button>
        <button v-if="isTicked && offered && !whole.done" class="press min-h-12 px-4 text-sm font-semibold" :aria-label="`${word} the minimum’s tick`" :disabled="disabled" @click="emit('untick', 'minimum')">{{ word }}</button>
        <!-- A day gone by can still be ticked for its minimum. -->
        <button v-else-if="date < today && progress.done < 1" class="press min-h-12 px-4 text-sm font-semibold underline" :disabled="disabled" @click="tick('minimum')">Tick the minimum</button>
      </div>
      <div class="workout flex flex-col items-center text-center">
        <!-- Opens the workout below, to add it, write on it or change it. -->
        <button
          type="button"
          class="workout-button press grid size-18 shrink-0 place-content-center rounded-full leading-tight"
          :class="workout ? 'time-circle' : 'bg-page text-muted'"
          :aria-label="workout ? `Workout: ${workout.time}${workout.bpm ? `, ${workout.bpm} beats a minute on average` : ''}` : 'Workout: none yet'"
          :aria-expanded="isShown"
          @click="isOpen = !isOpen"
        >
          <template v-if="workout">
            <span class="font-display" :class="workout.time.length > 5 ? 'text-sm' : 'text-lg'">{{ workout.time }}</span>
            <span v-if="workout.bpm" class="flex items-center justify-center gap-0.5 text-xs font-semibold">
              <svg class="size-3 fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C5 15.5 2.5 12 2.5 8.5a4.9 4.9 0 0 1 9.5-1.8 4.9 4.9 0 0 1 9.5 1.8c0 3.5-2.5 7-9.5 12.5z" /></svg>
              {{ workout.bpm }} avg
            </span>
          </template>
          <span v-else class="font-display text-xl" aria-hidden="true">–</span>
        </button>
        <h2 class="my-2 flex items-center justify-center gap-1 font-display leading-tight">Time<template v-if="workout?.isGarmin"><span class="sr-only"> and heart rate from </span><GarminMark /></template></h2>
      </div>
      <!-- Not a goal but a measure, so it has no ring. -->
      <div class="goal flex flex-col items-center text-center">
        <!-- Once it is filled in, a tap opens the scale below it, and another closes it. -->
        <component
          :is="rated === undefined ? 'p' : 'button'"
          :type="rated === undefined ? undefined : 'button'"
          class="grid size-18 shrink-0 place-content-center rounded-full font-display text-xl"
          :class="rated === undefined ? 'bg-page text-muted' : 'rpe press'"
          :style="rated === undefined ? undefined : rpeStyle(rated)"
          :disabled="rated === undefined ? undefined : disabled"
          :aria-label="rated === undefined ? undefined : `Session RPE ${tidyRpe(rated)}: change`"
          :aria-expanded="rated === undefined ? undefined : scaleOpen"
          @click="rated !== undefined && (editing = !editing)"
          >{{ rated === undefined ? '–' : tidyRpe(rated) }}</component
        >
        <h2 class="my-2 font-display leading-tight"><abbr class="no-underline" title="How hard the session was, from 1 to 10">RPE</abbr></h2>
      </div>
    </div>
    <p v-for="(note, index) in notes" :key="index" class="log-text mt-3 px-2">{{ note }}</p>
    <div v-show="isShown" class="workout-open mt-4 border-t border-line px-2 pt-4"><slot name="workout" /></div>
    <template v-if="show === 'program' && !whole.done">
      <!-- A thumbs up, and no more: the whole session is what gets celebrated. -->
      <p v-if="progress.done === 1" class="mt-4 flex items-center gap-2 border-t border-line px-2 pt-3 text-sm font-semibold" role="status">
        <svg class="size-6 shrink-0 fill-none stroke-current stroke-[1.6]" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 11l3.6-8c1.9 0 3.1 1.5 2.7 3.4L13.7 10h5.7a1.8 1.8 0 0 1 1.7 2.3l-2.2 7.2A2 2 0 0 1 17 21H8zM3 11h5v10H3z" /></svg>
        Minimum done, good work. The rest is there if you’re up to it.
      </p>
      <button v-else class="press mt-2 min-h-12 w-full text-sm font-semibold underline" @click="emit('mode', true)">Low energy?</button>
    </template>
    <!-- It has served its purpose once either goal is reached. -->
    <div v-if="show !== 'program' && !whole.done && (progress.done < 1 || !showMinutes)" class="mt-4 border-t border-line px-2 pt-3 text-sm">
      <p v-if="bare"><span class="font-semibold">The minimum: {{ bare }}, {{ settings.minimumMinutes }} min</span><span class="mt-1 block text-muted">{{ minimum }}</span></p>
      <p v-else><span class="font-semibold">The minimum:</span> {{ minimum }}</p>
    </div>
    <button v-if="show === 'minimum'" class="press mt-2 min-h-12 w-full text-sm font-semibold underline" @click="emit('mode', false)">Back to the whole session</button>
    <SessionEffort v-if="scaleOpen" class="mt-4 border-t border-line px-2 pt-4" :rpe="rpe" :can-clear="!!canClear" :fallback="fallback" :disabled="!!disabled" @rate="rate" />
  </section>
</template>
