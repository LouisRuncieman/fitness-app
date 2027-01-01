<script setup lang="ts">
import { ref } from 'vue'
import { letGo, lost, putBack } from '../backup/safety'
import { describe } from '../describe'

/** Only there if something in the phone's own copy is no longer in the app, which should never happen. */
const NAMES = { log: 'log', profile: 'profile', program: 'program' }
const busy = ref(false)
const error = ref('')

async function run(action: () => Promise<void>) {
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (cause) {
    error.value = `That did not work, and nothing was changed. ${describe(cause)}`
  } finally {
    busy.value = false
  }
}
const restore = () =>
  run(async () => {
    await putBack()
    location.reload()
  })
const keep = () => run(async () => void (confirm('Keep things as they are? The copy is then replaced, and what is missing is gone for good.') && (await letGo())))
</script>

<template>
  <div v-if="lost" class="panel space-y-3 border-2 border-accent" role="alert">
    <p class="font-semibold">Something is missing from your {{ lost.parts.map((part) => NAMES[part]).join(' and ') }}.</p>
    <p>The app has a copy from {{ lost.copy.date }}. Putting it back adds what is missing and keeps what you logged since.</p>
    <button class="button w-full" :disabled="busy" @click="restore">Put it back</button>
    <button class="button-quiet w-full" :disabled="busy" @click="keep">Leave it as it is</button>
    <p v-if="error">{{ error }}</p>
  </div>
</template>
