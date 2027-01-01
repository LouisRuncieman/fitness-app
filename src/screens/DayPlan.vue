<script setup lang="ts">
import { computed, ref } from 'vue'
import { dayPlans, loadProgram, plansLoaded, program, programError, schedule } from '../program/current'
import { EFFORT_LABELS, formatDate, lookUp, type ProgramDay } from '../program/program'
import { savePlan } from '../log/storage'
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

const result = computed(() => lookUp(schedule.value, props.date))
const plan = computed(() => (result.value.kind === 'session' ? result.value.day : undefined))
const activity = computed(() => dayActivity(plan.value, props.entries ?? [], props.date < props.today || dayProgress(props.entries ?? [], settings.minimumMinutes).done === 1))

// A day to come belongs to the program, which is only changed by importing one.
const canEdit = computed(() => props.date <= props.today && plansLoaded.value && !programError.value)
/** Open again if the app closed halfway through a change to this day. */
const editing = ref(!!readPlanDraft(props.date))
const record = computed(() => dayPlans.value.get(props.date))
const isOpen = ref(false)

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
    <DayCard :date="date" :today="today" :entries="entries" />

    <div class="panel">
      <h2 class="font-display text-xl">Plan</h2>
      <template v-if="plan">
        <p v-if="activity.replaced" class="font-medium">Planned: {{ plan.session }}</p>
        <template v-else>
          <!-- One line until asked for, because a full prescription is long to read. -->
          <button v-if="plan.goal" class="press flex min-h-12 w-full items-center gap-2 text-left" :aria-expanded="isOpen" @click="isOpen = !isOpen">
            <span class="min-w-0 flex-1 leading-snug first-letter:uppercase" :class="isOpen ? 'log-text' : 'truncate'">{{ plan.goal }}</span>
            <svg class="size-5 shrink-0 fill-none stroke-current stroke-[2.6]" :class="{ 'rotate-180': isOpen }" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7" /></svg>
          </button>
          <p class="mt-1 text-sm text-muted first-letter:uppercase">{{ EFFORT_LABELS[plan.effort] }}</p>
        </template>
      </template>
      <template v-else>
        <p>No session planned</p>
        <p v-if="result.kind === 'before'" class="mt-1">The program starts on {{ formatDate(result.firstDay.date) }}.</p>
        <p v-else-if="result.kind === 'after'" class="mt-1">The program finished on {{ formatDate(result.lastDay.date) }}.</p>
        <p v-else class="mt-1">The program has nothing for this day.</p>
        <div v-if="basics.length > 0 && !editing" class="mt-3 flex flex-wrap gap-2" role="group" aria-label="Pick a session">
          <button v-for="(session, index) in basics" :key="index" class="plan-button-quiet" :class="`type-${session.type}`" :disabled="busy" @click="pick(session)">{{ session.session }}</button>
        </div>
        <p v-if="error" role="alert">{{ error }}</p>
      </template>
      <p v-if="activity.extras.length > 0" class="mt-3 flex flex-wrap gap-2">
        <span v-for="extra in activity.extras" :key="extra.label" class="extra" :class="`type-${extra.type}`">+ {{ extra.label }}</span>
      </p>
      <p v-if="record?.edited" class="mt-3 text-sm">Changed by you. The program said: {{ record.day?.session ?? 'nothing' }}.</p>
      <PlanEditor v-if="canEdit && editing" class="mt-4" :date="date" :plan="plan" @saved="editing = false" @cancel="editing = false" />
      <button v-else-if="canEdit" class="press -mb-3 min-h-12 pr-4 text-sm font-semibold" @click="editing = true">Edit plan</button>
    </div>
  </section>
</template>
