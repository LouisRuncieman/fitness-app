<script setup lang="ts">
import { computed, ref } from 'vue'
import { editCompetition, eventsOf, exercisesOf, hasResult, planFor, removeCompetition, typesFor } from '../profile/competitions'
import type { CompetitionEvent, Goal } from '../profile/goals'
import { loaded, profile, saveError } from '../profile/profile'
import { CHOOSABLE_TYPES, typeName, type TrainingType } from '../program/program'
import { log } from '../log/current'
import CompetitionCard from './CompetitionCard.vue'
import EventExercises from './EventExercises.vue'
import LineIcon from './LineIcon.vue'

/** One competition: what it is, its events with their targets and results, and notes. Everything is saved as it is typed. */
/** `embedded` is at the top of its own day, where the log has the results. */
const props = defineProps<{ id: string; today: string; embedded?: boolean }>()
const emit = defineEmits<{ open: [date: string]; gone: []; moved: [id: string] }>()

const goal = computed(() => profile.value.targets?.find(({ id }) => id === props.id))
const types = computed(() => (goal.value ? typesFor(goal.value, planFor(goal.value)) : []))
const plan = computed(() => goal.value && planFor(goal.value))
const isOn = computed(() => !!goal.value?.date && goal.value.date <= props.today)
const allEvents = computed(() => (goal.value ? eventsOf(goal.value) : []))
/** One that was added and left empty is not shown. */
const events = computed(() => allEvents.value.filter((event) => [event.name, event.target, event.result].some((text) => text?.trim()) || exercisesOf(event).length > 0))
/** What was logged on its date, once that has come. */
const day = computed(() => (isOn.value ? (log.value?.entries ?? []).filter(({ date }) => date === goal.value!.date) : []))

const details = computed(() =>
  goal.value
    ? [
        { label: 'Where', text: goal.value.place },
        { label: 'Start', text: goal.value.start },
        { label: 'With', text: goal.value.team },
      ].filter(({ text }) => text?.trim())
    : [],
)
const isBare = computed(() => details.value.length === 0 && events.value.length === 0 && !goal.value?.notes?.trim())
/** A new one has nothing to look at yet. */
const isEditing = ref(isBare.value && !!goal.value && !isOn.value)

const textOf = (event: Event) => (event.target as HTMLInputElement).value
const set = (change: Partial<Goal>) => editCompetition(props.id, change)
const isLogged = computed(() => !!props.embedded && isOn.value)
/** Off this day, so the page goes with it. */
function setDate(date: string) {
  set({ date })
  if (props.embedded) emit('moved', props.id)
}
/** It always has a name. */
function rename(event: Event) {
  if (textOf(event).trim()) set({ title: textOf(event) })
}
/** An emptied name comes back whole, not as its last letter. */
let nameBefore = ''
function putBack(event: Event) {
  if (!textOf(event).trim()) set({ title: nameBefore })
  ;(event.target as HTMLInputElement).value = goal.value!.title
}

function toggle(type: TrainingType) {
  const chosen = types.value.includes(type) ? types.value.filter((other) => other !== type) : [...types.value, type]
  // It always has a colour.
  if (chosen.length > 0) set({ types: chosen })
}
const setEvent = (id: string, change: Partial<CompetitionEvent>) => set({ events: allEvents.value.map((event) => (event.id === id ? { ...event, ...change } : event)) })
const addEvent = () => set({ events: [...allEvents.value, { id: crypto.randomUUID(), name: '' }] })
const removeEvent = (event: CompetitionEvent) => {
  // Without a name it may still hold exercises.
  const hasContent = [event.name, event.target, event.result].some((text) => text?.trim()) || exercisesOf(event).length > 0
  if (!hasContent || confirm(`Delete "${event.name.trim() || 'this event'}"?`)) set({ events: allEvents.value.filter(({ id }) => id !== event.id) })
}
function finish() {
  if (events.value.length < allEvents.value.length) set({ events: events.value })
  isEditing.value = false
}
function remove() {
  if (!confirm(`Delete "${goal.value!.title}"?`)) return
  removeCompetition(props.id)
  emit('gone')
}
</script>

