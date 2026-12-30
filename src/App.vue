<script setup lang="ts">
const version = import.meta.env.VITE_APP_VERSION ?? 'dev'
</script>

<template>
  <main>
    <h1>Fitness</h1>
    <p>The app is installed and working.</p>
    <p class="version">Version {{ version }}</p>
  </main>
</template>
