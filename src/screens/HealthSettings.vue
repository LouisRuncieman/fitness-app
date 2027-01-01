<script setup lang="ts">
import healthConnect from '../assets/health-connect.png'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { getMeasureAccess, MEASURE_DATA, ONLY_HEALTH, syncMeasures, type MeasureResult } from '../body/health'
import { MEASURE_KEYS, MEASURES } from '../body/measures'
import { describe } from '../describe'
import { getRecoveryAccess, NIGHT_DATA, syncRecovery, type RecoveryAccess, type RecoveryResult } from '../recovery/sync'
import { isConnected } from '../garmin/sync'
import settings from '../settings.json'
import { requestHealthAccess } from '../watch/access'
import { fromGarmin, setHealthConnected, sources, type Kind } from '../watch/sources'
import { canReadSteps, syncSteps, type StepsResult } from '../watch/steps'
import { getAccess, openHealthSettings, syncWorkouts, type SyncResult, type WatchAccess } from '../watch/watch'

// This also does the reading, so keep it mounted even while its screen is hidden.
const emit = defineEmits<{ logged: []; workouts: []; problem: [text: string]; connected: [isOn: boolean]; added: [kinds: Kind[]] }>()

const watchName = settings.watch.name
const access = ref<WatchAccess>()
const hasSteps = ref(false)
/** Undefined if they come from Garmin instead. */
const steps = ref<StepsResult>()
const measureAccess = ref<string[]>([])
const measures = ref<MeasureResult>()
const nightAccess = ref<RecoveryAccess>([])
const workouts = ref<SyncResult>()
const nights = ref<RecoveryResult>()
/** What the last refresh found, once asked for. */
const checked = ref('')
const refused = ref(false)
/** What is being read now. Apart, because a slow night should not hold back a new workout. */
const reading = ref(new Set<string>())
const busy = computed(() => reading.value.size > 0)
const errors = ref<string[]>([])

const hasWorkouts = computed(() => access.value === 'full' || access.value === 'partial')
const isAllowed = (type: (typeof NIGHT_DATA)[number]) => nightAccess.value.includes(type)
const isOn = computed(() => hasWorkouts.value || isAllowed('sleep'))
watch(isOn, (value) => emit('connected', value))
const isWhole = computed(() => access.value === 'full' && hasSteps.value && NIGHT_DATA.every(isAllowed) && MEASURE_DATA.every((type) => measureAccess.value.includes(type)))

/** One failing or taking long should not keep the others from being read. Gives the number of things added. */
async function attempt(problem: string, action: () => Promise<number>): Promise<number> {
  if (reading.value.has(problem)) return 0
  reading.value.add(problem)
  try {
    const added = await action()
    if (added > 0) emit('logged')
    return added
  } catch (cause) {
    errors.value.push(`${problem} ${describe(cause)}`)
    return 0
  } finally {
    reading.value.delete(problem)
  }
}
const ASKING = 'Health Connect did not open.'

/** That it worked before. Android can take the permission back by itself, and then nothing new would come in. */
const WAS_ON = 'healthConnectOn'
const isLost = ref(false)
async function report() {
  if (hasWorkouts.value) localStorage.setItem(WAS_ON, '1')
  // Steps or weight alone still count as a source, though the card asks for the rest.
  if (access.value) setHealthConnected(isOn.value || hasSteps.value || measureAccess.value.length > 0)
  const isCovered = sources.value.workouts === 'garmin' && (await isConnected().catch(() => false))
  isLost.value = access.value === 'none' && localStorage.getItem(WAS_ON) !== null && !isCovered
  emit('problem', isLost.value ? 'Health Connect no longer lets the app read your workouts. Tap to allow it again in Settings.' : errors.value.length > 0 ? 'Health Connect could not be read, so something may be missing. Tap to see why in Settings.' : '')
}

async function run(before?: () => Promise<void>): Promise<number> {
  // Coming back from Android's question also makes the app visible again.
  if (reading.value.has(ASKING)) return 0
  errors.value = []
  checked.value = ''
  if (before) await attempt(ASKING, async () => before().then(() => 0))
  const added = await Promise.all([
    attempt('Workouts could not be read.', async () => {
      access.value = await getAccess()
      if (access.value !== 'full' && access.value !== 'partial') return 0
      workouts.value = await syncWorkouts(access.value)
      if (workouts.value.added > 0) emit('workouts')
      return workouts.value.added
    }),
    attempt('Sleep could not be read.', async () => {
      const granted = await getRecoveryAccess()
      nightAccess.value = granted === 'unsupported' ? [] : granted
      if (!isAllowed('sleep')) return 0
      nights.value = await syncRecovery(nightAccess.value)
      if (nights.value.problem) errors.value.push(`Not everything could be read. ${nights.value.problem}`)
      return nights.value.added
    }),
    attempt('Steps could not be read.', async () => {
      hasSteps.value = await canReadSteps()
      steps.value = undefined
      if (!hasSteps.value || (fromGarmin('steps') && (await isConnected()))) return 0
      steps.value = await syncSteps()
      return steps.value.added
    }),
    attempt('Weight and the rest could not be read.', async () => {
      const granted = await getMeasureAccess()
      measureAccess.value = granted
      measures.value = undefined
      if (granted.length === 0) return 0
      const isGarmin = fromGarmin('body') && (await isConnected())
      measures.value = await syncMeasures(isGarmin ? granted.filter((type) => ONLY_HEALTH.includes(type)) : granted)
      if (measures.value.problem) errors.value.push(`Not everything could be read. ${measures.value.problem}`)
      return measures.value.added
    }),
  ])
  await report()
  return added.reduce((sum, count) => sum + count, 0)
}

