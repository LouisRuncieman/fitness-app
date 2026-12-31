<script setup lang="ts">
import settings from '../settings.json'
import AppMark from './AppMark.vue'

const version = import.meta.env.VITE_APP_VERSION ?? 'dev'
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
      <li>Tap Did it for planned exercises, or log your own. You can fill in past days too.</li>
      <li>Connect Health Connect in Settings to log the workouts of your watch automatically.</li>
      <li>Use the buttons at the bottom to see other days, or open All days for the whole plan.</li>
    </ul>

    <h2 class="pt-2 font-display text-xl">Your data</h2>
    <p>
      Your log and profile are stored in the app on this phone, and the app has no server. Uninstalling the app deletes
      both, so make a backup in Settings now and then.
    </p>

    <p class="text-muted">Version {{ version }}</p>
  </section>
</template>
