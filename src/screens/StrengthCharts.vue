<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { LogEntry } from '../log/log'
import { loadProfile, parseKg, profile, type ProfileField } from '../profile/profile'
import { axisDate, pointDate } from '../program/program'
import { placeOf, weeksFrom } from '../progress/days'
import { liftNames, liftsIn, maxByDay } from '../progress/lifts'
import TrendChart, { isPartWeek, weekLabel, type Point } from './TrendChart.vue'

const props = defineProps<{ entries: LogEntry[]; from: string; today: string }>()

/** The lifts on the Profile page, by the names they may have in the log. */
const PROFILE: [RegExp, ProfileField][] = [
  [/^(back)?squat$/, 'squatKg'],
  [/^(barbell)?bench(pres)?$/, 'benchPressKg'],
  [/^(conventional|sumo)?deadlift$/, 'deadliftKg'],
  [/^(overheadpres|ohp|strictpres|militarypres)$/, 'overheadPressKg'],
]
onMounted(loadProfile)

const lifts = computed(() => liftsIn(props.entries).filter(({ date }) => date >= props.from && date <= props.today))
/** Only what an estimate can be made for, and no more than fits. */
const names = computed(() => liftNames(lifts.value.filter(({ max }) => max)).slice(0, 8))
const chosen = ref('')
const key = computed(() => (names.value.some((lift) => lift.key === chosen.value) ? chosen.value : names.value[0]?.key))

const kg = (value: number) => `${Math.round(value * 10) / 10} kg`
const whole = (value: number) => String(Math.round(value * 10) / 10)

const points = computed(() =>
  maxByDay(lifts.value.filter((lift) => lift.key === key.value)).map(
    (lift): Point => ({ label: `${kg(lift.weight)} × ${lift.reps}, ${pointDate(lift.date, props.today)}`, value: lift.max, text: `${Math.round(lift.max!)} kg`, at: placeOf(lift.date, props.from, props.today) }),
  ),
)
const best = computed(() => {
  const field = PROFILE.find(([pattern]) => pattern.test(key.value ?? ''))?.[1]
  const value = field && parseKg(profile.value[field])
  return value ? { value, label: `Your best ${value}` } : undefined
})

const weekly = (amount: (lift: (typeof lifts.value)[number]) => number, unit: string) =>
  weeksFrom(props.from, props.today).map((week): Point => {
    const total = lifts.value.filter(({ date }) => date >= week.from && date <= week.to).reduce((sum, lift) => sum + amount(lift), 0)
    return { label: weekLabel(week, props.today), value: total, text: `${Math.round(total).toLocaleString('en-GB')} ${unit}`, partial: isPartWeek(week) }
  })
const saySets = (value: number) => `${Math.round(value)} sets`
const sayKg = (value: number) => `${Math.round(value).toLocaleString('en-GB')} kg`
const sets = computed(() => weekly((lift) => lift.sets, 'sets'))
const volume = computed(() => weekly((lift) => lift.volume, 'kg'))
const ends = computed((): [string, string] => [axisDate(props.from, props.today), 'Today'])
</script>

<template>
  <p v-if="names.length === 0" class="panel">No lifts in this time. They show up here once you log exercises with a weight and reps.</p>
  <div v-else class="panel space-y-4">
    <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Lift">
      <label v-for="lift in names" :key="lift.key" class="choice day-choice press relative flex min-h-11 items-center rounded-full px-4 text-sm font-semibold wrap-anywhere">
        <input class="sr-only" type="radio" name="lift" :value="lift.key" :checked="lift.key === key" @change="chosen = lift.key" />
        {{ lift.name }}
      </label>
    </div>
    <TrendChart title="Estimated max" kind="line" summary="highest" :points="points" :ends="ends" :goal="best" :format="whole">
      <p class="mt-2 text-sm text-muted">What you could lift once, going by your sets and their RPE. Without an RPE, the set counts as all you had.</p>
    </TrendChart>
  </div>
  <div v-if="names.length > 0 && sets.length > 1" class="panel space-y-6">
    <TrendChart title="Weighted sets each week" kind="bars" :points="sets" :ends="ends" :format="whole" :say="saySets" />
    <TrendChart title="Weight moved each week" kind="bars" :points="volume" :ends="ends" :format="(value) => (value >= 1000 ? `${value / 1000}t` : whole(value))" :say="sayKg" />
  </div>
</template>
