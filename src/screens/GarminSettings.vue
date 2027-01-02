<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { Capacitor } from '@capacitor/core'
import { describe } from '../describe'
import { GarminError } from '../garmin/api'
import { askSoon, connect, disconnect, isConnected, olderYears, readAgain, readOlder, syncBody } from '../garmin/sync'
import { formatDate, localDate } from '../program/program'
import settings from '../settings.json'
import { chooseSource, type Kind, type Source } from '../watch/sources'
import DoubleTimes from './DoubleTimes.vue'

// This also does the reading, so keep it mounted even while its screen is hidden.
const emit = defineEmits<{ logged: []; problem: [text: string]; connected: [isOn: boolean]; added: [] }>()

const KEY_PAGE = 'https://connect.garmin.com/app/settings/personalApiToken'

/** Undefined until known. */
const isOn = ref<boolean>()
const isRefused = ref(false)
const isLeaving = ref(false)
const key = ref('')
const busy = ref(false)
const checked = ref('')
const errors = ref<string[]>([])
/** The earlier years, the one chosen to bring in, and what came of the last one. */
const years = ref<{ year: number; isImported: boolean }[]>([])
const chosen = ref<number>()
const isBringing = ref(false)
const brought = ref('')
/** The latest year that is not in yet is chosen, unless the choice still stands. */
async function lookUpYears() {
  years.value = isOn.value ? ((await olderYears()) ?? []) : []
  const open = years.value.filter(({ isImported }) => !isImported)
  if (!open.some(({ year }) => year === chosen.value)) chosen.value = open[0]?.year
}
watch(isOn, lookUpYears)
watch([isOn, isRefused], () => emit('connected', isOn.value === true && !isRefused.value))

/** Garmin no longer accepts the key. The app says so on Home too, because nothing new would come in. */
function refuse(value: boolean) {
  isRefused.value = value
  emit('problem', value ? 'Garmin no longer accepts your key. Tap to add a new one in Settings.' : '')
}

/** The first day that something could not be read, until all of it can be again. */
const FAILING = 'garminFailing'
const isFailing = ref(false)
/** Garmin is often back within the hour, so Home only hears of it the next day. */
function report(problems: string[]) {
  if (problems.length === 0) {
    localStorage.removeItem(FAILING)
    isFailing.value = false
    return
  }
  const today = localDate(new Date())
  const since = localStorage.getItem(FAILING) ?? today
  localStorage.setItem(FAILING, since)
  isFailing.value = since < today
  if (isFailing.value) emit('problem', `Some of Garmin’s data could not be read since ${formatDate(since)}. Tap to see why in Settings.`)
}
/** Until it works again. */
function stopReminding() {
  localStorage.setItem(FAILING, '9999-12-31')
  isFailing.value = false
  emit('problem', '')
}

async function run(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  errors.value = []
  checked.value = ''
  try {
    await action()
  } catch (cause) {
    errors.value = [describe(cause)]
    if (isOn.value && cause instanceof GarminError && cause.refusal === 'key') refuse(true)
    else if (isOn.value && !(cause instanceof GarminError && cause.refusal === 'offline')) report(errors.value)
  } finally {
    busy.value = false
  }
}

async function read(isAsked: boolean) {
  const result = await syncBody(isAsked)
  if (!result) return
  refuse(false)
  errors.value = result.problems
  if (!result.isOffline) report(result.problems)
  if (result.added > 0) emit('logged')
  if (!isAsked || result.problems.length > 0) return
  const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  checked.value = `Refreshed at ${time}: ${result.added === 0 ? 'nothing new' : `${result.added} added or updated`}.`
}

const bring = () =>
  run(async () => {
    const asked = chosen.value!
    brought.value = ''
    isBringing.value = true
    try {
      const result = await readOlder(asked)
      errors.value = result.problems
      if (result.added > 0) emit('logged')
      await lookUpYears()
      const isIn = years.value.some(({ year, isImported }) => year === asked && isImported)
      const count = result.added === 0 ? 'nothing new' : `${result.added} added or updated`
      brought.value =
        result.problems.length === 0
          ? `${asked}: ${count}.`
          : isIn
            ? `${asked}: ${count}, but Garmin would not give all of it.`
            : `Not all of ${asked} could be read. Bring it in again to get the rest.`
    } finally {
      isBringing.value = false
    }
  })

const add = () =>
  run(async () => {
    // Not marked as refused, because the error next to the field already says so.
    const wasOn = isOn.value
    // A new key for the same account leaves the choices as they are.
    const isNew = !wasOn && !isRefused.value
    isOn.value = false
    try {
      await connect(key.value)
    } catch (cause) {
      isOn.value = wasOn
      errors.value = [describe(cause)]
      return
    }
    key.value = ''
    isOn.value = true
    refuse(false)
    report([])
    if (isNew) {
      // Before reading, so that what is chosen for it now is read.
      emit('added')
      await readAgain()
    }
    await read(true)
  })

