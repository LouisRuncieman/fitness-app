<script setup lang="ts">
import { ref } from 'vue'
import { examples } from '../celebrations/celebrations'
import { forcedCelebration } from '../celebrations/shown'
import { describe } from '../describe'
import { choices } from '../notifications/choices'
import { notifyNow } from '../notifications/notifications'
import { showLineNow } from '../notifications/today'
import { loadProgram, schedule } from '../program/current'

/** Tools for trying things out on the phone. Nothing here changes the log or the program. */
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
      <p v-if="!choices.lines" class="text-sm text-muted">Stoic and motivating lines are off, so there is no sheet.</p>
      <button class="button" @click="trigger">Trigger today’s notification</button>
      <p v-if="message" role="status">{{ message }}</p>
      <p v-if="error" role="alert">{{ error }}</p>
    </div>
    <div class="panel space-y-3">
      <h2 class="font-display text-xl">Celebrations</h2>
      <p>Shows one now. The real one still comes when you have earned it.</p>
      <button v-for="{ label, celebration } in examples" :key="label" class="button-quiet w-full" @click="forcedCelebration = celebration">{{ label }}</button>
    </div>
  </section>
</template>
