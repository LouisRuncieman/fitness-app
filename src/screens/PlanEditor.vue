<script lang="ts">
interface PlanDraft {
  date: string
  session: string
  type: string
  effort: string
  goal: string
  minimum: string
  minimumExercise?: string
  exercises: string
}
const key = (date: string) => `plan-draft-${date}`

/** A change that was not saved yet. Android may close the app at any moment. */
export function readPlanDraft(date: string): PlanDraft | undefined {
  try {
    const draft = JSON.parse(localStorage.getItem(key(date)) ?? 'null') as PlanDraft | null
    const fields = ['date', 'session', 'type', 'effort', 'goal', 'minimum', 'exercises'] as const
    return draft && fields.every((field) => typeof draft[field] === 'string') ? draft : undefined
  } catch {
    return undefined
  }
}
</script>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatExercise, parseExercise } from '../log/exercise'
import { savePlan } from '../log/storage'
import { bareExercise } from '../program/bare'
import { dayPlans, loadProgram, program } from '../program/current'
import { EFFORT_LABELS, CHOOSABLE_TYPES, typeName, type Effort, type ProgramDay, type TrainingType } from '../program/program'
import { useAction } from './useAction'

/** Changes the log's copy of one day's plan. The program stays as it was imported. */
const props = defineProps<{ date: string; plan?: ProgramDay }>()
const emit = defineEmits<{ saved: []; cancel: [] }>()

const draft = ref<PlanDraft>(
  readPlanDraft(props.date) ?? {
    date: props.date,
    session: props.plan?.session ?? '',
    type: props.plan?.type === 'bodybuilding' ? 'powerlifting' : (props.plan?.type ?? 'conditioning'),
    effort: String(props.plan?.effort ?? 1),
    goal: props.plan?.goal ?? '',
    minimum: props.plan?.minimum ?? '',
    minimumExercise: bareExercise(props.plan) ?? '',
    exercises: (props.plan?.exercises ?? []).map(formatExercise).join('\n'),
  },
)
const { busy, error, run } = useAction()
const isEdited = computed(() => !!dayPlans.value.get(props.date)?.edited)

// Not v-model, which ignores the word still being typed on Android keyboards.
function set(field: keyof PlanDraft, event: Event) {
  draft.value = { ...draft.value, [field]: (event.target as HTMLInputElement).value }
  try {
    localStorage.setItem(key(props.date), JSON.stringify(draft.value))
  } catch {
    // It is still on screen, and saving will say so if it fails.
  }
}

function close() {
  try {
    localStorage.removeItem(key(props.date))
  } catch {
    // Then it could not be written either.
  }
}

const save = (edited?: ProgramDay) =>
  run(async () => {
    // What was prescribed is kept with the change, so it must be the real one.
    await loadProgram()
    const prescribed = program.value.find(({ date }) => date === props.date)
    dayPlans.value = await savePlan(props.date, prescribed, edited)
    close()
    emit('saved')
  }, 'Not saved.')

function submit() {
  const { session, type, effort, goal, minimum, minimumExercise, exercises } = draft.value
  // Lines left alone keep their fields exactly, whatever reading them again would give.
  const known = new Map((props.plan?.exercises ?? []).map((exercise) => [formatExercise(exercise), exercise]))
  void save({
    date: props.date,
    session: session.trim(),
    type: type as TrainingType,
    effort: Number(effort) as Effort,
    goal: goal.trim(),
    minimum: minimum.trim(),
    minimumExercise: (minimumExercise ?? bareExercise(props.plan) ?? '').trim(),
    exercises: exercises
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => known.get(line) ?? parseExercise(line)),
  })
}

function cancel() {
  close()
  emit('cancel')
}
</script>

<template>
  <form class="space-y-3" @submit.prevent="submit">
    <label class="field-label">Session<input class="field" type="text" autocomplete="off" :value="draft.session" @input="set('session', $event)" /></label>
    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-3">
      <label class="field-label">
        Type
        <select class="field" :value="draft.type" @change="set('type', $event)">
          <option v-for="type in CHOOSABLE_TYPES" :key="type" :value="type">{{ typeName(type)[0]!.toUpperCase() + typeName(type).slice(1) }}</option>
        </select>
      </label>
      <label class="field-label">
        Effort
        <select class="field" :value="draft.effort" @change="set('effort', $event)">
          <option v-for="(label, effort) in EFFORT_LABELS" :key="effort" :value="String(effort)">{{ label[0]!.toUpperCase() + label.slice(1) }}</option>
        </select>
      </label>
    </div>
    <label class="field-label">Goal<textarea class="field field-sizing-content resize-none py-3" rows="2" :value="draft.goal" @input="set('goal', $event)" /></label>
    <label class="field-label">Exercise for the minimum<input class="field" type="text" autocomplete="off" placeholder="Jog" :value="draft.minimumExercise ?? bareExercise(plan)" @input="set('minimumExercise', $event)" /></label>
    <label class="field-label">Minimum<textarea class="field field-sizing-content resize-none py-3" rows="2" :value="draft.minimum" @input="set('minimum', $event)" /></label>
    <label class="field-label">Exercises, one on each line<textarea class="field field-sizing-content resize-none py-3" rows="3" placeholder="Squat 3×5 95kg" :value="draft.exercises" @input="set('exercises', $event)" /></label>
    <p class="text-sm">This changes only this day in your log, not the program.</p>
    <div class="flex flex-wrap gap-3">
      <button class="plan-button flex-[1_1_6rem]" :disabled="busy || draft.session.trim() === ''">Save</button>
      <button type="button" class="plan-button-quiet" :disabled="busy" @click="cancel">Cancel</button>
    </div>
    <button v-if="isEdited" type="button" class="plan-button-quiet w-full" :disabled="busy" @click="save()">Back to the program’s plan</button>
    <p v-if="error" role="alert">{{ error }}</p>
  </form>
</template>
