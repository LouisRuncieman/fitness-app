<script setup lang="ts">
import { computed } from 'vue'
import type { Editor } from '../log/draft'
import { minutesOf, type Exercise } from '../log/exercise'
import type { LastTime } from '../log/history'
import ExerciseForm from './ExerciseForm.vue'

/** The form for one entry. It opens inside the box it belongs to. */
const props = defineProps<{ editor: Editor; disabled: boolean; names: string[]; last?: LastTime; error: string }>()
const emit = defineEmits<{ change: [exercise: Exercise]; save: []; cancel: []; remove: [] }>()

/** The RPE of a whole workout has its own box now, but one typed here before can still be changed. */
const rated = !!props.editor.exercise.rpe
const only = computed(() => {
  const { watchText, summary } = props.editor
  return watchText || summary ? ([...(watchText ? [] : (['time', 'distance'] as const)), ...(rated ? (['rpe'] as const) : [])]) : undefined
})

// The time is the point of a whole workout, so it must be one that can be counted.
const canSave = ({ exercise, summary, watchText }: Editor) =>
  summary ? minutesOf(exercise.time?.trim()) !== undefined : watchText !== undefined || exercise.name.trim() !== ''
</script>

<template>
  <div class="editor mt-3 scroll-mt-20 scroll-mb-20 space-y-3">
    <ExerciseForm
      :exercise="editor.exercise"
      :disabled="disabled"
      :plan="editor.plan"
      :names="names"
      :last="last"
      :only="only"
      @change="emit('change', $event)"
    />
    <p v-if="editor.summary && !canSave(editor)" class="text-sm text-muted">Enter the time in minutes, or like 45:30.</p>
    <div class="flex flex-wrap gap-3">
      <button class="button flex-[1_1_6rem]" :disabled="disabled || !canSave(editor)" @click="emit('save')">Save</button>
      <button class="button-quiet" :disabled="disabled" @click="emit('cancel')">Cancel</button>
      <!-- A whole workout has its own, outside the form. -->
      <button v-if="!editor.isNew && !editor.summary && editor.watchText === undefined" type="button" class="press min-h-12 px-3 text-sm font-semibold" :disabled="disabled" :aria-label="`Delete ${editor.exercise.name}`" @click="emit('remove')">Delete</button>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
  </div>
</template>
