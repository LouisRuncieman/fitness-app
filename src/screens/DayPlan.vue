<script setup lang="ts">
import { computed, ref } from 'vue'
import { dayLine } from '../notifications/today'
import { dayPlans, plansLoaded, programError, schedule } from '../program/current'
import { EFFORT_LABELS, formatDate, fromToday, lookUp } from '../program/program'
import type { LogEntry } from '../log/log'
import { titleSize } from '../titleSize'
import { dayActivity } from '../watch/activity'
import LineIcon from './LineIcon.vue'
import LineText from './LineText.vue'
import PlanEditor, { readPlanDraft } from './PlanEditor.vue'
import TypePattern from './TypePattern.vue'

const props = defineProps<{ date: string; today: string; entries: LogEntry[] }>()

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
</script>

<template>
  <section>
    <div class="poster overflow-hidden rounded-[1.75rem]">
      <div class="@container relative flex flex-col overflow-hidden px-5 py-4" :class="activity.main ? `type-${activity.main.type}` : 'bg-card'">
        <TypePattern v-if="activity.main" :type="activity.main.type" />
        <div class="relative flex flex-wrap items-start justify-between gap-3 text-sm font-semibold">
          <p>{{ formatDate(date) }}</p>
          <!-- Makes it hard to mistake another day's session for today's. -->
          <p class="from-today shrink-0 rounded-full border-2 border-current px-3">{{ fromToday(date, today) }}</p>
        </div>

        <template v-if="activity.main">
          <div class="relative flex items-center gap-1.5 pt-5 text-sm font-semibold">
            <LineIcon :name="activity.main.type" />
            <p class="first-letter:uppercase">
              {{ activity.main.type }}<template v-if="plan && !activity.replaced"> · {{ EFFORT_LABELS[plan.effort] }}</template>
            </p>
          </div>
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
    </div>

    <div v-if="line" class="day-line mt-1 flex gap-3 px-3 pt-4 pb-3">
      <svg class="quote-mark mt-0.5 w-8 shrink-0 self-start" :style="{ fill: activity.main ? `var(--${activity.main.type})` : 'var(--muted)' }" viewBox="0 0 32 26" aria-hidden="true">
        <path d="M13 2C5 4 2 9 2 16a6 6 0 1 0 7-5.9C9.500 7.500 11 5.500 14 4.500zM29 2c-8 2-11 7-11 14a6 6 0 1 0 7-5.900c.5-2.600 2-4.600 5-5.600z" />
      </svg>
      <LineText quote-class="font-display text-base leading-snug" :line="line" />
    </div>
  </section>
</template>
