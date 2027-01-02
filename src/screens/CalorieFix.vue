<script lang="ts">
import { answers } from '../log/calorieFix'

// Noted as soon as the app starts, before anything new can be logged.
answers()
</script>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { describe } from '../describe'
import { doubts, keepAsTime, typedReadings, wasCalories, type Doubt } from '../log/calorieFix'
import { refreshLog } from '../log/current'
import type { LogEntry } from '../log/log'
import { formatDate } from '../program/program'

/** One-off: see log/calorieFix.ts. There only while some entry still has to be confirmed. */
const props = defineProps<{ entries: LogEntry[] }>()

const AT_ONCE = 10
const given = ref(answers())
const all = computed(() => doubts(props.entries, given.value))
const isOpen = ref(false)
/** What was typed over the suggestion, by entry id. */
const typed = ref<Record<string, string>>({})
// Where two numbers would give the same time, neither is filled in.
const numberOf = ({ entry, time }: Doubt) => typed.value[entry.id] ?? (typedReadings(time).length === 1 ? typedReadings(time)[0]! : '')
const isNumber = (text: string) => /^\d+$/.test(text.trim()) && Number(text) > 0
const busy = ref(false)
const error = ref('')

async function calories(doubt: Doubt) {
  busy.value = true
  error.value = ''
  try {
    await wasCalories(doubt.entry.id, numberOf(doubt).trim())
    await refreshLog()
  } catch (cause) {
    error.value = `Not saved. ${describe(cause)}`
  } finally {
    busy.value = false
  }
}
const time = ({ entry }: Doubt) => (given.value = keepAsTime([entry.id]))
const allTime = () => {
  if (confirm(`Keep all ${all.value.length} as time?`)) given.value = keepAsTime(all.value.map(({ entry }) => entry.id))
}
</script>

<template>
  <section v-if="all.length > 0" class="panel" aria-label="Calories or time">
    <h2 class="font-display text-xl">Calories or time?</h2>
    <p class="mt-1">Cardio machines now have a box for calories. Was a time you logged really calories? Check the number first.</p>
    <button v-if="!isOpen" type="button" class="button-quiet mt-3 w-full" @click="isOpen = true">Look through {{ all.length }}</button>
    <template v-else>
      <ul class="mt-2 divide-y divide-line">
        <li v-for="doubt in all.slice(0, AT_ONCE)" :key="doubt.entry.id" class="py-3">
          <p class="text-sm text-muted">{{ formatDate(doubt.entry.date) }}</p>
          <p class="font-semibold">{{ doubt.name }}, time {{ doubt.time }}<template v-if="doubt.distance">, {{ doubt.distance }}</template></p>
          <div v-if="typedReadings(doubt.time).length > 1" class="mt-2 flex flex-wrap items-center gap-2" role="group" :aria-label="`Which number: ${doubt.entry.raw_text}`">
            <span class="text-sm">Which did you type?</span>
            <button v-for="reading in typedReadings(doubt.time)" :key="reading" type="button" class="pill-button" :aria-pressed="numberOf(doubt) === reading" :disabled="busy" @click="typed[doubt.entry.id] = reading">{{ reading }}</button>
          </div>
          <div class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-3">
            <input class="field mt-0! w-20! text-center" type="text" inputmode="numeric" autocomplete="off" :aria-label="`Calories of ${doubt.entry.raw_text}`" :value="numberOf(doubt)" :disabled="busy" @input="typed[doubt.entry.id] = ($event.target as HTMLInputElement).value" />
            <button type="button" class="pill-button" :disabled="busy || !isNumber(numberOf(doubt))" :aria-label="`${numberOf(doubt)} calories: ${doubt.entry.raw_text}`" @click="calories(doubt)">Calories</button>
            <button type="button" class="pill-button" :disabled="busy" :aria-label="`Keep as time: ${doubt.entry.raw_text}`" @click="time(doubt)">Time</button>
          </div>
        </li>
      </ul>
      <button v-if="all.length > 1" type="button" class="press min-h-12 w-full text-sm font-semibold underline" :disabled="busy" @click="allTime">All {{ all.length }} were time</button>
    </template>
    <p v-if="error" class="mt-2" role="alert">{{ error }}</p>
  </section>
</template>
