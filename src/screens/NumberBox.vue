<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { minutesOf, rpeStyle } from '../log/exercise'
import { clockOf, unitless, withUnit } from '../log/typed'
import { useSaveOnLeave } from './useSaveOnLeave'

/** One number of an exercise. Editing, it has a − and + if it has steps, and a tap on it types another, in the same place. */
const props = defineProps<{
  kind: 'sets' | 'reps' | 'weight' | 'distance' | 'time' | 'calories' | 'rpe'
  /** As it is stored. */
  value?: string
  /** As it is read. */
  text?: string
  /** What the number is, which stands above the column. */
  label: string
  /** For a screen reader: whose number it is. */
  of: string
  exercise: string
  steps: boolean
  /** One of four beside each other, which leaves little room. */
  narrow?: boolean
  canDown: boolean
  canUp: boolean
  fixed: boolean
  disabled: boolean
}>()
const emit = defineEmits<{ step: [sign: 1 | -1]; set: [value: string] }>()

const MODES = { sets: 'numeric', reps: 'numeric', weight: 'decimal', distance: 'text', time: 'numeric', calories: 'numeric', rpe: 'decimal' } as const
const NAMES = { sets: 'Sets', reps: 'Reps', weight: 'Weight', distance: 'Distance', time: 'Time', calories: 'Calories', rpe: 'RPE' }

/** A range such as 8–10 has no next step, and takes the room. */
const hasSteps = computed(() => !props.fixed && props.steps && (props.canDown || props.canUp))
const isLong = computed(() => (props.text?.length ?? 0) > (props.narrow && hasSteps.value && props.kind !== 'weight' ? 2 : 6))

const isTyping = ref(false)
const input = ref<HTMLInputElement>()
let before = ''
async function type() {
  const minutes = props.kind === 'time' ? minutesOf(props.value) : undefined
  before = minutes !== undefined ? clockOf(minutes * 60) : props.kind === 'distance' ? unitless(props.value) : (props.value ?? '')
  isTyping.value = true
  await nextTick()
  if (!input.value) return
  input.value.value = before
  input.value.focus()
  input.value.select()
}
/** Times come in from the right, as on Android's timer: 130 is 1:30. */
function onInput() {
  if (props.kind !== 'time') return
  const digits = input.value!.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 6)
  input.value!.value = digits && digits.padStart(3, '0').replace(/(\d{2})$/, ':$1').replace(/(\d)(\d{2}:)/, '$1:$2')
}
function done() {
  if (!isTyping.value) return
  const text = input.value!.value.trim()
  isTyping.value = false
  if (text === before) return
  // Only a weight can be less than nothing: an assisted pull-up.
  const typed = props.kind === 'weight' ? text : text.replace(/^[-−]+/, '')
  if (props.kind === 'time') return emit('set', typed && clockOf(typed.split(':').reduce((total, part) => total * 60 + Number(part), 0)))
  // The column says what it is.
  if (props.kind === 'calories') return emit('set', typed.replace(/\s*(?:kcal|cals?|calories)$/i, ''))
  emit('set', props.kind === 'distance' ? withUnit(typed, props.value, props.exercise) : typed)
}
useSaveOnLeave(done)
</script>

<template>
  <div class="flex h-9 items-stretch rounded-xl text-center" :class="[kind === 'rpe' && value ? 'rpe' : 'bg-page', { 'outline-2 outline-ink': isTyping }]" :style="kind === 'rpe' && value ? rpeStyle(value) : undefined">
    <input v-if="isTyping" ref="input" class="h-9 min-h-0 w-full min-w-0 rounded-xl bg-transparent text-center font-semibold outline-none" :inputmode="MODES[kind]" enterkeyhint="done" autocomplete="off" :aria-label="`${NAMES[kind]} of ${of}`" @input="onInput" @blur="done" @keydown.enter.prevent="done" />
    <template v-else>
      <!-- Taller than they look, for the finger. -->
      <button v-if="hasSteps" type="button" class="step press" :class="narrow ? '-ml-0.5 w-5.5' : 'w-7 min-[400px]:w-8'" :disabled="disabled || !canDown" :aria-label="`${NAMES[kind]} down: ${of}`" @click="emit('step', -1)">−</button>
      <component :is="fixed ? 'p' : 'button'" :type="fixed ? undefined : 'button'" class="min-w-0 flex-1 self-center truncate font-semibold" :class="[{ 'text-sm': isLong }, fixed ? 'leading-9' : '-my-1 leading-11']" :disabled="fixed ? undefined : disabled" :aria-label="fixed ? undefined : `Type ${NAMES[kind].toLowerCase()} of ${of}`" @click="!fixed && type()">{{ text ?? (kind === 'rpe' ? '' : '–') }}<span class="sr-only"> {{ kind === 'rpe' && !text ? 'No RPE' : label }}</span></component>
      <button v-if="hasSteps" type="button" class="step press" :class="narrow ? '-mr-0.5 w-5.5' : 'w-7 min-[400px]:w-8'" :disabled="disabled || !canUp" :aria-label="`${NAMES[kind]} up: ${of}`" @click="emit('step', 1)">+</button>
    </template>
  </div>
</template>
