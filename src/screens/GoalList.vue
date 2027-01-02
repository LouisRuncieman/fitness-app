<script setup lang="ts">
import { computed, onBeforeUnmount } from 'vue'
import { sameExercise } from '../log/exercise'
import type { LogContents } from '../log/log'
import { check, daysUntil, TERMS, type CheckedGoal, type Term } from '../profile/goals'
import { describeTarget, exerciseChoices, isTarget, SUBJECTS, titleOf, type Subject } from '../profile/targets'
import { schedule } from '../program/current'
import { formatDate } from '../program/program'
import { DISTANCES, fieldsOf, isGoalForm, targetOf, type GoalFields, type GoalForm } from './goalFields'
import { typed, useGoalForm } from './useGoalForm'

/** Goals, chosen from lists, on the Profile page. They tick themselves off when the log shows them. */
const props = defineProps<{ today: string; log?: LogContents }>()
const emit = defineEmits<{ history: [] }>()

const { goals, form, isNew, box, open: openForm, submit, remove, newId } = useGoalForm<GoalForm>('goalForm', isGoalForm)
const data = computed(() => ({ entries: props.log?.entries ?? [], schedule: schedule.value, today: props.today }))
const checked = computed(() => check(goals.value, data.value))
const groups = computed(() =>
  [...(Object.keys(TERMS) as Term[]), undefined].flatMap((term) => {
    const list = checked.value.filter(({ goal, isReached }) => !isReached && goal.term === term)
    return list.length > 0 ? [{ term, label: term && TERMS[term], list }] : []
  }),
)
const reached = computed(() => checked.value.filter(({ isReached }) => isReached))

const open = (goal: GoalForm) => openForm({ ...goal, fields: fieldsOf(goal.target) })
const fields = computed(() => form.value?.fields ?? fieldsOf(form.value?.target))
const set = (more: Partial<GoalFields>) => (form.value = { ...form.value!, fields: { ...fields.value, ...more } })

const exercises = computed(() => {
  const { subject, name } = fields.value
  const { lifts, bodyweight } = exerciseChoices(data.value.entries, schedule.value)
  const list = subject === 'strength' ? lifts : bodyweight
  // One that is no longer in the log or the program.
  return !name || list.some((known) => sameExercise(known, name)) ? list : [name, ...list]
})
/** The same exercise in the list, which may be written a little differently. */
const exercise = computed(() => exercises.value.find((name) => sameExercise(name, fields.value.name)) ?? '')
const chooseSubject = (subject: Subject) => set({ ...fieldsOf(undefined), subject })

const target = computed(() => targetOf(fields.value))
/** From before goals were chosen from lists. It has only words, so the user ticks it off. */
const isInWords = computed(() => !isNew.value && !isTarget(form.value?.target) && !fields.value.subject)
/** Another target for a goal that was reached is a new goal, so the one reached is not lost. */
const isNext = computed(() => reached.value.some(({ goal }) => goal.id === form.value?.id) && !!target.value && JSON.stringify(form.value?.target) !== JSON.stringify(target.value))
/** The first day that counts. */
const since = computed(() => (isNext.value || (target.value && !form.value?.since) ? props.today : form.value?.since))
const preview = computed(() => target.value && check([{ id: '', title: '', target: target.value, ...(since.value && { since: since.value }) }], data.value)[0]!.progress)

function save() {
  const { term, isDone, doneOn } = form.value!
  if (target.value) submit({ ...(isNext.value && { id: newId() }), title: titleOf(target.value), target: target.value, ...(term && { term }), ...(since.value && { since: since.value }) })
  else if (isInWords.value) submit({ ...(term && { term }), ...(since.value && { since: since.value }), ...(isDone && { isDone }), ...(isDone && doneOn && { doneOn }) })
}

/** What the form says, to tell whether anything was changed in it. */
const saidBy = (goal: GoalForm) => JSON.stringify([goal.fields ?? fieldsOf(goal.target), goal.term ?? '', goal.since ?? '', goal.date ?? '', goal.notes?.trim() ?? '', !!goal.isDone])

// Leaving closes the form. What was changed is saved if the user says so.
onBeforeUnmount(() => {
  if (!form.value) return
  if (saidBy(form.value) !== saidBy(goals.value.find(({ id }) => id === form.value!.id) ?? { id: '', title: '', ...(form.value.since && { since: form.value.since }) })) {
    if (!target.value && !isInWords.value) window.alert('The goal was not finished, so it was not saved.')
    else if (window.confirm(`Save your changes to the goal${target.value ? ` “${titleOf(target.value)}”` : ''}?`)) save()
  }
  form.value = undefined
})

