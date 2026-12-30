<script setup lang="ts">
import { TRAINING_TYPES } from '../program/program'
import { mode, MODES, palette, PALETTES } from '../theme'
</script>

<template>
  <section class="panel space-y-5">
    <fieldset>
      <legend class="mb-2 font-display text-xl">Light or dark</legend>
      <div class="flex gap-1 rounded-full bg-page p-1">
        <label v-for="(label, value) in MODES" :key="value" class="choice press flex-1 rounded-full py-3 text-center font-semibold">
          <input v-model="mode" class="sr-only" type="radio" name="mode" :value="value" />{{ label }}
        </label>
      </div>
      <p v-if="mode === 'system'" class="mt-2 text-sm text-muted">Follows your phone’s setting.</p>
    </fieldset>
    <fieldset>
      <legend class="mb-2 font-display text-xl">Colours</legend>
      <div class="space-y-2">
        <!-- Each label carries its palette, so its swatches show the real colours. -->
        <label
          v-for="(label, value) in PALETTES"
          :key="value"
          class="choice press flex min-h-14 items-center justify-between gap-3 rounded-2xl px-4 font-semibold"
        >
          <input v-model="palette" class="sr-only" type="radio" name="palette" :value="value" />{{ label }}
          <span class="flex overflow-hidden rounded-lg" :data-palette="value" aria-hidden="true">
            <i v-for="type in TRAINING_TYPES" :key="type" class="h-8 w-5" :class="`type-${type}`" />
          </span>
        </label>
      </div>
    </fieldset>
  </section>
</template>
