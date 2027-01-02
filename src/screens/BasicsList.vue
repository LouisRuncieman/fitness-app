<script lang="ts">
const empty = () => ({ session: '', type: 'conditioning' as TrainingType, minimum: '', exercises: '' })
/** Kept outside the screen, so another tab does not lose what is half typed. */
const draft = ref<ReturnType<typeof empty>>()
</script>

<script setup lang="ts">
import { formatPlan, parsePlan } from '../log/plan'
import { computed, ref } from 'vue'
import { formatExercise, parseExercise } from '../log/exercise'
import { editProfile, loaded, loadError, loadProfile, profile, saveError } from '../profile/profile'
import { CHOOSABLE_TYPES, typeName, type TrainingType } from '../program/program'

/** Sessions to pick from on a day with no program. */
const sessions = computed(() => profile.value.sessions ?? [])
const typed = (event: Event) => (event.target as HTMLInputElement).value

function save() {
  const { session, type, minimum, exercises } = draft.value!
  const lines = exercises.split('\n').map((line) => line.trim()).filter(Boolean)
  void editProfile('sessions', [...sessions.value, { date: '', session: session.trim(), type, goal: '', minimum: minimum.trim(), exercises: parsePlan(lines, parseExercise) }])
  draft.value = undefined
}

const remove = (index: number) => void editProfile('sessions', sessions.value.filter((_, at) => at !== index))
</script>

<template>
  <div class="panel space-y-3">
    <h2 class="font-display text-xl">Basics</h2>
    <p class="text-sm text-muted">Your own sessions, to pick from on a day with no program.</p>
    <div v-if="loadError" class="space-y-3">
      <p role="alert">{{ loadError }}</p>
      <button class="button-quiet" @click="loadProfile">Try again</button>
    </div>
    <p v-if="saveError" class="wrap-anywhere" role="alert">{{ saveError }}</p>
    <ul v-if="sessions.length > 0" class="divide-y divide-line" aria-label="Your sessions">
      <li v-for="(item, index) in sessions" :key="index" class="flex items-center gap-3 py-2">
        <div class="min-w-0 flex-1">
          <p class="font-display text-lg leading-tight wrap-anywhere">{{ item.session }}</p>
          <p class="log-text text-sm text-muted">{{ [item.minimum, formatPlan(item.exercises).join('; ')].filter(Boolean).join(' · ') }}</p>
        </div>
        <button class="press grid size-12 shrink-0 place-items-center" :aria-label="`Delete ${item.session}`" @click="remove(index)">
          <svg class="size-5 fill-none stroke-current stroke-2" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </li>
    </ul>
    <form v-if="draft" class="space-y-3 border-t border-line pt-4" @submit.prevent="save">
      <label class="field-label">Name<input class="field" autocomplete="off" autocapitalize="sentences" placeholder="Push-up ladder, park run…" :value="draft.session" @input="draft.session = typed($event)" /></label>
      <label class="field-label">
        Type
        <select class="field" :value="draft.type" @change="draft.type = typed($event) as TrainingType">
          <option v-for="type in CHOOSABLE_TYPES" :key="type" :value="type">{{ typeName(type)[0]!.toUpperCase() + typeName(type).slice(1) }}</option>
        </select>
      </label>
      <label class="field-label">15-minute minimum<textarea class="field field-sizing-content resize-none py-3" rows="2" :value="draft.minimum" @input="draft.minimum = typed($event)" /></label>
      <label class="field-label">Exercises, one on each line<textarea class="field field-sizing-content resize-none py-3" rows="2" placeholder="Push-ups 5×20" :value="draft.exercises" @input="draft.exercises = typed($event)" /></label>
      <div class="flex flex-wrap gap-3">
        <button class="button flex-1" :disabled="!draft.session.trim()">Save</button>
        <button type="button" class="button-quiet" @click="draft = undefined">Cancel</button>
      </div>
    </form>
    <button v-else-if="loaded" class="button-quiet w-full" @click="draft = empty()">Add a session</button>
  </div>
</template>
