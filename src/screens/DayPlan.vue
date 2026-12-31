<script setup lang="ts">
import { computed, ref } from 'vue'
import { dayLine } from '../notifications/today'
import { dayPlans, plansLoaded, programError, schedule } from '../program/current'
import { EFFORT_LABELS, formatDate, fromToday, lookUp } from '../program/program'
import { programProgress } from '../log/history'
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
const emit = defineEmits<{ tick: [kind: 'minimum' | 'program']; untick: [kind: 'minimum' | 'program'] }>()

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
const whole = computed(() => programProgress(plan.value?.exercises ?? [], props.entries))
const heading = computed(() => {
  if (props.entries.length === 0) return 'At the very least'
  if (!showMinutes.value) return 'Logged'
  if (progress.value.done === 1) return 'Minimum done'
  return `${settings.minimumMinutes - (progress.value.minutes ?? 0)} min to go`
})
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

      <LineText v-if="line" class="day-line inverse bg-card px-5 py-3 text-ink" quote-class="text-sm leading-snug font-semibold" :line="line" />
    </div>

    <!-- Two goals: the whole program first, and the minimum for when that is all there is time for. -->
    <div class="panel mt-3 space-y-5">
      <div v-if="plan || whole.ticked" class="goal flex flex-wrap items-center gap-4">
        <QuarterRing :done="whole.done ? 1 : whole.total > 0 ? whole.logged / whole.total : 0">
          <span v-if="whole.total > 0 && !whole.done" class="font-display text-xl" aria-hidden="true">{{ whole.logged }}/{{ whole.total }}</span>
          <svg v-else class="size-9 fill-none stroke-[3.5]" :class="whole.done ? 'stroke-current' : 'stroke-line'" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 6" /></svg>
        </QuarterRing>
        <div class="flex-[1_1_9rem]">
          <h2 class="font-display text-xl">{{ whole.done ? 'Program done' : 'The program' }}</h2>
          <p v-if="whole.total > 0 && whole.logged === whole.total" class="mt-1">Every exercise is logged.</p>
          <p v-else-if="whole.ticked" class="mt-1">Ticked off by you.</p>
          <p v-else-if="whole.total > 0" class="mt-1">{{ whole.logged }} of {{ whole.total }} exercises logged.</p>
          <p v-else class="mt-1">The whole session, as planned above.</p>
          <button v-if="!whole.done && date <= today" class="button-quiet mt-3 px-5" @click="emit('tick', 'program')">Did it all</button>
          <button v-else-if="whole.ticked" class="press min-h-12 pr-4 text-sm font-semibold" aria-label="Undo the program’s tick" @click="emit('untick', 'program')">Undo</button>
        </div>
      </div>
      <div class="goal flex flex-wrap items-center gap-4">
        <QuarterRing v-if="showMinutes" :done="progress.done">
          <span class="font-display leading-none" :class="(progress.minutes ?? 0) > 99 ? 'text-xl' : 'text-3xl'">{{ progress.minutes ?? settings.minimumMinutes }}</span>
          <span class="text-xs leading-tight font-semibold">min</span>
        </QuarterRing>
        <div class="flex-[1_1_9rem]">
          <h2 class="font-display text-xl">{{ heading }}</h2>
          <!-- It has served its purpose once the whole program is done. -->
          <p v-if="!whole.done" class="mt-1 text-sm first-letter:uppercase">{{ minimum }}</p>
          <button v-if="showMinutes && date <= today && progress.done < 1" class="button-quiet mt-3 px-5" @click="emit('tick', 'minimum')">Tick it off</button>
          <button v-else-if="isTicked" class="press min-h-12 pr-4 text-sm font-semibold" aria-label="Undo the minimum’s tick" @click="emit('untick', 'minimum')">Undo</button>
        </div>
      </div>
    </div>
  </section>
</template>
