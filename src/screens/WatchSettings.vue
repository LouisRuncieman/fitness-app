<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import settings from '../settings.json'
import { getAccess, openHealthSettings, requestAccess, syncWorkouts, type SyncResult, type WatchAccess } from '../watch/watch'

// This also does the logging, so keep it mounted even while its screen is hidden.
const emit = defineEmits<{ logged: [] }>()

const watchName = settings.watch.name
const access = ref<WatchAccess>()
const result = ref<SyncResult>()
/** What the last refresh found, once asked for. */
const checked = ref('')
const refused = ref(false)
const busy = ref(false)
const error = ref('')

async function run(action: () => Promise<WatchAccess>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  checked.value = ''
  result.value = undefined
  try {
    access.value = await action()
    if (access.value === 'full' || access.value === 'partial') {
      result.value = await syncWorkouts(access.value)
      if (result.value.added > 0) emit('logged')
    }
  } catch (cause) {
    error.value = `${watchName} workouts could not be read. ${cause instanceof Error ? cause.message : String(cause)}`
  } finally {
    busy.value = false
  }
}

const connect = () =>
  run(async () => {
    const granted = await requestAccess()
    refused.value = granted !== 'full'
    return granted
  })

async function refreshNow() {
  await run(getAccess)
  if (error.value || !result.value) return
  const { added } = result.value
  const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  checked.value = `Refreshed at ${time}: ${added === 0 ? 'nothing new' : added === 1 ? '1 workout added or updated' : `${added} workouts added or updated`}.`
}

const openSettings = () => run(async () => openHealthSettings().then(getAccess))

// The usual moment: the workout is over and the app is opened.
const onVisible = () => {
  if (document.visibilityState === 'visible') void run(getAccess)
}
onMounted(() => {
  document.addEventListener('visibilitychange', onVisible)
  void run(getAccess)
})
onUnmounted(() => document.removeEventListener('visibilitychange', onVisible))
</script>

<template>
  <section class="panel space-y-3">
    <h2 class="font-display text-xl">{{ watchName }}</h2>
    <p v-if="access === 'unsupported'">Health Connect is not available here, so workouts cannot be read from {{ watchName }}.</p>
    <template v-else-if="access">
      <template v-if="access === 'none'">
        <p>Log your {{ watchName }} workouts automatically. They are read from Health Connect and stay on this phone.</p>
        <button class="button" :disabled="busy" @click="connect">Connect</button>
      </template>
      <template v-else>
        <p v-if="result && result.found > 0">Connected. New workouts are logged each time you open the app.</p>
        <p v-else-if="result">
          Connected, but Health Connect has no {{ watchName }} workouts from the last {{ settings.watch.daysToCheck }} days.
          {{ watchName }} may only send workouts recorded after you turned Health Connect on in its app.
        </p>
        <p v-if="result && result.found === 0 && result.otherApps.length > 0" class="log-text text-sm text-muted">
          Workouts were found from: {{ result.otherApps.join(', ') }}
        </p>
        <template v-if="access === 'partial'">
          <p>Distance or heart rate is missing because not everything was allowed.</p>
          <button class="button-quiet w-full" :disabled="busy" @click="connect">Allow the rest</button>
        </template>
        <button class="button-quiet w-full" :disabled="busy" @click="refreshNow">{{ busy ? 'Refreshing…' : 'Refresh' }}</button>
        <p v-if="checked" class="text-sm text-muted" role="status">{{ checked }}</p>
      </template>
      <template v-if="refused && access !== 'full'">
        <p>If Android did not ask, allow it in Health Connect’s own settings.</p>
        <button class="button-quiet w-full" :disabled="busy" @click="openSettings">Open Health Connect</button>
      </template>
    </template>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
