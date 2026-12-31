<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { getRecoveryAccess, requestRecoveryAccess, syncRecovery, type RecoveryAccess, type RecoveryResult } from '../recovery/sync'
import settings from '../settings.json'
import { openHealthSettings } from '../watch/watch'

// This also does the reading, so keep it mounted even while its screen is hidden.
const emit = defineEmits<{ logged: [] }>()

const watchName = settings.watch.name
const access = ref<RecoveryAccess>()
const isOn = computed(() => Array.isArray(access.value) && access.value.includes('sleep'))
const result = ref<RecoveryResult>()
const refused = ref(false)
const busy = ref(false)
const error = ref('')

async function run(action: () => Promise<RecoveryAccess>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    access.value = await action()
    if (access.value !== 'unsupported' && access.value.includes('sleep')) {
      result.value = await syncRecovery(access.value)
      if (result.value.problem) error.value = `Not everything could be read. ${result.value.problem}`
      if (result.value.added > 0) emit('logged')
    }
  } catch (cause) {
    error.value = `Sleep could not be read. ${cause instanceof Error ? cause.message : String(cause)}`
  } finally {
    busy.value = false
  }
}

const connect = () =>
  run(async () => {
    const granted = await requestRecoveryAccess()
    refused.value = rows.some(({ type }) => !granted.includes(type))
    return granted
  })
const openSettings = () => run(async () => openHealthSettings().then(getRecoveryAccess))

const onVisible = () => {
  if (document.visibilityState === 'visible') void run(getRecoveryAccess)
}
onMounted(() => {
  document.addEventListener('visibilitychange', onVisible)
  void run(getRecoveryAccess)
})
onUnmounted(() => document.removeEventListener('visibilitychange', onVisible))

const rows = [
  { label: 'Sleep', type: 'sleep', key: 'nights' },
  { label: 'Heart rate while asleep', type: 'heartRate', key: 'pulse' },
  { label: `${watchName}’s resting heart rate`, type: 'restingHeartRate', key: 'resting' },
  { label: 'Heart rate variability', type: 'heartRateVariability', key: 'hrv' },
] as const
const isAllowed = (type: (typeof rows)[number]['type']) => !!access.value?.includes(type)
const isPartial = computed(() => isOn.value && rows.some(({ type }) => !isAllowed(type)))
const days = (count: number) => (count === 0 ? 'none' : `${count} ${count === 1 ? 'day' : 'days'}`)
</script>

<template>
  <section v-if="access !== undefined && access !== 'unsupported'" class="panel space-y-3">
    <h2 class="font-display text-xl">Recovery</h2>
    <template v-if="!isOn">
      <p>See how you slept, and your resting heart rate, next to your training. Read from Health Connect, and kept on this phone.</p>
      <button class="button" :disabled="busy" @click="connect">Allow sleep and heart rate</button>
    </template>
    <template v-else>
      <p v-if="result?.nights === 0">Allowed, but Health Connect has no sleep from {{ watchName }} in the last {{ settings.watch.daysToCheck }} days. Check that {{ watchName }} may share Sleep.</p>
      <template v-else-if="result">
        <p>What {{ watchName }} shared in the last {{ settings.watch.daysToCheck }} days:</p>
        <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
          <template v-for="{ label, type, key } in rows" :key="key">
            <dt>{{ label }}</dt>
            <dd class="font-semibold">{{ isAllowed(type) ? days(result[key]) : 'not allowed' }}</dd>
          </template>
        </dl>
      </template>
      <button v-if="isPartial" class="button-quiet w-full" :disabled="busy" @click="connect">Allow the rest</button>
    </template>
    <template v-if="refused && (!isOn || isPartial)">
      <p>If Android did not ask, allow it in Health Connect’s own settings.</p>
      <button class="button-quiet w-full" :disabled="busy" @click="openSettings">Open Health Connect</button>
    </template>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
