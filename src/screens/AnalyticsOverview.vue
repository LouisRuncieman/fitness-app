<script setup lang="ts">
import { computed } from 'vue'
import type { LogContents } from '../log/log'
import type { Category } from '../navigation'
import { schedule } from '../program/current'
import { addDays, formatDate, type TrainingType } from '../program/program'
import { loads, loadStatus, mean, minutesIn, minutesText, settled, weekOf, weeksFrom, type TrainedDay } from '../progress/days'
import { liftNames, liftsIn, maxByDay } from '../progress/lifts'
import { recordsIn } from '../progress/records'
import { runDaysIn, runsIn, summaryOf } from '../progress/runs'
import { hoursText, recoveryOn, wholeNights } from '../recovery/usual'
import { formatDuration } from '../watch/workout'
import TypePattern from './TypePattern.vue'

/** One card for each kind of numbers, with the few that matter most. Each opens its own page. */
const props = defineProps<{ log: LogContents; all: TrainedDay[]; today: string }>()
const emit = defineEmits<{ show: [page: Category] }>()

/** The same for every card, so the bars can be compared. */
const WEEKS = 8
const weeks = computed(() => weeksFrom(addDays(weekOf(props.today), (1 - WEEKS) * 7), props.today))
const since = computed(() => addDays(props.today, -27))
const bars = <T extends { date: string }>(list: T[], amount: (items: T[]) => number) => {
  const values = weeks.value.map(({ from, to }) => amount(list.filter(({ date }) => date >= from && date <= to)))
  const most = Math.max(...values)
  return most > 0 ? values.map((value) => value / most) : []
}
const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0)

interface Card {
  page: Category
  title: string
  value: string
  lines: string[]
  /** For each week, from 0 to 1, and what they are. */
  bars: number[]
  barsLabel?: string
  type?: TrainingType
}

const training = computed((): Card => {
  const status = loadStatus(loads(settled(props.all, props.today)))
  const text = { more: 'More load than usual', less: 'Less load than usual', usual: 'Usual load' }
  return {
    page: 'training',
    title: 'Training',
    value: minutesText(minutesIn(props.all.filter(({ date }) => date >= weekOf(props.today)))),
    lines: ['this week', ...(status ? [text[status]] : [])],
    bars: bars(props.all, minutesIn),
    barsLabel: 'Minutes',
  }
})
const running = computed((): Card => {
  const runs = runsIn(props.log.entries, runDaysIn(schedule.value)).filter(({ date }) => date <= props.today)
  const lately = summaryOf(runs.filter(({ date }) => date >= since.value))
  return {
    page: 'running',
    title: 'Running',
    value: lately ? `${lately.km.toFixed(1)} km` : '–',
    lines: lately ? ['last 4 weeks', `${formatDuration(lately.pace)}/km${lately.heartRate ? `, ${Math.round(lately.heartRate)} bpm` : ''} on average`] : ['No runs in the last 4 weeks'],
    bars: bars(runs, (list) => total(list.map(({ km }) => km))),
    barsLabel: 'Distance',
    type: 'running',
  }
})
const strength = computed((): Card => {
  const lifts = liftsIn(props.log.entries).filter(({ date }) => date <= props.today)
  const lately = lifts.filter(({ date }) => date >= since.value)
  const top = liftNames(lately.filter(({ max }) => max))[0]
  const best = top && maxByDay(lately.filter(({ key }) => key === top.key)).sort((a, b) => b.max! - a.max!)[0]
  return {
    page: 'strength',
    title: 'Strength',
    value: best ? `${Math.round(best.max!)} kg` : '–',
    lines: best ? [`${top!.name}, estimated max`, `${total(lately.map(({ sets }) => sets))} sets in 4 weeks`] : ['No weights in the last 4 weeks'],
    bars: bars(lifts, (list) => total(list.map(({ sets }) => sets))),
    barsLabel: 'Sets',
    type: 'powerlifting',
  }
})
const recovery = computed((): Card => {
  const nights = [...wholeNights(props.log.nights)].filter(([date]) => date <= props.today)
  const lately = mean(nights.filter(([date]) => date > addDays(props.today, -7)).map(([, { asleep }]) => asleep))
  const pulse = recoveryOn(props.log.nights, props.today)?.pulse
  return {
    page: 'recovery',
    title: 'Recovery',
    value: lately === undefined ? '–' : hoursText(lately),
    lines: lately === undefined ? ['No sleep in the last week'] : ['of sleep a night, last 7 days', ...(pulse ? [`Resting heart rate ${Math.round(pulse.value)} bpm`] : [])],
    bars: bars(nights.map(([date, { asleep }]) => ({ date, asleep })), (list) => mean(list.map(({ asleep }) => asleep)) ?? 0),
    barsLabel: 'Sleep',
  }
})
/** The latest one says more than the biggest. */
const records = computed((): Card => {
  const { lifts, runs } = recordsIn(props.log.entries, props.all, runDaysIn(schedule.value))
  const latest = [...runs, ...lifts].filter(({ date }) => date).sort((a, b) => b.date!.localeCompare(a.date!))[0]
  return {
    page: 'records',
    title: 'Personal bests',
    value: latest?.text ?? '–',
    lines: latest ? [`${latest.label}, ${formatDate(latest.date!)}`] : ['Your longest days and streaks'],
    bars: [],
  }
})
const cards = computed(() => [training.value, running.value, strength.value, recovery.value, records.value])
</script>

<template>
  <div class="space-y-3">
    <button
      v-for="card in cards"
      :key="card.page"
      class="press relative block w-full overflow-hidden text-left"
      :class="[card.type ? `poster rounded-[1.75rem] type-${card.type}` : 'panel', { 'inverse text-ink': card.page === 'training' }, card.type && 'px-5 py-4']"
      @click="emit('show', card.page)"
    >
      <TypePattern v-if="card.type" :type="card.type" />
      <span class="relative flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <span class="min-w-0 flex-1 basis-40">
          <span class="block text-sm font-semibold">{{ card.title }}</span>
          <span class="mt-1 block font-display text-3xl leading-tight">{{ card.value }}</span>
          <span v-for="line in card.lines" :key="line" class="block text-sm">{{ line }}</span>
        </span>
        <span v-if="card.bars.length > 0" class="shrink-0">
          <span class="flex h-14 w-28 items-end gap-1" aria-hidden="true">
            <span v-for="(share, index) in card.bars" :key="index" class="min-h-0.5 flex-1 rounded-t-sm" :class="card.type ? 'bg-current' : 'bg-accent'" :style="{ height: `${share * 100}%` }" />
          </span>
          <span class="mt-1 block text-xs">{{ card.barsLabel }}, {{ WEEKS }} weeks</span>
        </span>
      </span>
    </button>
  </div>
</template>
