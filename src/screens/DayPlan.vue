<script setup lang="ts">
import { computed, ref } from 'vue'
import { dayLine } from '../notifications/today'
import { dayPlans, plansLoaded, programError, schedule } from '../program/current'
import { EFFORT_LABELS, formatDate, fromToday, lookUp } from '../program/program'
import type { LogEntry } from '../log/log'
import settings from '../settings.json'
import { titleSize } from '../titleSize'
import { dayActivity } from '../watch/activity'
import { dayProgress } from '../watch/workout'
import LineText from './LineText.vue'
import PlanEditor, { readPlanDraft } from './PlanEditor.vue'
import QuarterRing from './QuarterRing.vue'
import TypePattern from './TypePattern.vue'

const props = defineProps<{ date: string; today: string; entries: LogEntry[] }>()
const emit = defineEmits<{ tick: []; untick: [] }>()

const result = computed(() => lookUp(schedule.value, props.date))
const plan = computed(() => (result.value.kind === 'session' ? result.value.day : undefined))
const activity = computed(() => dayActivity(plan.value, props.entries, props.date < props.today))

// A day to come belongs to the program, which is only changed by importing one.
const canEdit = computed(() => props.date <= props.today && plansLoaded.value && !programError.value)
/** Open again if the app closed halfway through a change to this day. */
const editing = ref(!!readPlanDraft(props.date))
const record = computed(() => dayPlans.value.get(props.date))

// The line of a day to come is kept for that morning.
const line = computed(() => (props.date <= props.today ? dayLine(props.date) : undefined))

const minimum = computed(() =>
  result.value.kind === 'session'
    ? result.value.day.minimum
    : `Train for at least ${settings.minimumMinutes} minutes, and make it hard.`,
)
// Not on competition day, whose minimum asks for no extra training.
const showMinutes = computed(() => new RegExp(`\\b${settings.minimumMinutes} min`).test(minimum.value))

const progress = computed(() => dayProgress(props.entries, settings.minimumMinutes))
const isTicked = computed(() => props.entries.some(({ minimum }) => minimum))
const heading = computed(() => {
  if (props.entries.length === 0) return 'At the very least'
  if (!showMinutes.value) return 'Logged'
  if (progress.value.done === 1) return 'Minimum done'
  return `${settings.minimumMinutes - (progress.value.minutes ?? 0)} min to go`
})
</script>

<template>
  <section>
    <div
      class="@container relative flex flex-col overflow-hidden rounded-[1.75rem] px-5 py-4"
      :class="[activity.main ? `type-${activity.main.type}` : 'bg-card', { 'rounded-b-none': line }]"
    >
      <TypePattern v-if="activity.main" :type="activity.main.type" />
      <div class="relative flex flex-wrap items-start justify-between gap-3 text-sm font-semibold">
        <p>{{ formatDate(date) }}</p>
        <!-- Makes it hard to mistake another day's session for today's. -->
        <p class="from-today shrink-0 rounded-full border-2 border-current px-3">{{ fromToday(date, today) }}</p>
      </div>

      <template v-if="activity.main">
        <p class="relative pt-5 text-sm font-semibold first-letter:uppercase">
          {{ activity.main.type }}<template v-if="plan && !activity.replaced"> · {{ EFFORT_LABELS[plan.effort] }}</template>
        </p>
        <h1 class="relative font-display leading-[0.95]" :style="{ fontSize: titleSize(activity.main.label) }">
          {{ activity.main.label }}
        </h1>
        <p v-if="activity.extras.length > 0" class="relative mt-3 flex flex-wrap gap-2">
          <span v-for="extra in activity.extras" :key="extra.label" class="extra" :class="`type-${extra.type}`">+ {{ extra.label }}</span>
        </p>
        <p v-if="plan && activity.replaced" class="relative mt-3 font-medium">Planned: {{ plan.session }}</p>
        <template v-else-if="plan">
          <h2 class="sr-only">Goal</h2>
          <p class="relative mt-2 leading-snug font-medium first-letter:uppercase">{{ plan.goal }}</p>
        </template>
      </template>
      <template v-else>
        <h1 class="mt-5 font-display text-3xl leading-none">No session planned</h1>
        <p v-if="result.kind === 'before'" class="mt-3">The program starts on {{ formatDate(result.firstDay.date) }}.</p>
        <p v-else-if="result.kind === 'after'" class="mt-3">The program finished on {{ formatDate(result.lastDay.date) }}.</p>
        <p v-else class="mt-3">The program has nothing for this day.</p>
      </template>
      <p v-if="record?.edited" class="relative mt-3 text-sm">Changed by you. The program said: {{ record.day?.session ?? 'nothing' }}.</p>
      <PlanEditor v-if="canEdit && editing" class="relative mt-4" :date="date" :plan="plan" @saved="editing = false" @cancel="editing = false" />
      <button v-else-if="canEdit" class="press relative -mb-3 min-h-12 self-start pr-4 text-sm font-semibold" @click="editing = true">Edit plan</button>
    </div>

    <LineText v-if="line" class="day-line inverse rounded-b-[1.75rem] bg-card px-5 py-3 text-ink" quote-class="text-sm leading-snug font-semibold" :line="line" />

    <div class="panel mt-3 flex flex-wrap items-center gap-4">
      <QuarterRing v-if="showMinutes" :minutes="progress.minutes ?? settings.minimumMinutes" :done="progress.done" />
      <div class="flex-[1_1_9rem]">
        <h2 class="font-display text-xl">{{ heading }}</h2>
        <p class="mt-1 first-letter:uppercase">{{ minimum }}</p>
        <button v-if="showMinutes && date <= today && progress.done < 1" class="button-quiet mt-3 px-5" @click="emit('tick')">Tick it off</button>
        <button v-else-if="isTicked" class="button-quiet mt-3 px-5" @click="emit('untick')">Undo tick</button>
      </div>
    </div>
  </section>
</template>
