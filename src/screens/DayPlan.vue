<script setup lang="ts">
import { computed, ref } from 'vue'
import { dayPlans, loadProgram, plansLoaded, program, programError, schedule } from '../program/current'
import { formatDate, lookUp, type ProgramDay } from '../program/program'
import { savePlan } from '../log/storage'
import { bareExercise } from '../program/bare'
import { competitionOn } from '../profile/competitions'
import { profile } from '../profile/profile'
import type { LogEntry } from '../log/log'
import settings from '../settings.json'
import { dayActivity } from '../watch/activity'
import { dayProgress } from '../watch/workout'
import DayCard from './DayCard.vue'
import PlanEditor, { readPlanDraft } from './PlanEditor.vue'
import { useAction } from './useAction'

/** `entries` is undefined until the log has been read. */
const props = defineProps<{ date: string; today: string; entries?: LogEntry[] }>()
const emit = defineEmits<{ competition: [id: string] }>()

const result = computed(() => lookUp(schedule.value, props.date))
const plan = computed(() => (result.value.kind === 'session' ? result.value.day : undefined))
/** One that was only found in the program has no page yet. */
const competition = computed(() => competitionOn(profile.value.targets ?? [], plan.value, props.date)?.id)
const activity = computed(() => dayActivity(plan.value, props.entries ?? [], props.date < props.today || dayProgress(props.entries ?? [], settings.minimumMinutes).done === 1))

// Of a day to come, only the exercises are changed, in its log.
const canEdit = computed(() => props.date <= props.today && plansLoaded.value && !programError.value)
/** Open again if the app closed halfway through a change to this day. */
const editing = ref(!!readPlanDraft(props.date))
const record = computed(() => dayPlans.value.get(props.date))
/** Only another session is worth a word. Other numbers or wording are not. */
const changedFrom = computed(() => {
  const { day, edited } = record.value ?? {}
  return edited && edited.session !== day?.session ? (day?.session ?? 'nothing') : undefined
})
const isOpen = ref(false)
const bare = computed(() => bareExercise(plan.value))
/** Each on its own line, which is easier to read than a paragraph. */
const sentences = (text: string) => text.split(/(?<=[.!?])\s+(?=\p{Lu})/u).filter(Boolean)

/** On a day with no program, one of the saved sessions can be its plan. */
const basics = computed(() => (canEdit.value && !plan.value ? (profile.value.sessions ?? []) : []))
const { busy, error, run } = useAction()
const pick = (session: ProgramDay) =>
  run(async () => {
    await loadProgram()
    const prescribed = program.value.find((day) => day.date === props.date)
    dayPlans.value = await savePlan(props.date, prescribed, { ...session, date: props.date })
  }, 'Not saved.')
</script>

<template>
  <section class="space-y-3">
    <DayCard :date="date" :today="today" :entries="entries">
      <!-- A full prescription is long to read, so it waits until it is asked for. -->
      <div v-if="plan || competition" class="relative flex flex-wrap gap-x-5 px-5 pb-1">
        <button v-if="competition" class="press min-h-12 text-sm font-semibold underline" @click="emit('competition', competition)">The competition</button>
        <button v-if="plan" class="press min-h-12 text-sm font-semibold underline" :aria-expanded="isOpen || editing" @click="isOpen = !isOpen">About this session</button>
      </div>
      <template #more>
      <div v-if="!plan || isOpen || editing" class="relative mx-5 mb-4 space-y-4 rounded-2xl bg-card p-4 text-ink">
      <template v-if="plan">
        <div v-if="plan.goal">
          <h2 class="font-display text-lg">The goal</h2>
          <p v-for="(sentence, index) in sentences(plan.goal)" :key="index" class="mt-1 wrap-anywhere first-letter:uppercase">{{ sentence }}</p>
        </div>
        <div v-if="plan.minimum || bare">
          <h2 class="font-display text-lg">The minimum</h2>
          <p v-if="bare" class="mt-1 font-semibold">{{ bare }}, {{ settings.minimumMinutes }} min</p>
          <p v-for="(sentence, index) in sentences(plan.minimum)" :key="index" class="mt-1 wrap-anywhere first-letter:uppercase">{{ sentence }}</p>
        </div>
      </template>
      <div v-else>
        <h2 class="font-display text-xl">Plan</h2>
        <p>No session planned</p>
        <p v-if="result.kind === 'before'" class="mt-1">The program starts on {{ formatDate(result.firstDay.date) }}.</p>
        <p v-else-if="result.kind === 'after'" class="mt-1">The program finished on {{ formatDate(result.lastDay.date) }}.</p>
        <p v-else class="mt-1">The program has nothing for this day.</p>
        <div v-if="basics.length > 0 && !editing" class="mt-3 flex flex-wrap gap-2" role="group" aria-label="Pick a session">
          <button v-for="(session, index) in basics" :key="index" class="plan-button-quiet" :class="`type-${session.type}`" :disabled="busy" @click="pick(session)">{{ session.session }}</button>
        </div>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-if="changedFrom" class="mt-3 text-sm">You changed this. The program had: {{ changedFrom }}.</p>
      </div>
      <PlanEditor v-if="canEdit && editing" :date="date" :plan="plan" @saved="editing = false" @cancel="editing = false" />
      <button v-else-if="canEdit" class="press -mb-3 min-h-12 pr-4 text-sm font-semibold" @click="editing = true">Edit plan</button>
      </div>
      </template>
    </DayCard>

    <template v-if="plan">
      <p v-if="activity.replaced" class="px-2 font-medium">Planned: {{ plan.session }}</p>
      <p v-if="changedFrom" class="px-2 text-sm">You changed this. The program had: {{ changedFrom }}.</p>
    </template>


    <p v-if="activity.extras.length > 0" class="flex flex-wrap gap-2 px-2">
      <span v-for="extra in activity.extras" :key="extra.label" class="extra" :class="`type-${extra.type}`">+ {{ extra.label }}</span>
    </p>
  </section>
</template>
