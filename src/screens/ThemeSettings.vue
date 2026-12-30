<script setup lang="ts">
import { mode, MODES } from '../theme'
</script>

<template>
  <section class="panel">
    <fieldset>
      <legend class="mb-2 font-display text-xl">Light or dark</legend>
      <div class="flex gap-1 rounded-full bg-page p-1">
        <label v-for="(label, value) in MODES" :key="value" class="choice press flex-1 rounded-full py-3 text-center font-semibold">
          <input v-model="mode" class="sr-only" type="radio" name="mode" :value="value" />{{ label }}
        </label>
      </div>
      <p v-if="mode === 'system'" class="mt-2 text-sm text-muted">Follows your phone’s setting.</p>
    </fieldset>
  </section>
</template>
