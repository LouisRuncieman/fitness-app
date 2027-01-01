<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useSaveOnLeave } from './useSaveOnLeave'

/** A note, typed in its place. It saves itself. */
const props = defineProps<{ text: string; label: string }>()
const emit = defineEmits<{ save: [text: string]; close: [] }>()

const area = ref<HTMLTextAreaElement>()
let saved = props.text
function save() {
  // Taken away while it was typed in, it was saved just before.
  if (!area.value) return
  const text = area.value.value.trim()
  if (text !== saved) emit('save', text)
  saved = text
}
/** Stays a moment, or what is tapped below would move away from under the finger. */
const SETTLE_MS = 200
function leave() {
  save()
  setTimeout(() => document.activeElement !== area.value && emit('close'), SETTLE_MS)
}
useSaveOnLeave(save)
onMounted(() => area.value!.focus())
</script>

<template>
  <textarea ref="area" class="field mt-3 block resize-none py-2 text-sm outline-none" rows="2" :value="saved" :aria-label="label" placeholder="How it felt, which setting…" @blur="leave" />
</template>