/** Cleared keeps the old one. Without a date, a goal that was reached would start again today. */
function setSince(since: string) {
  if (since) form.value = { ...form.value!, since }
}
function setTerm(value: string) {
  const { term: _, ...rest } = form.value!
  form.value = { ...rest, ...(value && { term: value as Term }) }
}
function setDone(isOn: boolean) {
  const { isDone: _, doneOn: __, ...rest } = form.value!
  form.value = { ...rest, ...(isOn && { isDone: true, doneOn: props.today }) }
}

function due(date: string): string {
  const days = daysUntil(date, props.today)
  return `By ${formatDate(date)}${days === 0 ? ', today' : days > 0 ? `, ${days} ${days === 1 ? 'day' : 'days'} left` : ', which has passed'}`
}
const reachedText = ({ progress, reachedOn }: CheckedGoal) => (progress.reachedOn ? `${formatDate(progress.reachedOn)}, from your log` : `Ticked off by you${reachedOn ? `, ${formatDate(reachedOn)}` : ''}`)
</script>

<template>
  <div class="panel space-y-3">
    <h2 class="font-display text-xl">Goals</h2>
    <p v-if="groups.length === 0 && !form" class="text-muted">A weight, a run, reps or days in a row. When your log shows it, it ticks itself off.</p>

    <section v-for="{ term, label, list } in groups" :key="term ?? 'any'" :aria-label="label ?? 'Other goals'">
      <h3 v-if="label" class="text-sm font-semibold text-muted">{{ label }}</h3>
      <ul class="divide-y divide-line">
        <li v-for="{ goal, progress } in list" :key="goal.id">
          <button class="press w-full py-3 text-left" :aria-label="`Change ${goal.title}`" @click="open(goal)">
            <span class="block font-display text-xl leading-tight">{{ goal.title }}</span>
            <span v-if="progress.part !== undefined" class="goal-bar my-2"><span :style="{ width: `${progress.part * 100}%` }" /></span>
            <span v-if="progress.text" class="block text-sm">{{ progress.text }}</span>
            <span v-else-if="progress.before" class="block text-sm">Done before: {{ progress.before }}. Not yet since you set it.</span>
            <span v-if="goal.date" class="block text-sm">{{ due(goal.date) }}</span>
            <span v-if="goal.notes" class="log-text block text-sm text-muted">{{ goal.notes }}</span>
          </button>
        </li>
      </ul>
    </section>

    <form v-if="form" ref="box" class="space-y-3 border-t border-line pt-4" @submit.prevent="save">
      <h3 class="font-semibold">{{ isNew ? 'New goal' : 'Change goal' }}</h3>
      <p v-if="isInWords" class="font-display text-xl leading-tight">{{ form.title }}</p>
      <label class="field-label">
        Type
        <select class="field" :value="fields.subject" @change="chooseSubject(typed($event) as Subject)">
          <option value="" disabled>{{ isInWords ? 'In your own words' : 'Choose' }}</option>
          <option v-for="(label, subject) in SUBJECTS" :key="subject" :value="subject">{{ label }}</option>
        </select>
      </label>

      <label v-if="fields.subject === 'strength' || fields.subject === 'calisthenics'" class="field-label">
        Exercise
        <select class="field" :value="exercise" @change="set({ name: typed($event) })">
          <option value="" disabled>Choose</option>
          <option v-for="name in exercises" :key="name" :value="name">{{ name }}</option>
        </select>
      </label>
      <label v-if="fields.subject === 'calisthenics'" class="field-label">
        Goal
        <select class="field" :value="fields.measure" @change="set({ measure: typed($event) as GoalFields['measure'] })">
          <option value="reps">Reps in one set</option>
          <option value="hold">Hold for a time</option>
        </select>
      </label>
      <template v-if="fields.subject === 'running'">
        <label class="field-label">
          Distance
          <select class="field" :value="fields.distance" @change="set({ distance: typed($event), amount: '' })">
            <option v-for="(label, km) in DISTANCES" :key="km" :value="km">{{ label }}</option>
          </select>
        </label>
        <label v-if="fields.distance === 'other'" class="field-label">Kilometres<input class="field" type="text" inputmode="decimal" autocomplete="off" :value="fields.amount" @input="set({ amount: typed($event) })" /></label>
        <label class="field-label">
          Goal
          <select class="field" :value="fields.isTimed ? 'time' : 'distance'" @change="set({ isTimed: typed($event) === 'time' })">
            <option value="distance">Run the distance</option>
            <option value="time">Run it within a time</option>
          </select>
        </label>
      </template>
      <label v-if="fields.subject === 'strength'" class="field-label">Max weight (kg)<input class="field" type="text" inputmode="decimal" autocomplete="off" :value="fields.amount" @input="set({ amount: typed($event) })" /></label>
      <label v-if="fields.subject === 'calisthenics' && fields.measure === 'reps'" class="field-label">Reps<input class="field" type="text" inputmode="numeric" autocomplete="off" :value="fields.amount" @input="set({ amount: typed($event) })" /></label>
      <label v-if="fields.subject === 'training'" class="field-label">Days in a row<input class="field" type="text" inputmode="numeric" autocomplete="off" :value="fields.amount" @input="set({ amount: typed($event) })" /></label>
      <div v-if="(fields.subject === 'running' && fields.isTimed) || (fields.subject === 'calisthenics' && fields.measure === 'hold')" class="flex gap-2">
        <label v-for="part in fields.subject === 'running' ? (['hours', 'minutes', 'seconds'] as const) : (['minutes', 'seconds'] as const)" :key="part" class="field-label min-w-0 flex-1 capitalize">
          {{ part }}<input class="field" type="text" inputmode="numeric" autocomplete="off" placeholder="0" :value="fields[part]" @input="set({ [part]: typed($event) })" />
        </label>
      </div>
      <div v-if="target && preview" class="text-sm" aria-live="polite">
        <p>Ticks itself off when your log shows {{ describeTarget(target) }}.</p>
        <p v-if="isNext">You reached the last one, so this is saved as a new goal and that one stays.</p>
        <p v-if="preview.reachedOn" class="text-muted">Your log already shows it, on {{ formatDate(preview.reachedOn) }}, so it is ticked off at once.</p>
        <p v-else-if="preview.before" class="text-muted">You did this before: {{ preview.before }}. It counts again from the day you set it.</p>
        <p v-else-if="preview.text" class="text-muted">{{ preview.text }}</p>
      </div>

      <label class="field-label">
        How far ahead
        <select class="field" :value="form.term ?? ''" @change="setTerm(typed($event))">
          <option value="">Any time</option>
          <option v-for="(label, term) in TERMS" :key="term" :value="term">{{ label }}</option>
        </select>
      </label>
      <label v-if="!isNext" class="field-label">
        Set on
        <input class="field" type="date" :max="today" :value="form.since ?? ''" @input="setSince(typed($event))" />
      </label>
      <label class="field-label">
        By when, if it matters
        <input class="field" type="date" :value="form.date ?? ''" @input="form.date = typed($event)" />
      </label>
      <label class="field-label">
        Notes
        <textarea class="field field-sizing-content block resize-none py-3" rows="2" :value="form.notes ?? ''" placeholder="Why it matters" @input="form.notes = typed($event)" />
      </label>
      <label v-if="isInWords" class="flex min-h-12 items-center gap-3 font-semibold"><input class="size-5 accent-ink" type="checkbox" :checked="form.isDone" @change="setDone(!form.isDone)" />Done</label>
      <div class="flex flex-wrap gap-3">
        <button class="button flex-1" :disabled="!target && !isInWords">Save</button>
        <button type="button" class="button-quiet" @click="form = undefined">Cancel</button>
        <button v-if="!isNew" type="button" class="button-quiet" @click="remove">Delete</button>
      </div>
    </form>
    <button v-else class="button-quiet w-full" @click="open({ id: newId(), title: '', since: today })">Add a goal</button>

    <details v-if="reached.length > 0">
      <summary class="min-h-12 py-3 font-semibold">Goals reached ({{ reached.length }})</summary>
      <ul class="divide-y divide-line">
        <li v-for="item in reached" :key="item.goal.id">
          <button class="press w-full py-3 text-left" :aria-label="`Change ${item.goal.title}`" @click="open(item.goal)">
            <span class="block font-semibold">{{ item.goal.title }}</span>
            <span class="block text-sm text-muted">{{ reachedText(item) }}</span>
          </button>
        </li>
      </ul>
    </details>
    <button v-if="!form && checked.length > 0" class="button-quiet w-full" @click="emit('history')">Look back at all goals</button>
  </div>
</template>
