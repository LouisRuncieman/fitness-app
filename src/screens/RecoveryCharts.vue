<script setup lang="ts">
import { computed } from 'vue'
import { addDays, axisDate, formatDate } from '../program/program'
import { mean, weeksFrom } from '../progress/days'
import { compared, hoursText, pulseSource, recoveryOn, usualBefore, wholeNights, type Nights, type Reading } from '../recovery/usual'
import settings from '../settings.json'
import RankBars from './RankBars.vue'
import TrendChart, { weekLabel, type Point } from './TrendChart.vue'

const props = defineProps<{ nights: Nights; from: string; today: string }>()

const nights = computed(() => wholeNights(props.nights))
// Before the first night there was nothing to read, which is not the same as no sleep.
const from = computed(() => [props.from, [...props.nights.keys()].sort()[0] ?? ''].sort().at(-1)!)
const dates = computed(() => {
  const list: string[] = []
  for (let date = from.value; date <= props.today; date = addDays(date, 1)) list.push(date)
  return list
})
const shown = computed(() => dates.value.flatMap((date) => nights.value.get(date) ?? []))
const ends = computed((): [string, string] => [axisDate(from.value, props.today), 'Today'])

const lastNight = computed(() => recoveryOn(props.nights, props.today))
/** After the number, if there is something to compare it with. */
const next = (words: string) => (words ? `, ${words}` : '')
const lines = computed(() => {
  if (!lastNight.value) return []
  const { asleep, pulse, hrv } = lastNight.value
  return [
    `${hoursText(asleep.value)} of sleep${next(compared(asleep, 'less', 'more'))}`,
    ...(pulse ? [`Resting heart rate ${Math.round(pulse.value)} bpm${next(compared(pulse, 'lower', 'higher'))}`] : []),
    ...(hrv ? [`Heart rate variability ${Math.round(hrv.value)} ms${next(compared(hrv, 'lower', 'higher'))}`] : []),
  ]
})
const verdict = computed(() => {
  if (lastNight.value?.isShort) return 'A very short night, or only a nap. It is left out of what is usual for you.'
  const signs = lastNight.value?.signs
  if (signs === undefined) return `After ${settings.recovery.leastNights} nights this also tells what is usual for you.`
  if (signs === 0) return 'Nothing here says to hold back today.'
  if (signs === 1) return 'One sign of tiredness. One night says little, so go by how you feel.'
  return 'More than one sign of tiredness. Still train, but an easier day would be wise.'
})

const isDaily = computed(() => dates.value.length <= 28)
const sleep = computed((): Point[] => {
  const point = (label: string, minutes: number | undefined): Point => ({ label, value: minutes === undefined ? undefined : minutes / 60, text: minutes === undefined ? '' : hoursText(minutes) })
  if (isDaily.value) return dates.value.map((date) => point(formatDate(date, props.today), props.nights.get(date)?.asleep))
  return weeksFrom(from.value, props.today).map((week) =>
    point(weekLabel(week, props.today), mean(dates.value.filter((date) => date >= week.from && date <= week.to).flatMap((date) => nights.value.get(date)?.asleep ?? []))),
  )
})
const average = computed(() => mean(shown.value.map(({ asleep }) => asleep)) ?? 0)
const goal = settings.recovery.sleepHours

const stages = computed(() => {
  const staged = shown.value.filter(({ deep, rem }) => deep !== undefined && rem !== undefined)
  const total = staged.reduce((sum, { asleep }) => sum + asleep, 0)
  if (total === 0) return []
  const deep = staged.reduce((sum, night) => sum + night.deep!, 0)
  const rem = staged.reduce((sum, night) => sum + night.rem!, 0)
  return [['Deep', deep], ['REM', rem], ['Light', Math.max(0, total - deep - rem)]].map(([label, minutes]) => ({
    label: String(label),
    text: `${hoursText(Number(minutes) / staged.length)} · ${Math.round((Number(minutes) / total) * 100)}%`,
    share: Number(minutes) / total,
  }))
})

const source = computed(() => pulseSource(nights.value))
const trend = (measure: 'pulse' | 'hrv', unit: string) =>
  dates.value.map((date): Point => {
    const value = nights.value.get(date)?.[measure === 'pulse' ? source.value : measure]
    const range = value === undefined ? undefined : usualBefore(nights.value, date, measure, source.value)
    return { label: formatDate(date, props.today), value, text: value === undefined ? '' : `${Math.round(value)} ${unit}`, ...(range && { range }) }
  })
const pulse = computed(() => trend('pulse', 'bpm'))
const hrv = computed(() => trend('hrv', 'ms'))
const has = (points: Point[]) => points.some(({ value }) => value !== undefined)
const hasBand = (points: Point[]) => points.filter(({ range }) => range).length > 1
const whole = (value: number) => String(Math.round(value * 10) / 10)
const sayHours = (value: number) => hoursText(value * 60)
const bpm = (value: number) => `${Math.round(value)} bpm`
const ms = (value: number) => `${Math.round(value)} ms`
</script>

<template>
  <p v-if="shown.length === 0 && !lastNight" class="panel">No sleep in this time. You can check where it comes from in Settings.</p>
  <div v-else class="panel space-y-6">
    <div v-if="lastNight">
      <h3 class="font-semibold">Last night</h3>
      <ul class="mt-1">
        <li v-for="line in lines" :key="line">{{ line }}</li>
      </ul>
      <p class="mt-2 font-semibold">{{ verdict }}</p>
    </div>
    <TrendChart data-graph="sleep" :title="isDaily ? 'Sleep each night' : 'Sleep, average night of each week'" kind="bars" :points="sleep" :ends="ends" :goal="{ value: goal, label: `Goal ${goal} h` }" :format="whole" :say="sayHours" :average="shown.length > 0 ? average / 60 : undefined">
      <p class="mt-2 text-sm text-muted"><template v-if="shown.length > 0">The average is without very short nights. </template>Adults are advised {{ goal }} hours or more, which is not always up to you.</p>
    </TrendChart>
    <div v-if="stages.length > 0" class="space-y-3">
      <h3 class="font-semibold">An average night</h3>
      <RankBars :rows="stages" />
    </div>
    <TrendChart v-if="has(pulse)" title="Resting heart rate" kind="line" :points="pulse" :ends="ends" :format="whole" :say="bpm">
      <p class="mt-2 text-sm text-muted">
        {{ source === 'pulse' ? 'The calmest half hour of each night.' : `As ${settings.watch.name} measures it.` }}
        <template v-if="hasBand(pulse)">The grey band is usual for you.</template>
        Lower over months means fitter; a jump up can mean tired, ill, stressed or a late drink.
      </p>
    </TrendChart>
    <TrendChart v-if="has(hrv)" title="Heart rate variability" kind="line" :points="hrv" :ends="ends" :format="whole" :say="ms">
      <p class="mt-2 text-sm text-muted">Differences between heartbeats. Look at the trend, not at one night.<template v-if="hasBand(hrv)"> Below the grey band, which is usual for you, for days in a row can mean that you need rest.</template></p>
    </TrendChart>
  </div>
</template>