function stopAsking() {
  localStorage.removeItem(WAS_ON)
  void report()
}

// Read again when more of it counts.
defineExpose({ run })

async function connect() {
  const wasOn = isOn.value || localStorage.getItem(WAS_ON) !== null
  await run(requestHealthAccess)
  // Only what it was allowed to read can be taken over.
  const has: [Kind, boolean][] = [['workouts', hasWorkouts.value], ['sleep', isAllowed('sleep')], ['body', measureAccess.value.length > 0], ['steps', hasSteps.value]]
  if (!wasOn && isOn.value) emit('added', has.filter(([, allowed]) => allowed).map(([kind]) => kind))
  refused.value = !isWhole.value
}

async function refreshNow() {
  const added = await run()
  if (errors.value.length > 0) return
  const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  checked.value = `Refreshed at ${time}: ${added === 0 ? 'nothing new' : `${added} added or updated`}.`
}

// The usual moment: the workout is over and the app is opened.
const onVisible = () => {
  if (document.visibilityState === 'visible') void run()
}
onMounted(() => {
  document.addEventListener('visibilitychange', onVisible)
  void run()
})
onUnmounted(() => document.removeEventListener('visibilitychange', onVisible))

const rows = computed(() => {
  const count = (allowed: boolean, found: number | undefined, unit: string) =>
    !allowed ? 'not allowed' : found === undefined ? '–' : found === 0 ? 'none' : `${found} ${unit}${found === 1 ? '' : 's'}`
  return [
    { label: 'Workouts', text: count(hasWorkouts.value, workouts.value?.found, 'workout') },
    { label: 'Steps', text: hasSteps.value && !steps.value ? '–' : count(hasSteps.value, steps.value?.found, 'day') },
    { label: 'Sleep', text: count(isAllowed('sleep'), nights.value?.nights, 'night') },
    { label: 'Heart rate while asleep', text: count(isAllowed('heartRate'), nights.value?.pulse, 'night') },
    { label: 'Resting heart rate', text: count(isAllowed('restingHeartRate'), nights.value?.resting, 'night') },
    { label: 'Heart rate variability', text: count(isAllowed('heartRateVariability'), nights.value?.hrv, 'night') },
    // The lower blood pressure belongs to the upper one.
    ...MEASURE_KEYS.filter((key) => key !== 'diastolic' && measures.value?.found[key]).map((key) => ({ label: MEASURES[key].name, text: count(true, measures.value!.found[key], 'day') })),
  ]
})
const isMissing = computed(() => (hasWorkouts.value && workouts.value?.found === 0) || (isAllowed('sleep') && nights.value?.nights === 0))
</script>

<template>
  <div class="space-y-3">
    <h3 class="flex items-center gap-2 font-semibold"><img class="brand-icon" :src="healthConnect" alt="" />Health Connect</h3>
    <p v-if="access === 'unsupported'">Health Connect is not available here, so workouts, sleep, steps and weight cannot be read.</p>
    <template v-else-if="access">
      <template v-if="!isOn">
        <p>Your workouts, sleep, heart rate, steps and weight, read from Health Connect on this phone. {{ watchName }} puts them there. Nothing leaves the phone.</p>
        <button class="button" :disabled="busy" @click="connect">Connect</button>
        <button v-if="isLost" class="button-quiet w-full" @click="stopAsking">Stop reminding me on Home</button>
      </template>
      <template v-else>
        <p>Connected, and read each time you open the app.</p>
        <details>
        <summary class="min-h-11 content-center text-sm font-semibold">Found in the last {{ settings.watch.daysToCheck }} days</summary>
        <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
          <template v-for="{ label, text } in rows" :key="label">
            <dt>{{ label }}</dt>
            <dd class="text-right font-semibold">{{ text }}</dd>
          </template>
        </dl>
        </details>
        <p v-if="isMissing" class="text-sm text-muted">
          Something missing? Check that {{ watchName }} shares it with Health Connect. It may only send what was recorded after that was turned on.
        </p>
        <p v-if="workouts?.found === 0 && workouts.otherApps.length > 0" class="log-text text-sm text-muted">Workouts were found from: {{ workouts.otherApps.join(', ') }}</p>
        <template v-if="!isWhole">
          <p>Not everything is allowed yet.</p>
          <button class="button-quiet w-full" :disabled="busy" @click="connect">Allow the rest</button>
        </template>
        <button class="button-quiet w-full" :disabled="busy" @click="refreshNow">{{ busy ? 'Refreshing…' : 'Refresh' }}</button>
        <p v-if="checked" class="text-sm text-muted" role="status">{{ checked }}</p>
      </template>
      <template v-if="refused && !isWhole">
        <p>If Android did not ask, allow it in Health Connect’s own settings.</p>
        <button class="button-quiet w-full" :disabled="busy" @click="run(openHealthSettings)">Open Health Connect</button>
      </template>
    </template>
    <p v-for="error in errors" :key="error" role="alert">{{ error }}</p>
  </div>
</template>
