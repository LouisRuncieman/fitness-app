<script lang="ts">
import { ref } from 'vue'

/** A month ("2027-01") or a whole year ("2027"). Kept until the app is closed, so Back finds it as it was. */
const picked = ref<string>()
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { byDate, type LogEntry } from '../log/log'
import { schedule } from '../program/current'
import { formatDate } from '../program/program'
import { streaks, trainedDays } from '../progress/days'
import settings from '../settings.json'
import { dayActivity } from '../watch/activity'
import { trainedMonth } from '../watch/trained'

/** Every day since the first, by the month or the year. */
const props = defineProps<{ entries: LogEntry[]; today: string }>()
const emit = defineEmits<{ open: [date: string] }>()

const first = computed(() => schedule.value[0]?.date ?? props.today)
const chosen = computed(() => picked.value ?? props.today.slice(0, 7))
const isYear = computed(() => chosen.value.length === 4)
const year = computed(() => Number(chosen.value.slice(0, 4)))
const start = computed(() => monthOf(props.today.slice(0, 7)).start)
const firstMonth = computed(() => start.value.slice(0, 7))
const thisMonth = computed(() => props.today.slice(0, 7))
const streak = computed(() => streaks(trainedDays(props.entries, schedule.value, props.today, settings.minimumMinutes)))

const logged = computed(() => byDate(props.entries))
const plans = computed(() => new Map(schedule.value.map((plan) => [plan.date, plan])))

/** The month, and for each day with something in it the colour of what was done. */
function monthOf(month: string) {
  const found = trainedMonth(props.entries, first.value, props.today, month, settings.minimumMinutes)
  const days = found.days.map((day) => {
    const isLogged = day.state === 'done' || day.state === 'part'
    const type = isLogged ? (dayActivity(plans.value.get(day.date), logged.value.get(day.date) ?? [], true).main?.type ?? 'conditioning') : undefined
    const colour = type && (day.state === 'done' ? { background: `var(--${type})`, color: 'var(--on-type)' } : { border: `2px solid var(--${type})` })
    return { ...day, colour }
  })
  return { ...found, days }
}

const nameOf = (of: string, style: 'short' | 'long') => new Date(`${of}-01T12:00:00`).toLocaleDateString('en-GB', { month: style })
const months = computed(() => Array.from({ length: 12 }, (_, index) => `${year.value}-${String(index + 1).padStart(2, '0')}`))
const isOutOfRange = (of: string) => of < firstMonth.value || of > thisMonth.value
const shown = computed(() => (isYear.value ? undefined : monthOf(chosen.value)))
const wholeYear = computed(() => (isYear.value ? months.value.filter((of) => of >= firstMonth.value).map((of) => ({ month: of, ...monthOf(of) })) : []))
const sum = computed(() => ({
  done: wholeYear.value.reduce((total, month) => total + month.done, 0),
  total: wholeYear.value.reduce((total, month) => total + month.total, 0),
}))

/** The same month of another year, or the nearest there is. A whole year stays whole. */
function turn(years: number) {
  const next = String(year.value + years)
  if (isYear.value) return void (picked.value = next)
  const moved = `${next}${chosen.value.slice(4)}`
  picked.value = moved < firstMonth.value ? firstMonth.value : moved > thisMonth.value ? thisMonth.value : moved
}
const LABELS = { done: 'minimum done', part: 'started, minimum not reached', none: 'nothing logged', later: 'to come', outside: '' }
const days = (count: number) => (count === 1 ? 'day' : 'days')
</script>

<template>
  <section class="space-y-3">
    <h1 class="sr-only">Days trained</h1>
    <div class="panel">
      <p><span class="font-display text-4xl">{{ streak.current }}</span> {{ days(streak.current) }} in a row, best {{ streak.best }}</p>
    </div>

    <div class="panel">
      <div class="flex items-center justify-between">
        <button class="clock-step press" aria-label="Year before" :disabled="String(year) <= firstMonth.slice(0, 4)" @click="turn(-1)">‹</button>
        <button class="press min-h-12 rounded-full px-6 font-display text-xl" :class="isYear ? 'bg-ink text-page' : 'bg-page'" :aria-pressed="isYear" :aria-label="`All of ${year}`" @click="picked = String(year)">{{ year }}</button>
        <button class="clock-step press" aria-label="Year after" :disabled="String(year) >= thisMonth.slice(0, 4)" @click="turn(1)">›</button>
      </div>
      <div class="mt-3 grid grid-cols-4 gap-1.5" role="group" aria-label="Month">
        <button v-for="of in months" :key="of" class="press min-h-12 rounded-2xl text-sm font-semibold disabled:opacity-35" :class="of === chosen ? 'bg-ink text-page' : 'bg-page'" :aria-pressed="of === chosen" :disabled="isOutOfRange(of)" @click="picked = of">
          {{ nameOf(of, 'short') }}
        </button>
      </div>
    </div>

    <div v-if="shown" class="panel">
      <h2 class="font-display text-xl">{{ nameOf(chosen, 'long') }} {{ year }}</h2>
      <p class="mt-1"><span class="font-display text-4xl">{{ shown.done }}</span> of {{ shown.total }} {{ days(shown.total) }}</p>
      <div class="mt-3 grid grid-cols-7 text-center text-[min(0.875rem,4.5vw)] text-muted" aria-hidden="true">
        <span v-for="(letter, index) in 'MTWTFSS'" :key="index">{{ letter }}</span>
      </div>
      <ol class="grid grid-cols-7">
        <li v-for="day in shown.days" :key="day.date">
          <button
            v-if="day.state !== 'outside'"
            class="press grid min-h-12 w-full place-items-center px-0"
            :aria-label="`Open ${formatDate(day.date)}: ${LABELS[day.state]}`"
            :aria-current="day.date === today ? 'date' : undefined"
            @click="emit('open', day.date)"
          >
            <!-- The date stays, with the tick under it. -->
            <span class="day-dot leading-none" :class="[`is-${day.state}`, { 'is-today': day.date === today }]" :style="day.colour">
              <span>{{ Number(day.date.slice(8)) }}</span>
              <svg v-if="day.state === 'done'" class="-mt-1 w-2/5 fill-none stroke-current stroke-[4]" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 6" /></svg>
            </span>
          </button>
        </li>
      </ol>
    </div>

    <div v-else class="panel">
      <h2 class="font-display text-xl">All of {{ year }}</h2>
      <p class="mt-1"><span class="font-display text-4xl">{{ sum.done }}</span> of {{ sum.total }} {{ days(sum.total) }}</p>
      <ul class="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
        <li v-for="month in wholeYear" :key="month.month">
          <!-- The whole month is the button, as its days are too small to tap. -->
          <button class="press block w-full text-left" :disabled="isOutOfRange(month.month)" :aria-label="`${nameOf(month.month, 'long')} ${year}: ${month.done} of ${month.total} ${days(month.total)}`" @click="picked = month.month">
            <span class="block font-semibold">{{ nameOf(month.month, 'short') }} <span class="text-sm text-muted">{{ month.done }}/{{ month.total }}</span></span>
            <span class="mt-1 grid grid-cols-7 gap-px" aria-hidden="true">
              <span v-for="day in month.days" :key="day.date" class="grid aspect-square place-items-center rounded-full text-[min(0.625rem,2.6vw)] font-semibold leading-none" :class="{ 'text-muted': !day.colour, 'outline-2 outline-ink': day.date === today }" :style="day.colour">
                {{ day.state === 'outside' ? '' : Number(day.date.slice(8)) }}
              </span>
            </span>
          </button>
        </li>
      </ul>
    </div>
  </section>
</template>