<template>
  <section class="space-y-3">
    <p v-if="loaded && !goal" class="panel">This competition was deleted.</p>
    <template v-if="goal">
      <p v-if="saveError" class="panel border-2 border-accent" role="alert">{{ saveError }}</p>
      <CompetitionCard :goal="goal" :today="today" />
      <button v-if="!embedded && (plan || (isOn && goal.date))" class="press min-h-11 px-2 text-sm font-semibold underline" @click="emit('open', goal.date!)">Open the day</button>

      <div class="panel space-y-3">
        <div class="flex items-center justify-between gap-3">
          <h2 class="font-display text-xl">Details</h2>
          <button type="button" class="press -my-2 min-h-12 px-2 text-sm font-semibold underline" :aria-label="isEditing ? 'Finish editing' : 'Edit the competition'" @click="isEditing ? finish() : (isEditing = true)">{{ isEditing ? 'Done' : 'Edit' }}</button>
        </div>
        <template v-if="isEditing">
          <label class="field-label">Name<input class="field" :value="goal.title" autocomplete="off" autocapitalize="sentences" @focus="nameBefore = goal.title" @input="rename" @blur="putBack" /></label>
          <div class="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-3">
            <label class="field-label">Date<input class="field" type="date" :value="goal.date ?? ''" @input="setDate(textOf($event))" /></label>
            <label class="field-label">Start<input class="field" type="time" :value="goal.start ?? ''" @input="set({ start: textOf($event) })" /></label>
          </div>
          <label class="field-label">Where<input class="field" :value="goal.place ?? ''" autocomplete="off" autocapitalize="words" @input="set({ place: textOf($event) })" /></label>
          <label class="field-label">With<input class="field" :value="goal.team ?? ''" autocomplete="off" autocapitalize="words" placeholder="On your own, or your team" @input="set({ team: textOf($event) })" /></label>
          <div role="group" aria-label="What is in it">
            <p class="mb-2 text-sm font-semibold">What is in it</p>
            <div class="flex flex-wrap gap-2">
              <button v-for="type in CHOOSABLE_TYPES" :key="type" type="button" class="press flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold" :class="types.includes(type) ? `type-${type}` : 'bg-page'" :aria-pressed="types.includes(type)" @click="toggle(type)"><LineIcon :name="type" /><span class="first-letter:uppercase">{{ typeName(type) }}</span></button>
            </div>
          </div>
        </template>
        <dl v-else-if="details.length > 0" class="space-y-2">
          <div v-for="{ label, text } in details" :key="label" class="flex gap-3"><dt class="w-16 shrink-0 text-muted">{{ label }}</dt><dd class="min-w-0 font-semibold wrap-anywhere">{{ text }}</dd></div>
        </dl>
        <p v-else class="text-muted">Where, when and who with.</p>
      </div>

      <div class="panel space-y-3">
        <h2 class="font-display text-xl">Events</h2>
        <template v-if="isEditing">
          <div v-for="(event, index) in allEvents" :key="event.id" class="space-y-2 border-t border-line pt-3 first-of-type:border-0 first-of-type:pt-0">
            <div class="flex items-center gap-1">
              <input class="field mt-0 min-w-0 flex-1" :value="event.name" :aria-label="`Event ${index + 1}`" autocomplete="off" autocapitalize="sentences" placeholder="Event" @input="setEvent(event.id, { name: textOf($event) })" />
              <button type="button" class="icon-button -mr-2 shrink-0" :aria-label="`Delete event ${index + 1}`" @click="removeEvent(event)"><LineIcon name="bin" /></button>
            </div>
            <EventExercises :exercises="exercisesOf(event)" :day="day" :logged="isLogged" editing @change="setEvent(event.id, { exercises: $event })" />
            <div class="grid grid-cols-2 gap-2">
              <label class="field-label min-w-0">{{ exercisesOf(event).length > 0 ? 'Overall target' : 'Target' }}<input class="field" :value="event.target ?? ''" autocomplete="off" placeholder="Under 22 min" @input="setEvent(event.id, { target: textOf($event) })" /></label>
              <label class="field-label min-w-0">{{ exercisesOf(event).length > 0 ? 'Overall result' : 'Result' }}<input class="field" :value="event.result ?? ''" autocomplete="off" @input="setEvent(event.id, { result: textOf($event) })" /></label>
            </div>
          </div>
          <button type="button" class="button-quiet w-full" aria-label="Add an event" @click="addEvent">+ Add</button>
        </template>
        <ul v-else-if="events.length > 0" class="divide-y divide-line">
          <li v-for="event in events" :key="event.id" class="py-3 first:pt-0 last:pb-0">
            <!-- Of a single exercise, its name says it all. -->
            <p v-if="events.length > 1 || exercisesOf(event).length !== 1" class="font-semibold wrap-anywhere">{{ event.name || 'Event' }}</p>
            <EventExercises v-if="exercisesOf(event).length > 0" class="my-1" :exercises="exercisesOf(event)" :day="day" :logged="isLogged" :editing="false" />
            <p v-if="event.target" class="text-sm text-muted wrap-anywhere">Target: {{ event.target }}</p>
            <p v-if="event.result" class="font-display text-lg leading-tight wrap-anywhere">{{ event.result }}</p>
          </li>
        </ul>
        <p v-else class="text-muted">What you will do, with a target for each.</p>
        <button v-if="!isEditing && !isLogged && isOn && !hasResult(goal)" type="button" class="button w-full" @click="isEditing = true">Add your results</button>
      </div>

      <p v-if="embedded && plan?.goal" class="panel text-sm wrap-anywhere">{{ plan.goal }}</p>
      <div v-if="isEditing || goal.notes?.trim()" class="panel space-y-2">
        <h2 class="font-display text-xl"><label for="competition-notes">Notes</label></h2>
        <textarea v-if="isEditing" id="competition-notes" class="field field-sizing-content block resize-none py-3" rows="2" :value="goal.notes ?? ''" placeholder="Kit, food, travel, how it went" @input="set({ notes: textOf($event) })" />
        <p v-else class="log-text">{{ goal.notes }}</p>
      </div>
      <button v-if="isEditing" type="button" class="press min-h-12 w-full text-sm font-semibold underline" @click="remove">Delete this competition</button>
    </template>
  </section>
</template>
