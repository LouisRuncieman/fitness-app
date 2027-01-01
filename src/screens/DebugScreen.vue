<script setup lang="ts">
import { computed, ref } from 'vue'
import { examples } from '../celebrations/celebrations'
import { forcedCelebration } from '../celebrations/shown'
import { describe } from '../describe'
import { exerciseKey } from '../log/exercise'
import { libraryName, owned, removeFromLibrary } from '../log/library'
import type { LogEntry } from '../log/log'
import { unclear } from '../log/rename'
import { choices } from '../notifications/choices'
import { notifyNow } from '../notifications/notifications'
import { showLineNow } from '../notifications/today'
import { loadProgram, schedule } from '../program/current'
import { formatShortDate } from '../program/program'

/** Tools for trying things out on the phone. Nothing here changes the log or the program. */
const props = defineProps<{ entries: LogEntry[] }>()

/** Added on the phone, or planned under a name the list does not have: what a release could take in. */
const ownNames = computed(() => {
  const used = [...schedule.value.flatMap((day) => day.exercises.map(({ name }) => name))]
  const unlisted = used.filter((name) => !libraryName(name))
  return [...new Map([...owned.value.added, ...unlisted].map((name) => [exerciseKey(name), name])).values()].sort()
})
/** What the app would not guess. */
const unsure = computed(() => unclear(props.entries))
const message = ref('')
const error = ref('')

async function trigger() {
  message.value = ''
  error.value = ''
  try {
    await loadProgram()
    await notifyNow(schedule.value, choices.value)
    message.value = 'Sent. Pull down from the top of the screen to see it.'
  } catch (cause) {
    error.value = `No notification: ${describe(cause)}`
  }
  // Also when the notification failed, because the sheet is meant to work without it.
  showLineNow()
}
</script>

<template>
  <section class="space-y-3">
    <h1 class="sr-only">Debug</h1>
    <div class="panel space-y-3">
      <h2 class="font-display text-xl">Morning notification</h2>
      <p>Sends today’s notification now, and opens the sheet with its line. The real one still comes at its usual time.</p>
      <p v-if="!choices.lines" class="text-sm text-muted">The motivating quote is off, so there is no sheet.</p>
      <button class="button" @click="trigger">Trigger today’s notification</button>
      <p v-if="message" role="status">{{ message }}</p>
      <p v-if="error" role="alert">{{ error }}</p>
    </div>
    <div class="panel space-y-3">
      <h2 class="font-display text-xl">Celebrations</h2>
      <p>Shows one now. The real one still comes when you have earned it.</p>
      <button v-for="{ label, celebration } in examples" :key="label" class="button-quiet w-full" @click="forcedCelebration = celebration">{{ label }}</button>
    </div>
    <div class="panel space-y-3">
      <h2 class="font-display text-xl">Old entries to clear up</h2>
      <p v-if="unsure.length === 0">None. Every exercise in the log is in the list.</p>
      <template v-else>
        <p>The app does not know which exercise these were. Say what they were, or open the day and tap the name to choose one.</p>
        <ul class="space-y-1 select-text">
          <li v-for="({ date, text }, index) in unsure" :key="index" class="wrap-anywhere"><span class="text-sm text-muted">{{ formatShortDate(date) }}</span> {{ text }}</li>
        </ul>
      </template>
    </div>
    <div class="panel space-y-3">
      <h2 class="font-display text-xl">Exercises not in the app’s list</h2>
      <p class="select-text wrap-anywhere">{{ ownNames.join(', ') || 'None.' }}</p>
      <button v-for="name in owned.added" :key="name" type="button" class="button-quiet w-full whitespace-normal" @click="removeFromLibrary(name)">Take “{{ name }}” off your list</button>
    </div>
  </section>
</template>
