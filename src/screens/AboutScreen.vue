<script setup lang="ts">
import settings from '../settings.json'

const version = import.meta.env.VITE_APP_VERSION ?? 'dev'
</script>

<template>
  <section>
    <h1>About</h1>
    <p>
      Fitness is your personal training app. Each morning of your program it tells you the day’s session and the least you can do and
      still count it: at least {{ settings.minimumMinutes }} minutes, and hard.
    </p>
    <p>There is a session or a minimum for every day. Skipping is your choice, and a missed day is simply gone, not moved to tomorrow.</p>

    <h2>How to use it</h2>
    <ul class="points">
      <li>Read the day’s goal and minimum on Today.</li>
      <li>Log what you did, one exercise per line.</li>
      <li>Swipe left or right to see other days, or open All days for the whole plan.</li>
    </ul>

    <h2>Your data</h2>
    <p>
      Your log is stored in the app on this phone, and the app has no server. Uninstalling the app deletes the log, so
      export it from All days first.
    </p>

    <p class="version">Version {{ version }}</p>
  </section>
</template>
