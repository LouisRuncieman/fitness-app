<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useSaveOnLeave } from './useSaveOnLeave'

/** A note, typed in its place. It saves itself. */
const props = defineProps<{ text: string; label: string }>()
const emit = defineEmits<{ save: [text: string]; close: [] }>()

const area = ref<HTMLTextAreaElement>()
let saved = props.text
function save() {
  const text = area.value!.value.trim()
  if (text !== saved) emit('save', text)
  saved = text
}
useSaveOnLeave(save)
onMounted(() => area.value!.focus())
</script>

<template>
  <textarea ref="area" class="field mt-1.5 block resize-none py-2 text-sm" rows="2" :value="saved" :aria-label="label" placeholder="How it felt, which setting…" @blur="save(), emit('close')" />
</template>
