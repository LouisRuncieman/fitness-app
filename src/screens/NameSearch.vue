<script setup lang="ts">
import { computed, ref } from 'vue'
import { addToLibrary, libraryName } from '../log/library'

/** An exercise's name, with the library searched as it is typed. Anything else typed is a new one. */
const props = defineProps<{ name: string; names?: string[]; label: string; disabled?: boolean }>()
const emit = defineEmits<{ change: [name: string] }>()

/** Only while a name is being typed, not once one is picked. */
const isSearching = ref(false)
function type(event: Event) {
  isSearching.value = true
  emit('change', (event.target as HTMLInputElement).value)
}
function pick(name: string) {
  isSearching.value = false
  emit('change', name)
}
/** Typed, and not in the list under any name. */
const isNew = computed(() => isSearching.value && props.name.trim().length > 2 && !libraryName(props.name))
function add() {
  const name = props.name.trim().replace(/^./, (letter) => letter.toUpperCase())
  addToLibrary(name)
  pick(name)
}
const matches = computed(() => {
  const words = props.name.trim().toLowerCase().split(/\s+/)
  const typed = words.join(' ')
  if (!typed || !isSearching.value) return []
  // Every word somewhere in it, and those that start with what was typed first.
  const found = (props.names ?? []).filter((name) => words.every((word) => name.toLowerCase().includes(word)))
  // Nothing to choose if all that is found is what is already there.
  if (found.length === 1 && found[0]!.toLowerCase() === typed) return []
  return found.sort((a, b) => Number(b.toLowerCase().startsWith(typed)) - Number(a.toLowerCase().startsWith(typed))).slice(0, 8)
})
</script>

<template>
  <div class="space-y-3">
    <label class="field-label">
      {{ label }}
      <input class="field" :value="name" :readonly="disabled" autocapitalize="sentences" autocomplete="off" placeholder="Squat, row, yoga…" @input="type" />
    </label>
    <ul v-if="matches.length > 0" class="max-h-64 divide-y divide-line overflow-y-auto rounded-2xl border-2 border-line" aria-label="Known exercises">
      <li v-for="match in matches" :key="match">
        <button type="button" class="press min-h-12 w-full px-4 text-left font-semibold" :disabled="disabled" @click="pick(match)">{{ match }}</button>
      </li>
    </ul>
    <div v-if="isNew">
      <button type="button" class="button-quiet w-full whitespace-normal" :disabled="disabled" @click="add">Add “{{ name.trim() }}” as a new exercise</button>
      <p class="mt-1 text-sm text-muted">Your own exercises are kept on this phone and in your backups. Back up before removing the app.</p>
    </div>
  </div>
</template>
