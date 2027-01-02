<script lang="ts">
import { ref } from 'vue'

/** Kept until the app is closed, so Back finds the list as it was. */
const isAllTime = ref(false)
/** Everything (""), a year ("2026") or a month ("2026-12"). */
const period = ref('')
</script>

<script setup lang="ts">
import { computed, nextTick, onMounted, watch } from 'vue'
import { programProgress } from '../log/history'
import { rpeSoFar } from '../progress/days'
import { log, logProblem } from '../log/current'
import { competitionOn, eventsOf, typesFor } from '../profile/competitions'
import { bestDays } from '../profile/bestDays'
import { loadProfile, profile } from '../profile/profile'
import { schedule, shownSpan } from '../program/current'
import { listDays, withCompetitions } from '../program/days'
import { formatDate } from '../program/program'
import settings from '../settings.json'
import { dayActivity, typesOf } from '../watch/activity'
import { dayProgress } from '../watch/workout'
import BestMark from './BestMark.vue'
import DoneTick from './DoneTick.vue'
import GoldStars from './GoldStars.vue'
import MixPattern from './MixPattern.vue'
import TypePattern from './TypePattern.vue'

const props = defineProps<{ today: string }>()
const emit = defineEmits<{ open: [date: string]; competition: [id: string]; ready: [] }>()

onMounted(loadProfile)
const entries = computed(() => log.value?.entries ?? [])

const span = computed(shownSpan)
const targets = computed(() => profile.value.targets ?? [])
const everything = computed(() => withCompetitions(listDays(schedule.value, entries.value, props.today), targets.value))
/** Only this program: what comes after it is under All time. */
const isInProgram = (date: string) => date === props.today || (date >= span.value.first && date <= span.value.last)
const days = computed(() =>
  everything.value
    // The program being worked on has today too, so there is always a way to it.
    .filter(({ date }) => (isAllTime.value ? date.startsWith(period.value) && years.value.includes(date.slice(0, 4)) : isInProgram(date)))
    .map((day) => {
      const activity = dayActivity(day.plan, day.entries, day.date < props.today)
      const competition = competitionOn(targets.value, day.plan, day.date)
      if (!competition) return { ...day, ...activity, types: typesOf(activity) }
      // Named and coloured after the competition, whatever was logged.
      const types = typesFor(competition, day.plan)
      return { ...day, competition, types, main: { label: day.plan?.session ?? competition.title, type: types[0]! }, extras: [], replaced: false }
    }),
)
/** Days with something to them. The others only fill the gaps, and a year of nothing else is not offered. */
const filled = computed(() => everything.value.filter((day) => day.entries.length > 0 || day.plan || day.date === props.today || competitionOn(targets.value, day.plan, day.date)))
const years = computed(() => [...new Set(filled.value.map(({ date }) => date.slice(0, 4)))])
const year = computed(() => period.value.slice(0, 4))
const months = computed(() => [...new Set(everything.value.filter(({ date }) => date.startsWith(year.value)).map(({ date }) => date.slice(0, 7)))])
const monthName = (month: string) => new Date(`${month}-01T12:00:00`).toLocaleDateString('en-GB', { month: 'short' })
const isFilterOpen = ref(false)
/** So many tiles take long to draw, so a long log opens on this year. Everything is one tap away. */
const MANY = 800
function show(all: boolean) {
  if (all && !isAllTime.value && !period.value && everything.value.length > MANY) period.value = props.today.slice(0, 4)
  isAllTime.value = all
}
const shownPeriod = computed(() => (period.value === '' ? 'Everything' : period.value.length === 4 ? period.value : `${monthName(period.value)} ${year.value}`))
/** A year stays open, to pick one of its months. */
function pick(next: string, keepOpen: boolean) {
  period.value = next
  isFilterOpen.value = keepOpen
}
const dateOf = (date: string) => formatDate(date, props.today)
type Tile = (typeof days.value)[number]

/** How big a day was, by the RPE of its session. A competition has a row of its own. */
function sizeOf(day: Tile) {
  if ('competition' in day) return 'wide'
  // As the day's card has it. With nothing logged there is nothing rated.
  const rpe = day.entries.length > 0 ? (log.value?.efforts.get(day.date) ?? rpeSoFar(day.entries).whole) : undefined
  if (rpe === undefined) return ''
  return rpe >= 8 ? 'high' : rpe >= 5 ? 'mid' : ''
}

const list = ref<HTMLElement>()
const showToday = () => list.value?.querySelector('[aria-current=date]')?.scrollIntoView({ block: 'center' })
defineExpose({ showToday })

// Today, or where the page was, can only be found once it is all there.
watch(
  () => !!log.value || logProblem.value !== '',
  async (isReady) => {
    if (!isReady) return
    await nextTick()
    emit('ready')
  },
  { immediate: true },
)

/** A competition on a day with nothing else to show opens its own page. */
const choose = (day: Tile) => ('competition' in day && day.competition.id && !day.plan && day.date > props.today ? emit('competition', day.competition.id) : emit('open', day.date))

const nothingLogged = (day: Tile) => !!log.value && day.date < props.today && day.entries.length === 0

const minimumDone = (day: Tile) => dayProgress(day.entries, settings.minimumMinutes).done === 1

/** Not only the minimum. */
const programDone = (day: Tile) => !!day.plan && !day.replaced && programProgress(day.plan, day.entries).done

