<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { describe } from '../describe'
import { getRecoveryAccess, NIGHT_DATA, syncRecovery, type RecoveryAccess, type RecoveryResult } from '../recovery/sync'
import settings from '../settings.json'
import { requestHealthAccess } from '../watch/access'
import { getAccess, openHealthSettings, syncWorkouts, type SyncResult, type WatchAccess } from '../watch/watch'

// This also does the reading, so keep it mounted even while its screen is hidden.
const emit = defineEmits<{ logged: [] }>()

const watchName = settings.watch.name
const access = ref<WatchAccess>()
const nightAccess = ref<RecoveryAccess>([])
const workouts = ref<SyncResult>()
const nights = ref<RecoveryResult>()
/** What the last refresh found, once asked for. */
const checked = ref('')
const refused = ref(false)
const busy = ref(false)
const errors = ref<string[]>([])

const hasWorkouts = computed(() => access.value === 'full' || access.value === 'partial')
const isAllowed = (type: (typeof NIGHT_DATA)[number]) => nightAccess.value.includes(type)
const isOn = computed(() => hasWorkouts.value || isAllowed('sleep'))
const isWhole = computed(() => access.value === 'full' && NIGHT_DATA.every(isAllowed))

/** One failing should not keep the others from being read. */
async function attempt(what: string, action: () => Promise<void>) {
  try {
    await action()
  } catch (cause) {
    errors.value.push(`${what} ${describe(cause)}`)
  }
}

/** The number of things added, or undefined if it was already busy. */
async function run(before?: () => Promise<void>): Promise<number | undefined> {
  if (busy.value) return undefined
  busy.value = true
  errors.value = []
  checked.value = ''
  let added = 0
  if (before) await attempt('Health Connect did not open.', before)
  await attempt('Workouts could not be read.', async () => {
    access.value = await getAccess()
    if (access.value !== 'full' && access.value !== 'partial') return
    workouts.value = await syncWorkouts(access.value)
    added += workouts.value.added
  })
  await attempt('Sleep could not be read.', async () => {
    const granted = await getRecoveryAccess()
    nightAccess.value = granted === 'unsupported' ? [] : granted
    if (!isAllowed('sleep')) return
    nights.value = await syncRecovery(nightAccess.value)
    added += nights.value.added
    if (nights.value.problem) errors.value.push(`Not everything could be read. ${nights.value.problem}`)
  })
  if (added > 0) emit('logged')
  busy.value = false
  return added
}

async function connect() {
  await run(requestHealthAccess)
  refused.value = !isWhole.value
}

async function refreshNow() {
  const added = await run()
  if (added === undefined || errors.value.length > 0) return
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
    { label: 'Sleep', text: count(isAllowed('sleep'), nights.value?.nights, 'night') },
    { label: 'Heart rate while asleep', text: count(isAllowed('heartRate'), nights.value?.pulse, 'night') },
    { label: 'Resting heart rate', text: count(isAllowed('restingHeartRate'), nights.value?.resting, 'night') },
    { label: 'Heart rate variability', text: count(isAllowed('heartRateVariability'), nights.value?.hrv, 'night') },
  ]
})
const isMissing = computed(() => (hasWorkouts.value && workouts.value?.found === 0) || (isAllowed('sleep') && nights.value?.nights === 0))
</script>

<template>
  <section class="panel space-y-3">
    <h2 class="font-display text-xl">Health Connect</h2>
    <p v-if="access === 'unsupported'">Health Connect is not available here, so workouts and sleep cannot be read.</p>
    <template v-else-if="access">
      <template v-if="!isOn">
        <p>Your workouts, sleep and heart rate, read from Health Connect on this phone. {{ watchName }} puts them there. Nothing leaves the phone.</p>
        <button class="button" :disabled="busy" @click="connect">Connect</button>
      </template>
      <template v-else>
        <p>Read each time you open the app. Found from {{ watchName }} in the last {{ settings.watch.daysToCheck }} days:</p>
        <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
          <template v-for="{ label, text } in rows" :key="label">
            <dt>{{ label }}</dt>
            <dd class="text-right font-semibold">{{ text }}</dd>
          </template>
        </dl>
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
  </section>
</template>
