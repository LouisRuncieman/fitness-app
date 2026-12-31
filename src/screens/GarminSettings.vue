<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { Capacitor } from '@capacitor/core'
import { describe } from '../describe'
import { GarminError } from '../garmin/api'
import { connect, disconnect, isConnected, syncBody } from '../garmin/sync'
import settings from '../settings.json'

// This also does the reading, so keep it mounted even while its screen is hidden.
const emit = defineEmits<{ logged: []; problem: [text: string] }>()

const KEY_PAGE = 'https://connect.garmin.com/app/settings/personalApiToken'

/** Undefined until known. */
const isOn = ref<boolean>()
const isRefused = ref(false)
const isLeaving = ref(false)
const key = ref('')
const busy = ref(false)
const checked = ref('')
const errors = ref<string[]>([])

/** Garmin no longer accepts the key. The app says so on Home too, because nothing new would come in. */
function refuse(value: boolean) {
  isRefused.value = value
  emit('problem', value ? 'Garmin no longer accepts your key. Tap to add a new one in Settings.' : '')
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
  } finally {
    busy.value = false
  }
}

async function read(isAsked: boolean) {
  const result = await syncBody(isAsked)
  if (!result) return
  refuse(false)
  errors.value = result.problems
  if (result.added > 0) emit('logged')
  if (!isAsked || result.problems.length > 0) return
  const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  checked.value = `Refreshed at ${time}: ${result.added === 0 ? 'nothing new' : `${result.added} ${result.added === 1 ? 'day' : 'days'} added or updated`}.`
}

const add = () =>
  run(async () => {
    // Not marked as refused, because the error next to the field already says so.
    const wasOn = isOn.value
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
    await read(true)
  })

const leave = () =>
  run(async () => {
    await disconnect()
    isOn.value = false
    isLeaving.value = false
    refuse(false)
  })

const refresh = () =>
  run(async () => {
    isOn.value ??= await isConnected()
    if (isOn.value) await read(false)
  })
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
  <section class="panel space-y-3">
    <h2 class="font-display text-xl">Garmin</h2>
    <template v-if="isOn && !isRefused">
      <p>Connected. Body Battery, stress, sleep score, VO2 max and Garmin’s training load are read when you open the app, at most every {{ settings.garmin.minutesBetween }} minutes.</p>
      <button class="button-quiet w-full" :disabled="busy" @click="run(() => read(true))">{{ busy ? 'Refreshing…' : 'Refresh' }}</button>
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
      <p v-else>Adds what Health Connect does not have: Body Battery, stress, sleep score, VO2 max and Garmin’s training load. Your workouts and sleep keep coming from Health Connect.</p>
      <ol class="list-decimal space-y-1 pl-5">
        <li>Open <a class="font-semibold underline" :href="KEY_PAGE" target="_blank" rel="noreferrer">Garmin’s key page</a> and sign in.</li>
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
  </section>
</template>
