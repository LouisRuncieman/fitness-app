<script setup lang="ts">
import { computed } from 'vue'
import { programProgress } from '../log/history'
import type { LogEntry } from '../log/log'
import { dayLine } from '../notifications/today'
import { competitionOn, eventsOf, typesFor } from '../profile/competitions'
import { bestDays } from '../profile/bestDays'
import { profile } from '../profile/profile'
import { programError, schedule } from '../program/current'
import { formatDate, fromToday, typeName } from '../program/program'
import settings from '../settings.json'
import { titleSize } from '../titleSize'
import { blendOf, dayActivity, typesOf } from '../watch/activity'
import { readMinimumMode } from '../log/minimumMode'
import { dayProgress } from '../watch/workout'
import BestMark from './BestMark.vue'
import DoneTick from './DoneTick.vue'
import GarminMark from './GarminMark.vue'
import GoldStars from './GoldStars.vue'
import LineIcon from './LineIcon.vue'
import LineText from './LineText.vue'
import TypePattern from './TypePattern.vue'

/** A day at a glance. Home and the day's own page show this same card. `entries` is undefined until the log has been read. */
const props = defineProps<{ date: string; today: string; entries?: LogEntry[]; opens?: boolean }>()
const emit = defineEmits<{ open: [] }>()

const plan = computed(() => schedule.value.find((day) => day.date === props.date))
const progress = computed(() => dayProgress(props.entries ?? [], settings.minimumMinutes))
const isDone = computed(() => progress.value.done === 1)
/** Once done or over, what was done, if that was something else than planned. */
const day = computed(() => dayActivity(plan.value, props.entries ?? [], props.date < props.today || isDone.value))
/** Its card has the competition's own colours, whatever was logged. */
const competition = computed(() => competitionOn(profile.value.targets ?? [], plan.value, props.date))
const types = computed(() => (competition.value ? typesFor(competition.value, plan.value) : typesOf(day.value)))
const activity = computed(() => (competition.value ? { label: plan.value?.session ?? competition.value.title, type: types.value[0]! } : day.value.main))
const line = computed(() => (props.date <= props.today ? dayLine(props.date) : undefined))
/** One line on how far the day got. Nothing for a day to come. */
const state = computed(() => {
  if (!props.entries || props.date > props.today) return { text: '', isTicked: false, isFull: false }
  const { minutes } = progress.value
  const isFull = programProgress(plan.value, props.entries).done
  const done = isFull ? 'done' : isDone.value ? 'minimum done' : ''
  const isToday = props.date === props.today
  const { missing } = progress.value
  // Minutes to go are the minimum's business, and today that is not the goal unless asked for.
  const counting = isToday && (!plan.value || readMinimumMode(props.date))
  const short = missing ? `${minutes} min, ${missing.toLowerCase()} not logged` : minutes ? (counting ? `${settings.minimumMinutes - minutes} min to go` : `${minutes} min`) : done ? '' : isToday ? 'Not done yet' : 'Not done'
  const text = [done, isDone.value ? '' : short].filter(Boolean).join(', ')
  return { text: text.charAt(0).toUpperCase() + text.slice(1), isTicked: done !== '', isFull }
})
const bests = computed(() => bestDays.value.get(props.date) ?? [])
/** The same as its tile in All days. */
const isMissed = computed(() => !!props.entries && props.date < props.today && !state.value.isTicked && !(competition.value && eventsOf(competition.value).some(({ result }) => result)))
/** A workout on this day came from the watch. */
const fromWatch = computed(() => props.entries?.some(({ watch }) => watch) ?? false)
/** How far a blend at 115° goes over the closed part: its width times sin 115°, and its height times -cos 115°. */
const CLOSED = '(90.63cqw + 42.26cqh)'
const title = computed(() => activity.value?.label ?? (programError.value ? 'No program' : props.date === props.today && profile.value.sessions?.length ? 'Pick a session' : 'No plan'))
</script>

<template>
  <!-- Where the card opens its day, the button covers all of it, so a tap on the line does too. -->
  <div class="day-card poster @container relative overflow-hidden rounded-[1.75rem]" :class="[activity ? `type-${activity.type}` : 'is-empty', { press: opens, 'is-gold': competition, 'is-missed': isMissed }]">
    <!-- The colours and the pattern are as large as this part, whatever opens under it, and only carry on below. -->
    <div class="relative">
    <div v-if="activity" class="pattern-box"><div class="absolute inset-0 -bottom-[150rem]" :style="{ background: blendOf(types, CLOSED) }" /><div class="pattern-below"><TypePattern :type="activity.type" class="h-[100cqh]! overflow-visible [mask-image:none]" /></div></div>
    <GoldStars v-if="competition" />
    <component :is="opens ? 'button' : 'div'" class="block w-full px-5 py-4 text-left" :class="{ 'after:absolute after:inset-0 after:z-[1]': opens }" @click="opens && emit('open')">
      <span class="relative block text-sm font-semibold">{{ fromToday(date, today) }}, {{ formatDate(date) }}</span>
      <span class="relative mt-4 flex min-h-5 flex-wrap items-center gap-x-3.5 text-sm font-semibold"><span v-for="type in types" :key="type" class="flex items-center gap-1.5"><LineIcon :name="type" /><span class="first-letter:uppercase">{{ typeName(type) }}</span></span></span>
      <component :is="opens ? 'span' : 'h1'" class="relative block font-display leading-none" :style="{ fontSize: titleSize(title) }">{{ title }}</component>
      <span class="relative mt-2 flex min-h-6 items-center gap-1.5 font-medium">
        <DoneTick v-if="state.isTicked" class="size-5 shrink-0" :full="state.isFull" />{{ state.text }}<GarminMark v-if="fromWatch" class="ml-auto" />
      </span>
      <span v-for="best in bests" :key="best.id" class="relative mt-1 flex items-center gap-1.5 font-semibold"><BestMark /><span class="min-w-0 wrap-anywhere"><span class="sr-only">Personal best: </span>{{ best.name }}</span></span>
    </component>
    <LineText v-if="line" class="today-line relative mx-5 border-t-2 border-current pt-3 pb-4" quote-class="font-display text-base leading-snug" :line="line" :on-colour="!!activity" />
    <!-- What the day's page adds about the session belongs to its card. -->
    <slot />
    </div>
    <slot name="more" />
  </div>
</template>
