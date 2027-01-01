<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Line } from '../notifications/lines'
import type { TrainingType } from '../program/program'
import LineText from './LineText.vue'

/** Shows the morning's line over the day, whether or not its notification was seen. */
const props = defineProps<{ line?: Line; morning: boolean; type?: TrainingType }>()
const emit = defineEmits<{ close: [] }>()

const dialog = ref<HTMLDialogElement>()
watch(
  () => props.line,
  (line, before) => {
    if (line && !before) dialog.value?.showModal()
    else if (!line) dialog.value?.close()
  },
  { flush: 'post', immediate: true },
)
</script>

<template>
  <!-- A tap on the dialog itself, not its contents, is a tap on the dimmed area outside. -->
  <dialog
    ref="dialog"
    class="sheet mx-0 mt-auto mb-0 max-h-[85dvh] w-full max-w-none rounded-t-[1.75rem] bg-card text-ink"
    aria-labelledby="line-title"
    @close="line && emit('close')"
    @click.self="emit('close')"
  >
    <!-- Focus starts on the words, so they are read out first. -->
    <div v-if="line" tabindex="-1" autofocus class="px-6 outline-none pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <h2 id="line-title" class="text-sm font-semibold">{{ morning ? 'This morning' : 'Today' }}</h2>
      <LineText class="mt-4" :type="type" quote-class="font-display text-[min(1.6rem,8vw)] leading-[1.12] hyphens-auto" :line="line" />
      <button class="button mt-5" @click="emit('close')">{{ morning ? 'Start the day' : 'Let’s go' }}</button>
    </div>
  </dialog>
</template>
