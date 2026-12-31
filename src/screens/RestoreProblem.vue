<script setup lang="ts">
defineProps<{ cause: string }>()
const retry = () => location.reload()
</script>

<template>
  <main class="mx-auto max-w-xl p-4 pt-[calc(1rem+env(safe-area-inset-top))]">
    <section class="panel space-y-3">
      <h1 class="font-display text-xl">The restore has not finished</h1>
      <p role="alert">Nothing is lost, but the app has to finish it before it can open. If your phone is full, free some space first. {{ cause }}</p>
      <button class="button" @click="retry">Try again</button>
    </section>
  </main>
</template>
