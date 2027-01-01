<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { addToLibrary, libraryName } from '../log/library'
import LineIcon from './LineIcon.vue'

/** Chooses an exercise: the library is searched as it is typed, and anything else typed is a new one. */
const props = defineProps<{ names: string[]; quick?: string[]; /** To change it into another. */ from?: string; disabled: boolean }>()
const emit = defineEmits<{ pick: [name: string]; cancel: [] }>()

const typed = ref(props.from ?? '')
const input = ref<HTMLInputElement>()
onMounted(() => {
  if (!props.from) return
  input.value!.focus()
  input.value!.select()
})
/** Not in the list under any name. */
const isNew = computed(() => typed.value.trim().length > 2 && typed.value !== props.from && !libraryName(typed.value))
function add() {
  const name = typed.value.trim().replace(/^./, (letter) => letter.toUpperCase())
  addToLibrary(name)
  emit('pick', name)
}
/** Half a name is not an exercise yet: the keyboard goes, and the list is there to choose from. */
function enter() {
  const name = typed.value.trim()
  if (!name || props.disabled) return
  if (matches.value.length > 0 && !libraryName(name)) input.value!.blur()
  else emit('pick', name)
}
const matches = computed(() => {
  const words = typed.value.trim().toLowerCase().split(/\s+/)
  const text = words.join(' ')
  if (!text || typed.value === props.from) return []
  // Every word somewhere in it, and those that start with what was typed first.
  const found = props.names.filter((name) => words.every((word) => name.toLowerCase().includes(word)))
  return found.sort((a, b) => Number(b.toLowerCase().startsWith(text)) - Number(a.toLowerCase().startsWith(text))).slice(0, 8)
})
</script>

<template>
  <form class="space-y-2" aria-label="Choose an exercise" @submit.prevent="enter">
    <div class="flex items-center">
      <!-- Not v-model, which ignores the word still being typed on Android keyboards. -->
      <input ref="input" class="field mt-0 min-h-11 flex-1" :value="typed" aria-label="Exercise" autocapitalize="sentences" autocomplete="off" enterkeyhint="done" placeholder="Choose an exercise" @input="typed = ($event.target as HTMLInputElement).value" />
      <button type="button" class="icon-button -mr-2 shrink-0" aria-label="Never mind" @click="emit('cancel')"><LineIcon name="cross" /></button>
    </div>
    <div v-if="quick?.length && !typed.trim()" class="flex flex-wrap gap-2" role="group" aria-label="Often logged">
      <button v-for="name in quick" :key="name" type="button" class="pill-button" :disabled="disabled" @click="emit('pick', name)">{{ name }}</button>
    </div>
    <ul v-if="matches.length > 0" class="max-h-64 divide-y divide-line overflow-y-auto rounded-2xl bg-page" aria-label="Known exercises">
      <li v-for="match in matches" :key="match">
        <button type="button" class="press min-h-11 w-full px-4 text-left font-semibold" :disabled="disabled" @click="emit('pick', match)">{{ match }}</button>
      </li>
    </ul>
    <button v-if="isNew" type="button" class="button-quiet w-full whitespace-normal" :disabled="disabled" @click="add">Add “{{ typed.trim() }}” as a new exercise</button>
  </form>
</template>
