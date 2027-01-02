<script setup lang="ts">
import { computed } from 'vue'
import type { Editor } from '../log/draft'
import { minutesOf, type Exercise } from '../log/exercise'

/** The form of a whole workout: its time and distance if it was added by hand, and its notes. Exercises are changed in the log itself. */
const props = defineProps<{ editor: Editor; disabled: boolean; error: string }>()
const emit = defineEmits<{ change: [exercise: Exercise]; save: []; cancel: [] }>()

const FIELDS = [
  { key: 'time', label: 'Total time', hint: 'min', mode: 'text' },
  { key: 'distance', label: 'Distance', hint: '5 km', mode: 'text' },
  { key: 'calories', label: 'Calories', hint: 'cal', mode: 'numeric' },
  { key: 'rpe', label: 'RPE', hint: '1–10', mode: 'decimal' },
] as const
/** The RPE of a whole workout has its own box now, but one typed here before can still be changed. */
const rated = !!props.editor.exercise.rpe
/** Only there if they were typed, which was in the distance before they had a field. */
const counted = !!props.editor.exercise.calories
const isWatch = computed(() => props.editor.watchText !== undefined)
const fields = computed(() => FIELDS.filter(({ key }) => (key === 'rpe' ? rated : !isWatch.value && (key !== 'calories' || counted))))
// The time is the point of a whole workout, so it must be one that can be counted.
const canSave = computed(() => isWatch.value || minutesOf(props.editor.exercise.time?.trim()) !== undefined)

// Not v-model, which ignores the word still being typed on Android keyboards.
const set = (key: keyof Exercise, event: Event) => emit('change', { ...props.editor.exercise, [key]: (event.target as HTMLInputElement | HTMLTextAreaElement).value })
</script>

<template>
  <div class="editor mt-3 scroll-mt-20 scroll-mb-20 space-y-3">
    <div v-if="fields.length > 0" class="grid grid-cols-[repeat(auto-fit,minmax(min(5.5rem,100%),1fr))] gap-3">
      <label v-for="{ key, label, hint, mode } in fields" :key="key" class="field-label">
        {{ label }}
        <input class="field" :value="editor.exercise[key] ?? ''" :readonly="disabled" :inputmode="mode" autocomplete="off" :placeholder="hint" @input="set(key, $event)" />
      </label>
    </div>
    <label class="field-label">
      Notes
      <textarea class="field block resize-none py-3" rows="2" :value="editor.exercise.notes ?? ''" :readonly="disabled" @input="set('notes', $event)" />
    </label>
    <p v-if="!canSave" class="text-sm text-muted">Enter the time in minutes, or like 45:30.</p>
    <div class="flex flex-wrap gap-3">
      <button class="button flex-[1_1_6rem]" :disabled="disabled || !canSave" @click="emit('save')">Save</button>
      <button class="button-quiet" :disabled="disabled" @click="emit('cancel')">Cancel</button>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
  </div>
</template>
