<script setup lang="ts">
import { computed } from 'vue'
import { programProgress } from '../log/history'
import { log } from '../log/current'
import { bestDays } from '../profile/bestDays'
import { competitionOn, eventsOf, typesFor } from '../profile/competitions'
import { profile } from '../profile/profile'
import { bareExercise } from '../program/bare'
import type { DayRow } from '../program/days'
import { formatDate } from '../program/program'
import { shortName, shorten } from '../program/short'
import settings from '../settings.json'
import { dayActivity, typesOf } from '../watch/activity'
import { dayProgress } from '../watch/workout'
import BestMark from './BestMark.vue'
import DoneTick from './DoneTick.vue'
import GoldStars from './GoldStars.vue'
import MixPattern from './MixPattern.vue'
import TypePattern from './TypePattern.vue'

/** One day of Program: a row of its own in this week, and a square among the seven of another. */
const props = defineProps<{ day: DayRow; today: string; row?: boolean }>()
const emit = defineEmits<{ open: [date: string]; competition: [id: string] }>()

const date = computed(() => props.day.date)
const isToday = computed(() => date.value === props.today)
const targets = computed(() => profile.value.targets ?? [])
const competition = computed(() => competitionOn(targets.value, props.day.plan, date.value))
const shown = computed(() => {
  const { plan, entries } = props.day
  const activity = dayActivity(plan, entries, date.value < props.today)
  if (!competition.value) return { ...activity, types: typesOf(activity) }
  // Named and coloured after the competition, whatever was logged.
  const types = typesFor(competition.value, plan)
  return { main: { label: plan?.session ?? competition.value.title, type: types[0]! }, extras: [], replaced: false, types }
})
const main = computed(() => shown.value.main)
const name = computed(() => {
  if (!main.value) return ''
  if (props.row) return main.value.label
  const { plan } = props.day
  return plan && main.value.label === plan.session ? shortName(plan) : shorten(main.value.label, main.value.type)
})

const minimumDone = computed(() => dayProgress(props.day.entries, settings.minimumMinutes).done === 1)
/** Not only the minimum. */
const programDone = computed(() => !!props.day.plan && !shown.value.replaced && programProgress(props.day.plan, props.day.entries).done)
/** Planned or not, a day that is over without its minimum is grey. A competition with a result was done, even if nothing was logged. */
const isMissed = computed(
  () => !!log.value && date.value < props.today && !minimumDone.value && !programDone.value && !(competition.value && eventsOf(competition.value).some(({ result }) => result)),
)
/** What is left to do today, at the least. */
const minimum = computed(() => (props.row && isToday.value && props.day.plan && !minimumDone.value && !programDone.value ? bareExercise(props.day.plan) : undefined))

const label = computed(() => {
  const { plan, entries } = props.day
  const parts = [[main.value?.label ?? 'nothing planned', ...shown.value.extras.map((extra) => extra.label)].join(' and ')]
  if (shown.value.replaced) parts.push(`instead of ${plan!.session}`)
  if (isToday.value) parts.push('today')
  if (programDone.value) parts.push('program done')
  if (minimumDone.value) {
    if (!programDone.value) parts.push('minimum done')
  } else if (entries.length > 0) parts.push('minimum not reached')
  else if (log.value && date.value < props.today) parts.push('nothing logged')
  if (bestDays.value.has(date.value)) parts.push('personal best')
  return `Open ${formatDate(date.value)}: ${parts.join(', ')}`
})

/** "Tue" and "29th Dec", one over the other. */
const written = computed(() => formatDate(date.value, props.today).split(/ (.*)/))
/** A competition on a day with nothing else to show opens its own page. */
const choose = () => (competition.value?.id && !props.day.plan && date.value > props.today ? emit('competition', competition.value.id) : emit('open', date.value))
</script>

<template>
  <li class="tile flex min-w-0" :class="[row ? 'is-row' : 'is-square', { 'is-empty': !main, 'is-now': isToday }]" :aria-current="isToday ? 'date' : undefined">
    <button
      class="press relative flex w-full overflow-hidden"
      :class="[main ? `poster type-${main.type}` : 'bg-card', { 'is-gold': competition, 'is-missed': isMissed, 'outline-4 outline-offset-[-4px] outline-ink': isToday && !main }]"
      :aria-label="label"
      @click="choose"
    >
      <MixPattern v-if="shown.types.length > 1" :types="shown.types" />
      <TypePattern v-else-if="main" :type="main.type" />
      <!-- On a square they are as big as they can be, and the far ones are off it. -->
      <GoldStars v-if="competition" :class="{ 'top-auto! bottom-0.5 w-32!': !row }" />
      <template v-if="row">
        <span class="relative w-[4.25rem] shrink-0 text-[0.8125rem] leading-tight font-semibold">
          <span v-if="isToday" class="is-today">Today</span>
          <template v-else>{{ written[0] }}<br />{{ written[1] }}</template>
        </span>
        <span class="relative min-w-0 flex-1">
          <span v-if="main" class="name block font-display leading-none">{{ name }}</span>
          <span v-else class="text-sm text-muted">{{ date < today ? 'Nothing' : 'No plan' }}</span>
          <span v-for="extra in shown.extras" :key="extra.label" class="extra mt-1 mr-1 inline-block" :class="`type-${extra.type}`">+ {{ extra.label }}</span>
          <span v-if="minimum" class="mt-1.5 block text-sm font-semibold">Min: {{ minimum }}</span>
        </span>
      </template>
      <template v-else>
        <span class="number" :class="{ 'text-muted': !main }">{{ Number(date.slice(8)) }}</span>
        <span v-if="main" class="name relative font-display">{{ name }}</span>
      </template>
      <!-- A dotted circle for the minimum, a solid one for the session. -->
      <span class="marks">
        <BestMark v-if="bestDays.has(date)" />
        <DoneTick v-if="minimumDone || programDone" :class="row ? 'size-5' : 'size-4'" :full="programDone" />
      </span>
    </button>
  </li>
</template>