const choose = (kind: Kind, source: Source) =>
  run(async () => {
    chooseSource(kind, source)
    if (source !== 'garmin') return
    await readAgain()
    await lookUpYears()
    await read(true)
  })

const leave = () =>
  run(async () => {
    await disconnect()
    isOn.value = false
    isLeaving.value = false
    refuse(false)
    report([])
  })

const refresh = () =>
  run(async () => {
    isOn.value ??= await isConnected()
    if (!isOn.value) return
    await read(false)
  })
/** Reads Garmin at once, for its own numbers of a workout that has just arrived another way. */
const catchUp = () => {
  askSoon()
  return refresh()
}
defineExpose({ choose, catchUp, busy })
const onVisible = () => {
  if (document.visibilityState === 'visible') void refresh()
}
onMounted(() => {
  if (!Capacitor.isNativePlatform()) return
  document.addEventListener('visibilitychange', onVisible)
  void refresh()
})
onUnmounted(() => document.removeEventListener('visibilitychange', onVisible))
</script>

<template>
  <div class="space-y-3">
    <h3 class="flex items-center gap-2 font-semibold">
      <svg class="brand-icon h-4" viewBox="0 0 16 16" aria-hidden="true"><path fill="#007cc3" d="M8 3.5 14 13H2z" /></svg>
      Garmin
    </h3>
    <template v-if="isOn && !isRefused">
      <p>Connected, and read when you open the app, at most every {{ settings.garmin.minutesBetween }} minutes.</p>
      <button class="button-quiet w-full" :disabled="busy" @click="run(() => read(true))">{{ busy && !isBringing ? 'Refreshing…' : 'Refresh' }}</button>
      <div v-if="years.length > 0" class="space-y-2">
        <label class="field-label">
          Older history from Garmin
          <select v-model="chosen" class="field" :disabled="busy || chosen === undefined">
            <option v-if="chosen === undefined" :value="undefined">All imported</option>
            <option v-for="{ year, isImported } in years" :key="year" :value="year" :disabled="isImported">{{ year }}{{ isImported ? ' · Imported' : '' }}</option>
          </select>
        </label>
        <button v-if="chosen !== undefined" class="button-quiet w-full" :disabled="busy" @click="bring">{{ isBringing ? `Getting ${chosen}…` : `Bring in ${chosen}` }}</button>
        <p v-if="isBringing || brought" class="text-sm text-muted" role="status">{{ isBringing ? 'This can take a few minutes. Keep the app open.' : brought }}</p>
      </div>
      <DoubleTimes />
      <button v-if="isFailing" class="button-quiet w-full" @click="stopReminding">Stop reminding me on Home</button>
      <button v-if="!isLeaving" class="button-quiet w-full" :disabled="busy" @click="isLeaving = true">Disconnect</button>
      <template v-else>
        <p>This deletes the key from this phone. The numbers stay in your log. To end the key itself, delete it on Garmin’s page.</p>
        <button class="button w-full" :disabled="busy" @click="leave">Delete the key</button>
        <button class="button-quiet w-full" :disabled="busy" @click="isLeaving = false">Keep it</button>
      </template>
      <p v-if="checked" class="text-sm text-muted" role="status">{{ checked }}</p>
    </template>
    <template v-else>
      <p v-if="isRefused" class="font-semibold">Garmin no longer accepts your key, so it needs a new one.</p>
      <p v-else>Your workouts, sleep, heart rate and weight, read straight from Garmin.</p>
      <ol class="list-decimal space-y-1 pl-5">
        <li>Open <a class="tap font-semibold underline" :href="KEY_PAGE" target="_blank" rel="noreferrer">Garmin’s key page</a> and sign in.</li>
        <li>Create a key. One year is the longest it can last.</li>
        <li>Copy it straight away, because Garmin shows it only once, and paste it here.</li>
      </ol>
      <form class="space-y-3" @submit.prevent="add">
        <label class="block">
          <span class="font-semibold">Garmin key</span>
          <input v-model="key" class="field" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" :readonly="busy" />
        </label>
        <button class="button w-full" :disabled="busy || !key.trim()">{{ busy ? 'Connecting…' : 'Connect' }}</button>
      </form>
      <button v-if="isRefused" class="button-quiet w-full" :disabled="busy" @click="leave">Stop using Garmin</button>
      <p class="text-sm text-muted">The key can read your Garmin data, so treat it like a password. It is stored encrypted on this phone, sent only to Garmin, and left out of backups.</p>
    </template>
    <p v-for="error in errors" :key="error" role="alert">{{ error }}</p>
  </div>
</template>
