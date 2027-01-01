<script setup lang="ts">
import { computed, ref } from 'vue'
import { isBlank, type Draft } from '../log/draft'
import type { Exercise } from '../log/exercise'
import type { LastTime } from '../log/history'
import { formatDate } from '../program/program'
import ExerciseForm from './ExerciseForm.vue'

/** The form for an exercise that is not in the log yet. It stands where the exercise will go. */
const props = defineProps<{ draft: Draft; date: string; quick: string[]; names: string[]; last?: LastTime; disabled: boolean; error: string }>()
const emit = defineEmits<{ change: [exercise: Exercise]; quick: [name: string]; move: []; save: []; cancel: [] }>()

const isOtherDay = computed(() => !isBlank(props.draft) && props.draft.date !== props.date)
const title = ref<HTMLElement>()
defineExpose({ focus: () => title.value?.focus() })
</script>

<template>
  <form aria-label="New exercise" class="mt-4 space-y-3 border-t border-line pt-4" @submit.prevent="emit('save')">
    <h3 ref="title" class="font-semibold outline-none" tabindex="-1">{{ draft.circuit ? 'Add to the circuit' : 'Log an exercise' }}</h3>
    <div v-if="quick.length > 0 && isBlank(draft)" class="flex flex-wrap gap-2" role="group" aria-label="Often logged">
      <button v-for="name in quick" :key="name" type="button" class="button-quiet min-h-11 px-4" :disabled="disabled" @click="emit('quick', name)">{{ name }}</button>
    </div>
    <ExerciseForm :exercise="draft.exercise" :disabled="disabled" :names="names" :last="last" @change="emit('change', $event)" />
    <template v-if="isOtherDay">
      <p>This will be logged for {{ formatDate(draft.date) }}, the day you started it on.</p>
      <button type="button" class="button-quiet" :disabled="disabled" @click="emit('move')">Log it for {{ formatDate(date) }} instead</button>
    </template>
    <p v-if="!isBlank(draft) && draft.exercise.name.trim() === ''">Add the exercise name to save it.</p>
    <div class="flex gap-3">
      <button class="button flex-1" :disabled="disabled || draft.exercise.name.trim() === ''">Save</button>
      <button type="button" class="button-quiet" :disabled="disabled" @click="emit('cancel')">Cancel</button>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
  </form>
</template>
