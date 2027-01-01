<script setup lang="ts">
import { exerciseKey } from '../log/exercise'
import { addToLibrary, libraryNames, sameAs } from '../log/library'

/** Names that are not in the library. Only the owner can say what they are. */
const props = defineProps<{ names: string[]; used: string[] }>()
const emit = defineEmits<{ sorted: [] }>()

function answer(name: string, event: Event) {
  const box = event.target as HTMLSelectElement
  const { value } = box
  if (!value) return
  const count = props.used.filter((other) => exerciseKey(other) === exerciseKey(name)).length
  // One slip would rewrite the history.
  if (value !== '+' && !confirm(`Call “${name}” “${value}” from now on?${count ? ` This renames ${count} in your log.` : ''}`)) return void (box.value = '')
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