/** Planned or not, a day that is over without its minimum is grey. A competition with a result was done, even if nothing was logged. */
const isMissed = (day: Tile) =>
  !!log.value && day.date < props.today && !minimumDone(day) && !programDone(day) && !('competition' in day && eventsOf(day.competition).some(({ result }) => result))

function describeDay(day: Tile) {
  const names = [day.main?.label ?? 'nothing planned', ...day.extras.map(({ label }) => label)].join(' and ')
  const parts = [names]
  if (day.replaced) parts.push(`instead of ${day.plan!.session}`)
  if (day.date === props.today) parts.push('today')
  if (programDone(day)) parts.push('program done')
  if (minimumDone(day)) {
    if (!programDone(day)) parts.push('minimum done')
  } else if (day.entries.length > 0) parts.push('minimum not reached')
  else if (nothingLogged(day)) parts.push('nothing logged')
  if (bestDays.value.has(day.date)) parts.push('personal best')
  return `Open ${formatDate(day.date)}: ${parts.join(', ')}`
}
</script>

<template>
  <section>
    <h1 class="sr-only">Program</h1>
    <p v-if="logProblem" class="mb-3" role="alert">{{ logProblem }}</p>

    <!-- Stays under the header, however far down the list is. -->
    <div class="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-10 -mx-1 mb-1 space-y-2 bg-page px-1 py-2">
      <div class="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Which days">
        <label v-for="all in [false, true]" :key="String(all)" class="choice range-choice press relative flex min-h-12 items-center justify-center rounded-full px-2 text-center font-semibold">
          <input class="sr-only" type="radio" name="scope" :checked="isAllTime === all" @change="show(all)" />
          {{ all ? 'All time' : 'Current program' }}
        </label>
      </div>
      <!-- One line until asked for, so that it hides little of the list. -->
      <template v-if="isAllTime">
        <button class="press flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-card px-4 text-sm font-semibold" :aria-expanded="isFilterOpen" @click="isFilterOpen = !isFilterOpen">
          {{ shownPeriod }}
          <svg class="size-4 fill-none stroke-current stroke-[2.6]" :class="{ 'rotate-180': isFilterOpen }" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7" /></svg>
        </button>
        <div v-if="isFilterOpen" class="max-h-[45vh] space-y-2 overflow-y-auto">
          <div class="flex flex-wrap gap-2" role="group" aria-label="Year">
            <button v-for="of in ['', ...years]" :key="of" class="press min-h-11 rounded-full px-4 text-sm font-semibold" :class="of === year ? 'bg-ink text-page' : 'bg-card'" :aria-pressed="of === year" @click="pick(of, !!of)">
              {{ of || 'Everything' }}
            </button>
          </div>
          <div v-if="year" class="grid grid-cols-4 gap-1.5" role="group" aria-label="Month">
            <button v-for="of in months" :key="of" class="press min-h-11 rounded-2xl text-sm font-semibold" :class="of === period ? 'bg-ink text-page' : 'bg-card'" :aria-pressed="of === period" @click="pick(of === period ? year : of, false)">
              {{ monthName(of) }}
            </button>
          </div>
        </div>
      </template>
    </div>

    <p v-if="!isAllTime && span.last < today" class="panel mb-3">This program has finished. Set up the next one under More, Program setup.</p>
    <!-- Always in order. -->
    <ol ref="list" class="flex flex-wrap gap-2">
      <li
        v-for="day in days"
        :key="day.date"
        class="tile flex"
        :class="[sizeOf(day), { 'is-empty': !day.main }]"
        :aria-current="day.date === today ? 'date' : undefined"
      >
        <button
          class="press relative flex w-full flex-col justify-between gap-2 overflow-hidden rounded-[1.25rem] p-3 text-left"
          :class="[
            day.main ? `poster type-${day.main.type}` : 'bg-card',
            { 'is-gold': 'competition' in day, 'is-missed': isMissed(day), 'outline-4 outline-offset-[-4px] outline-ink': day.date === today && !day.main },
          ]"
          :aria-label="describeDay(day)"
          @click="choose(day)"
        >
          <MixPattern v-if="day.types.length > 1" :types="day.types" />
          <TypePattern v-else-if="day.main" :type="day.main.type" />
          <GoldStars v-if="'competition' in day" />
          <span class="relative flex w-full justify-between gap-1 text-[0.8125rem] leading-tight font-semibold">
            <span :class="{ 'is-today': day.date === today && day.main }">{{ day.date === today ? 'Today' : dateOf(day.date) }}</span>
            <!-- A dotted circle for the minimum, a solid one for the session. -->
            <span class="-mb-1 flex shrink-0 flex-col gap-0.5">
              <BestMark v-if="bestDays.has(day.date)" />
              <DoneTick v-if="minimumDone(day) || programDone(day)" class="size-5 shrink-0" :full="programDone(day)" />
            </span>
          </span>
          <span v-if="day.main" class="relative flex flex-wrap items-end gap-1.5">
            <span class="title min-w-0 font-display leading-none">{{ day.main.label }}</span>
            <span v-for="extra in day.extras" :key="extra.label" class="extra" :class="`type-${extra.type}`">+ {{ extra.label }}</span>
          </span>
          <span v-else class="relative text-xs text-muted">{{ day.date < today ? 'Nothing' : 'No plan' }}</span>
        </button>
      </li>
    </ol>
  </section>
</template>
