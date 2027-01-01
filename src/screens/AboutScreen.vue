<script setup lang="ts">
import { ref } from 'vue'
import { Capacitor } from '@capacitor/core'
import settings from '../settings.json'
import { describe } from '../describe'
import { available, checkForUpdate, version } from '../update/update'
import AppMark from './AppMark.vue'
import UpdateCard from './UpdateCard.vue'

const isNative = Capacitor.isNativePlatform()
const checking = ref(false)
const message = ref('')

async function check() {
  checking.value = true
  message.value = ''
  try {
    await checkForUpdate(true)
    if (!available.value) message.value = 'You have the newest version.'
  } catch (cause) {
    message.value = describe(cause)
  } finally {
    checking.value = false
  }
}
</script>

<template>
  <section class="space-y-4">
    <h1 class="sr-only">About</h1>
    <AppMark class="size-20" />
    <p>
      Quarter is your personal training app. The minimum is a quarter of an hour, every day, and it should be hard. A
      little and often is what works when time is short.
    </p>
    <p>There is a session or a minimum for every day. Skipping is your choice, and a missed day is simply gone, not moved to tomorrow.</p>

    <h2 class="pt-2 font-display text-xl">How to use it</h2>
    <ul class="list-disc space-y-1 pl-5">
      <li>Read the day’s goal and minimum on Today.</li>
      <li>Tick a planned exercise to log it, cross it if you are not doing it, or log your own. You can fill in past days too.</li>
      <li>Connect Health Connect in Settings to log the workouts of your watch automatically.</li>
      <li>Tap Program at the bottom for the whole plan, then a day to open it.</li>
    </ul>

    <h2 class="pt-2 font-display text-xl">Your data</h2>
    <p>
      Your log and profile are stored in the app on this phone, and the app has no server. Uninstalling the app deletes
      both, so make a backup in Settings now and then.
    </p>

    <h2 class="pt-2 font-display text-xl">Version {{ version }}</h2>
    <UpdateCard />
    <button v-if="isNative && !available" class="button-quiet w-full" :disabled="checking" @click="check">{{ checking ? 'Checking…' : 'Check for an update' }}</button>
    <p v-if="message" role="status">{{ message }}</p>
  </section>
</template>
