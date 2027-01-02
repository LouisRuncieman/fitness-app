<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { formatClock, phasesOf, type ClockSettings, type Mode, LEAD_IN } from '../tools/clock'
import { bringBack, change, countsRounds, isRunning, last, mark, moment, pause, reset, run, settings, shown, splits, start, unmark } from '../tools/runner'
import TimeKeypad from './TimeKeypad.vue'

const emit = defineEmits<{ leave: [] }>()

const modes: { mode: Mode; label: string; about: string }[] = [
  { mode: 'stopwatch', label: 'For time', about: 'A stopwatch. Counts up until you stop it, or until the time cap.' },
  { mode: 'amrap', label: 'AMRAP', about: 'As many rounds as possible before the time runs out.' },
  { mode: 'emom', label: 'EMOM', about: 'Every minute on the minute: start a new round each time it beeps, and rest with what is left.' },
  { mode: 'intervals', label: 'Intervals', about: 'Work, then rest, again and again. Tabata is 20 seconds on, 10 off, 8 rounds.' },
]

type Amount = Exclude<keyof ClockSettings, 'mode' | 'leadIn' | 'sound'>
interface Field {
  key: Amount
  label: string
  step: number
  min: number
  max: number
}
// Every time steps by the same, and any other is typed in.
const minutes = { step: 15, min: 15, max: 99 * 60 }
const rounds = { step: 1, min: 1, max: 99 }
const fields: Record<Mode, Field[]> = {
  stopwatch: [{ key: 'cap', label: 'Time cap', ...minutes, min: 0 }],
  amrap: [{ key: 'amrap', label: 'Time', ...minutes }],
  emom: [
    { key: 'every', label: 'Every', step: 15, min: 5, max: 600 },
    { key: 'everyRounds', label: 'Rounds', ...rounds },
  ],
  intervals: [
    { key: 'work', label: 'Work', step: 15, min: 5, max: 600 },
    { key: 'rest', label: 'Rest', step: 15, min: 0, max: 600 },
    { key: 'rounds', label: 'Rounds', ...rounds },
  ],
}

const isRounds = (key: Amount) => key === 'rounds' || key === 'everyRounds'
/** The time being typed in. */
const typing = ref<Amount>()
watch(() => settings.value.mode, () => (typing.value = undefined))
function type(field: Field, seconds: number) {
  change({ [field.key]: seconds })
  typing.value = undefined
}
const show = ({ key }: Field) => {
  const value = settings.value[key]
  if (key === 'cap' && value === 0) return 'None'
  return isRounds(key) ? String(value) : formatClock(value)
}
/** To the next whole step, so a typed time does not leave every later one odd. */
function step({ key, step, min, max }: Field, by: 1 | -1) {
  const steps = settings.value[key] / step
  const next = (by > 0 ? Math.floor(steps) + 1 : Math.ceil(steps) - 1) * step
  change({ [key]: Math.min(max, Math.max(min, next)) })
}

const total = computed(() => {
  const seconds = phasesOf({ ...settings.value, leadIn: false }).reduce((sum, phase) => sum + phase.seconds, 0)
  return Number.isFinite(seconds) && settings.value.mode !== 'amrap' && settings.value.mode !== 'stopwatch' ? formatClock(seconds) : ''
})

const about = computed(() => modes.find(({ mode }) => mode === settings.value.mode)!)
const timed = computed(() => settings.value.mode !== 'stopwatch')
// Other buttons appear where Stop was, so a double tap must not press one of them.
const SETTLE_MS = 700
const settling = ref(false)
watch(isRunning, () => {
  settling.value = true
  setTimeout(() => (settling.value = false), SETTLE_MS)
})
const state = computed(() => {
  const { phase, done } = moment.value
  if (done) return settings.value.mode === 'stopwatch' ? 'Time cap' : 'Time!'
  if (!isRunning.value) return 'Paused'
  return { ready: 'Get ready', work: settings.value.mode === 'intervals' ? 'Work' : about.value.label, rest: 'Rest' }[phase.kind]
})
const roundTotal = computed(() => (settings.value.mode === 'emom' ? settings.value.everyRounds : settings.value.rounds))
</script>

