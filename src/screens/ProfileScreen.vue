<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import {
  damagedCopy,
  editProfile,
  loaded,
  loadError,
  loadProfile,
  parseBpm,
  parseKg,
  profile,
  saved,
  saveError,
  type ProfileField,
} from '../profile/profile'
import type { LogContents } from '../log/log'
import BasicsList from './BasicsList.vue'
import CompetitionList from './CompetitionList.vue'
import GoalList from './GoalList.vue'

/** `log` is undefined until it has been read. */
defineProps<{ today: string; log?: LogContents }>()
const emit = defineEmits<{ history: [] }>()

interface Box {
  field: ProfileField
  label: string
  placeholder: string
}

const GOALS: Box = { field: 'goals', label: 'What I want from training', placeholder: 'What you want from the next few months' }
const LIFTS: Box[] = [
  { field: 'squatKg', label: 'Squat', placeholder: 'kg' },
  { field: 'benchPressKg', label: 'Bench press', placeholder: 'kg' },
  { field: 'deadliftKg', label: 'Deadlift', placeholder: 'kg' },
  { field: 'overheadPressKg', label: 'Overhead press', placeholder: 'kg' },
]
const RUNS: Box[] = [
  { field: 'run5km', label: '5 km', placeholder: 'mm:ss' },
  { field: 'run10km', label: '10 km', placeholder: 'mm:ss' },
]
const HEART: Box[] = [{ field: 'maxHeartRate', label: 'Maximum heart rate', placeholder: 'bpm' }]
const GROUPS = [
  { title: 'Best lifts (kg)', boxes: LIFTS },
  { title: 'Best run times', boxes: RUNS },
  { title: 'Heart rate', boxes: HEART },
]
const DETAILS: Box[] = [
  { field: 'equipment', label: 'Equipment and gym access', placeholder: 'What you can train with, and when' },
  { field: 'injuries', label: 'Injuries or limits', placeholder: 'Anything to avoid or work around' },
  { field: 'coaches', label: 'Coaches and programs I like', placeholder: 'Whose style of training suits you' },
  { field: 'other', label: 'Anything else', placeholder: 'Anything else that should shape your training' },
]

/** What to type instead, if the number cannot be used. */
function hintFor(boxes: Box[], field: ProfileField): string | undefined {
  const text = profile.value[field].trim()
  if (text === '' || boxes === RUNS) return undefined
  if (boxes === HEART) return parseBpm(text) ? undefined : 'Use a whole number from 100 to 230'
  return parseKg(text) ? undefined : 'Use a number, such as 42.5'
}

// Not v-model, which ignores the word still being typed on Android keyboards.
const onInput = (field: ProfileField, event: Event) =>
  void editProfile(field, (event.target as HTMLInputElement | HTMLTextAreaElement).value)

onMounted(loadProfile)

const SAVED_MS = 2000
const showSaved = ref(false)
let hiding: ReturnType<typeof setTimeout> | undefined
watch(saved, (isSaved) => {
  if (!isSaved) return
  showSaved.value = true
  clearTimeout(hiding)
  hiding = setTimeout(() => (showSaved.value = false), SAVED_MS)
})
onUnmounted(() => clearTimeout(hiding))
</script>

<template>
  <section class="space-y-3">
    <h1 class="sr-only">Profile</h1>
    <div v-if="loadError" class="panel space-y-3 border-2 border-accent">
      <p role="alert">{{ loadError }}</p>
      <button class="button-quiet" @click="loadProfile">Try again</button>
    </div>
    <p v-if="damagedCopy" class="panel border-2 border-accent wrap-anywhere" role="alert">
      Your saved profile is damaged, so this page is empty. The old file is kept, and is copied to {{ damagedCopy }} when
      you type something new.
    </p>

    <GoalList v-if="loaded" :today="today" :log="log" @history="emit('history')" />
    <CompetitionList v-if="loaded" :today="today" />

    <template v-for="box in [GOALS, ...DETAILS]" :key="box.field">
      <div class="panel space-y-2">
        <h2 class="font-display text-xl"><label :for="`profile-${box.field}`">{{ box.label }}</label></h2>
        <textarea
          :id="`profile-${box.field}`"
          class="block field-sizing-content min-h-20 w-full resize-none rounded-2xl bg-page p-4 placeholder:text-muted"
          rows="2"
          :value="profile[box.field]"
          :readonly="!loaded"
          :placeholder="box.placeholder"
          @input="onInput(box.field, $event)"
        />
      </div>

      <div v-if="box === GOALS" class="panel space-y-4">
        <fieldset v-for="group in GROUPS" :key="group.title">
          <legend class="mb-2 font-display text-xl">{{ group.title }}</legend>
          <!-- Columns in rem, so large text gets one column instead of cramped boxes. -->
          <div class="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-3">
            <div v-for="{ field, label, placeholder } in group.boxes" :key="field" class="min-w-0">
              <label class="mb-1 block" :for="`profile-${field}`">{{ label }}</label>
              <input
                :id="`profile-${field}`"
                class="min-h-12 w-full rounded-2xl bg-page px-4 placeholder:text-muted"
                type="text"
                :inputmode="group.boxes === LIFTS ? 'decimal' : group.boxes === HEART ? 'numeric' : undefined"
                autocomplete="off"
                :value="profile[field]"
                :readonly="!loaded"
                :placeholder="placeholder"
                :aria-invalid="hintFor(group.boxes, field) ? 'true' : undefined"
                :aria-describedby="hintFor(group.boxes, field) ? `profile-${field}-hint` : undefined"
                @input="onInput(field, $event)"
              />
              <p v-if="hintFor(group.boxes, field)" :id="`profile-${field}-hint`" class="mt-1 text-sm">
                {{ hintFor(group.boxes, field) }}
              </p>
            </div>
          </div>
          <p v-if="group.boxes === HEART" class="mt-2 text-sm text-muted">Sets your heart rate zones. Garmin Connect has it with your heart rate zones. If this is empty, the highest one seen is used.</p>
        </fieldset>
      </div>
    </template>

    <BasicsList v-if="loaded" />

    <!-- Stays in view, because the page is longer than the screen. -->
    <div v-if="saveError" class="pointer-events-none sticky bottom-3">
      <p class="panel border-2 border-accent wrap-anywhere" role="alert">{{ saveError }}</p>
    </div>
    <!-- Not announced: it comes back with every pause in the typing. -->
    <p v-if="showSaved && !saveError" class="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 mx-auto w-fit rounded-full bg-ink px-4 py-2 text-sm font-semibold text-page">Saved</p>
  </section>
</template>
