<script setup lang="ts">
import { addToLibrary, libraryNames, sameAs } from '../log/library'

/** Names that are not in the library. Only the owner can say what they are. */
defineProps<{ names: string[] }>()
const emit = defineEmits<{ sorted: [] }>()

function answer(name: string, event: Event) {
  const { value } = event.target as HTMLSelectElement
  if (!value) return
  if (value === '+') addToLibrary(name)
  else sameAs(name, value)
  emit('sorted')
}
</script>

<template>
  <div v-if="names.length > 0" class="panel space-y-3">
    <h2 class="font-display text-xl">Exercise names to check</h2>
    <p class="text-sm text-muted">One name per exercise keeps its history and bests together. What is it?</p>
    <ul class="divide-y divide-line">
      <li v-for="name in names" :key="name" class="space-y-1 py-2">
        <label class="block">
          <span class="font-semibold wrap-anywhere">{{ name }}</span>
          <select class="field" value="" @change="answer(name, $event)">
            <option value="">Choose…</option>
            <option value="+">Its own exercise</option>
            <option v-for="known in libraryNames()" :key="known" :value="known">Same as {{ known }}</option>
          </select>
        </label>
      </li>
    </ul>
  </div>
</template>
