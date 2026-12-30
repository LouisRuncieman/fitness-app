<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import {
  TEST_DELAY_SECONDS,
  getStatus,
  requestExactAlarms,
  requestNotifications,
  scheduleTest,
  type NotificationStatus,
} from './notifications/notifications'

const version = import.meta.env.VITE_APP_VERSION ?? 'dev'
const status = ref<NotificationStatus>()
const message = ref('')

async function run(action: () => Promise<unknown>) {
  message.value = ''
  try {
    await action()
    status.value = await getStatus()
  } catch (error) {
    message.value = `Something went wrong: ${error instanceof Error ? error.message : String(error)}`
  }
}

const sendTest = () =>
  run(async () => {
    const at = await scheduleTest()
    message.value = `Test due at ${at.toLocaleTimeString()}. Close the app now and wait.`
  })

// Permissions can be changed in Android settings while the app is in the background.
const onVisible = async () => {
  if (document.visibilityState === 'visible') status.value = await getStatus()
}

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
  <main>
    <h1>Fitness</h1>

    <section v-if="status">
      <h2>Notifications</h2>
      <p v-if="!status.supported">Notifications only work in the Android app.</p>
      <template v-else>
        <p>Notifications: {{ status.notificationsAllowed ? 'allowed' : 'blocked' }}</p>
        <button v-if="!status.notificationsAllowed" @click="run(requestNotifications)">Allow notifications</button>
        <p v-if="!status.notificationsAllowed">
          If nothing happens, open Android Settings, Apps, Fitness, Notifications and turn them on.
        </p>

        <p>Exact alarms: {{ status.exactAlarmsAllowed ? 'allowed' : 'blocked' }}</p>
        <button v-if="!status.exactAlarmsAllowed" @click="run(requestExactAlarms)">Allow exact alarms</button>

        <button :disabled="!status.notificationsAllowed" @click="sendTest">
          Send test notification ({{ TEST_DELAY_SECONDS }} seconds)
        </button>
      </template>
    </section>

    <p v-if="message" role="status">{{ message }}</p>
    <p class="version">Version {{ version }}</p>
  </main>
</template>