<template>
  <!-- Like the clock on a gym wall: black in light mode too, and readable from the floor. -->
  <section v-if="run" class="wall-clock fixed inset-0 z-40 flex flex-col" :class="moment.done ? 'is-done' : `is-${moment.phase.kind}`" aria-label="Clock">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="font-display text-2xl" role="status">{{ state }}</p>
      <div class="flex flex-wrap gap-2">
        <!-- Far from Stop, and it can be undone. -->
        <button v-if="!isRunning" class="clock-button" :disabled="settling" @click="reset">Reset</button>
        <button class="clock-button" @click="emit('leave')">See workout</button>
      </div>
    </div>

    <component :is="countsRounds && isRunning ? 'button' : 'div'" class="flex flex-1 shrink-0 flex-col items-center justify-center gap-2" @click="isRunning && mark()">
      <span class="digits" :class="{ 'is-long': shown.length > 5 }" role="timer">{{ shown }}</span>
      <span v-if="!countsRounds" class="font-display text-3xl">Round {{ moment.phase.round }} <span class="opacity-60">of {{ roundTotal }}</span></span>
      <template v-else>
        <span class="font-display text-3xl">{{ splits.length }} {{ splits.length === 1 ? 'round' : 'rounds' }}</span>
        <span v-if="isRunning && moment.phase.kind === 'work'" class="opacity-70">Tap anywhere here after each round</span>
      </template>
    </component>

    <ol v-if="splits.length > 0" class="clock-splits" aria-label="Rounds">
      <li v-for="(split, index) in splits" :key="index">{{ index + 1 }} <b>{{ formatClock(split) }}</b></li>
    </ol>
    <!-- Stop must always be in reach. -->
    <div class="sticky bottom-0 flex flex-wrap gap-3 bg-black pt-1">
      <button v-if="isRunning" class="clock-button is-main" :disabled="settling" @click="pause">{{ timed ? 'Pause' : 'Stop' }}</button>
      <button v-else-if="!moment.done" class="clock-button is-main" :disabled="settling" @click="start">Carry on</button>
      <button v-else-if="settings.mode === 'amrap'" class="clock-button is-main" :disabled="settling" @click="mark">Add a round</button>
      <button v-if="splits.length > 0" class="clock-button" :disabled="settling" @click="unmark">Undo round</button>
    </div>
  </section>

  <section v-else class="space-y-3">
    <h1 class="sr-only">Tools</h1>
    <div class="panel space-y-4">
      <h2 class="font-display text-xl">Workout clock</h2>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-2" role="radiogroup" aria-label="Kind of clock">
        <label v-for="{ mode, label } in modes" :key="mode" class="choice day-choice press flex min-h-14 items-center justify-center rounded-2xl px-3 text-center font-semibold">
          <input class="sr-only" type="radio" name="clock-mode" :value="mode" :checked="settings.mode === mode" @change="change({ mode })" />
          {{ label }}
        </label>
      </div>
      <p>{{ about.about }}</p>
      <div v-for="field in fields[settings.mode]" :key="field.key" class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-semibold">{{ field.label }}</span>
        <div class="flex items-center gap-1">
          <button class="clock-step press" :aria-label="`Less ${field.label.toLowerCase()}`" :disabled="settings[field.key] <= field.min" @click="step(field, -1)">−</button>
          <output v-if="isRounds(field.key)" class="min-w-20 text-center font-display text-2xl">{{ show(field) }}</output>
          <button v-else class="press min-h-12 min-w-20 text-center font-display text-2xl underline decoration-dotted decoration-2 underline-offset-4" :aria-label="`${field.label}: ${show(field)}. Type a time`" :aria-expanded="typing === field.key" @click="typing = typing === field.key ? undefined : field.key">{{ show(field) }}</button>
          <button class="clock-step press" :aria-label="`More ${field.label.toLowerCase()}`" :disabled="settings[field.key] >= field.max" @click="step(field, 1)">+</button>
        </div>
        <TimeKeypad v-if="typing === field.key" :label="field.label" :seconds="settings[field.key]" :min="field.min" :max="field.max" @set="type(field, $event)" @cancel="typing = undefined" />
      </div>
      <p v-if="total" class="text-muted">{{ total }} in all</p>
      <label class="flex min-h-12 items-center justify-between gap-3">
        {{ LEAD_IN }} second countdown first
        <input class="size-6 shrink-0 accent-accent" type="checkbox" :checked="settings.leadIn" @change="change({ leadIn: ($event.target as HTMLInputElement).checked })" />
      </label>
      <label class="flex min-h-12 items-center justify-between gap-3">
        Beep and vibrate
        <input class="size-6 shrink-0 accent-accent" type="checkbox" :checked="settings.sound" @change="change({ sound: ($event.target as HTMLInputElement).checked })" />
      </label>
      <button class="button min-h-16 text-xl" @click="start">Start</button>
      <button v-if="last" class="button-quiet w-full whitespace-normal" @click="bringBack">Bring back the last clock</button>
    </div>
  </section>
</template>
