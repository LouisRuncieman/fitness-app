<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  TEST_DELAY_SECONDS,
  getStatus,
  requestExactAlarms,
  requestNotifications,
  scheduleProgram,
  scheduleTest,
  type NotificationStatus,
} from '../notifications/notifications'
import { program } from '../program/bundled'
import settings from '../settings.json'

// This also schedules the notifications, so keep it mounted even while its screen is hidden.
const emit = defineEmits<{ problem: [present: boolean] }>()

const status = ref<NotificationStatus>()
const next = ref<Date>()
const message = ref('')
const error = ref('')

// Told to the rest of the app, because this screen is usually hidden.
const hasProblem = computed(() => {
  const { supported, notificationsAllowed, exactAlarmsAllowed, channelMuted } = status.value ?? {}
  return error.value !== '' || (!!supported && (!notificationsAllowed || !exactAlarmsAllowed || !!channelMuted))
})
watch(hasProblem, (present) => emit('problem', present))

async function refresh() {
  const current = await getStatus()
  try {
    next.value = await scheduleProgram(program, settings.notificationTime)
  } finally {
    // Shown only once scheduling has finished, so the screen never says "none left" too early.
    status.value = current
  }
}

async function run(action: () => Promise<unknown>) {
  message.value = ''
  error.value = ''
  try {
    await action()
    await refresh()
  } catch (cause) {
    error.value = `Notifications failed: ${cause instanceof Error ? cause.message : String(cause)}`
  }
}

const sendTest = () =>
  run(async () => {
    const at = await scheduleTest()
    message.value = `Test due at ${at.toLocaleTimeString()}. Close the app now and wait.`
  })

// Reschedule on every return to the app: permissions, the date or the time zone may have changed.
const onVisible = () => {
  if (document.visibilityState === 'visible') void run(async () => {})
}

const formatNext = (at: Date) =>
  at.toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

onMounted(() => {
  document.addEventListener('visibilitychange', onVisible)
  void run(async () => {
    const current = await getStatus()
    if (current.supported && !current.notificationsAllowed) await requestNotifications()
  })
})
onUnmounted(() => document.removeEventListener('visibilitychange', onVisible))
</script>

<template>
  <section class="panel space-y-3">
    <h2 class="font-display text-xl">Notifications</h2>
    <template v-if="status">
      <p v-if="!status.supported">Notifications only work in the Android app.</p>
      <template v-else>
        <template v-if="!status.notificationsAllowed">
          <p>Notifications are blocked, so you will not get the morning session.</p>
          <button class="button-quiet" @click="run(requestNotifications)">Allow notifications</button>
          <p>If nothing happens, open Android Settings, Apps, Quarter, Notifications and turn them on.</p>
        </template>
        <template v-else>
          <p v-if="status.channelMuted">
            Training notifications are turned off. Open Android Settings, Apps, Quarter, Notifications and turn on
            Training.
          </p>
          <p v-if="next">Next: {{ formatNext(next) }}</p>
          <p v-else-if="!error">No program days left to notify you about.</p>
          <template v-if="!status.exactAlarmsAllowed">
            <p>Exact alarms are blocked, so notifications may be late.</p>
            <button class="button-quiet" @click="run(requestExactAlarms)">Allow exact alarms</button>
          </template>
          <button class="button-quiet" @click="sendTest">Send test notification ({{ TEST_DELAY_SECONDS }} seconds)</button>
        </template>
      </template>
    </template>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
