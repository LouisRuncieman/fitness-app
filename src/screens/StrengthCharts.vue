<script lang="ts">
import { ref } from 'vue'

/** The lift last looked at, kept until the app is closed. */
const chosen = ref('')
</script>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import type { LogEntry } from '../log/log'
import { liftBests, USUAL } from '../profile/bests'
import { loadProfile, profile } from '../profile/profile'
import { axisDate, pointDate } from '../program/program'
import { placeOf } from '../progress/days'
import { liftNames, liftsIn, maxByDay } from '../progress/lifts'
import TrendChart, { barsFrom, type Point } from './TrendChart.vue'

const props = defineProps<{ entries: LogEntry[]; from: string; today: string }>()

onMounted(loadProfile)

const lifts = computed(() => liftsIn(props.entries).filter(({ date }) => date >= props.from && date <= props.today))
/** Only what an estimate can be made for, and no more than fits. */
const names = computed(() => liftNames(lifts.value.filter(({ max }) => max)).slice(0, 8))
const key = computed(() => (names.value.some((lift) => lift.key === chosen.value) ? chosen.value : names.value[0]?.key))

const kg = (value: number) => `${Math.round(value * 10) / 10} kg`
const whole = (value: number) => String(Math.round(value * 10) / 10)

const points = computed(() =>
  maxByDay(lifts.value.filter((lift) => lift.key === key.value)).map(
    (lift): Point => ({ label: `${kg(lift.weight)} × ${lift.reps}, ${pointDate(lift.date, props.today)}`, value: lift.max, text: `${Math.round(lift.max!)} kg`, at: placeOf(lift.date, props.from, props.today) }),
  ),
)
const best = computed(() => {
  const usual = USUAL.find(({ keys }) => keys.test(key.value ?? ''))
  const value = liftBests(props.entries, profile.value).find((lift) => (usual ? lift.field === usual.field : lift.key === key.value))?.best?.value
  return value ? { value, label: `Your best ${value}` } : undefined
})

const bars = computed(() => barsFrom(props.from, props.today))
const totals = (amount: (lift: (typeof lifts.value)[number]) => number, unit: string) =>
  bars.value.spans.map((span): Point => {
    const total = lifts.value.filter(({ date }) => date >= span.from && date <= span.to).reduce((sum, lift) => sum + amount(lift), 0)
    return { label: span.label, value: total, text: `${Math.round(total).toLocaleString('en-GB')} ${unit}`, partial: span.partial }
  })
const saySets = (value: number) => `${Math.round(value)} sets`
const sayKg = (value: number) => `${Math.round(value).toLocaleString('en-GB')} kg`
const sets = computed(() => totals((lift) => lift.sets, 'sets'))
const volume = computed(() => totals((lift) => lift.volume, 'kg'))
const ends = computed((): [string, string] => [axisDate(props.from, props.today), 'Today'])
</script>

<template>
  <p v-if="lifts.length === 0" class="panel">No lifts in this time. They show up here once you log exercises with a weight and reps.</p>
  <div v-else-if="names.length > 0" class="panel space-y-4">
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
  <div v-if="lifts.length > 0" class="panel space-y-6">
    <TrendChart :title="`Weighted sets each ${bars.each}`" kind="bars" :points="sets" :ends="ends" :format="whole" :say="saySets" />
    <TrendChart :title="`Weight moved each ${bars.each}`" kind="bars" :points="volume" :ends="ends" :format="(value) => (value >= 1000 ? `${value / 1000}t` : whole(value))" :say="sayKg" />
  </div>
</template>
