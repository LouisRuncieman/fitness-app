<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { describe } from '../describe'
import { formatExercise } from '../log/exercise'
import { listen } from '../log/listen'
import { createEntry, type LogEntry } from '../log/log'
import { parseSpoken } from '../log/speech'
import { addWords, setWords, words } from '../log/words'
import { formatDate } from '../program/program'

/** Logs several exercises from what was said. The words can be corrected before anything is saved. */
const props = defineProps<{
  date: string
  names: string[]
  disabled: boolean
  /** Of everything saved so far. */
  seenIds?: Set<string>
}>()
const emit = defineEmits<{ save: [entries: LogEntry[]]; open: [isOpen: boolean] }>()

const listening = ref(false)
const error = ref('')
const found = computed(() => (words.value ? parseSpoken(words.value.text, props.names) : []))

watch(() => words.value !== undefined, (isOpen) => emit('open', isOpen), { immediate: true })
// It reached the log.
watch(() => props.seenIds, (ids) => {
  if (words.value && ids?.has(`${words.value.batch}-1`)) words.value = undefined
}, { immediate: true })

async function speak() {
  error.value = ''
  listening.value = true
  // Open before listening: if Android closes the app meanwhile, the words still go to this day.
  if (!words.value) setWords('', props.date)
  try {
    const heard = await listen()
    if (heard) addWords(heard, props.date)
    else if (heard === '' && !words.value?.text) words.value = undefined
  } catch (cause) {
    error.value = describe(cause)
  } finally {
    listening.value = false
  }
}

function save() {
  const { batch, date, text } = words.value!
  emit('save', found.value.map(({ exercise }, index) => ({ ...createEntry(`${batch}-${index + 1}`, date, new Date(), exercise), spoken: text })))
}
</script>

<template>
  <button v-if="!words" class="button-quiet flex items-center justify-center gap-2" :disabled="disabled || listening" aria-label="Say what you did" @click="speak">
    <svg class="size-5 fill-none stroke-current stroke-[2.4]" stroke-linecap="round" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
    Say it
  </button>
  <div v-else class="space-y-3">
    <p v-if="words.date !== date">This will be logged for {{ formatDate(words.date) }}, the day you said it on.</p>
    <label class="field-label">
      What I heard
      <textarea class="field field-sizing-content block resize-none py-3" rows="2" :value="words.text" :readonly="disabled" placeholder="Squat 3 sets of 5 at 95, then plank 1 minute" @input="setWords(($event.target as HTMLTextAreaElement).value, date)" />
    </label>
    <ul v-if="found.length > 0" class="divide-y divide-line" aria-label="To be logged">
      <li v-for="({ exercise }, index) in found" :key="index" class="log-text py-2 font-semibold">{{ formatExercise(exercise) }}</li>
    </ul>
    <p v-if="error" role="alert">{{ error }}</p>
    <div class="flex flex-wrap gap-3">
      <button class="button flex-[1_1_8rem]" :disabled="disabled || listening || found.length === 0" @click="save">{{ found.length > 1 ? `Log these ${found.length}` : 'Log it' }}</button>
      <button class="button-quiet" :disabled="disabled || listening" @click="speak">Say more</button>
      <button class="button-quiet" :disabled="disabled || listening" @click="words = undefined">Cancel</button>
    </div>
  </div>
</template>
