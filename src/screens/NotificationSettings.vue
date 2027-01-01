<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { describe } from '../describe'
import { choices, choose, isTime, type NotificationChoices } from '../notifications/choices'
import {
  getStatus,
  requestExactAlarms,
  requestNotifications,
  scheduleNotifications,
  type NotificationStatus,
} from '../notifications/notifications'
import { loadProgram, schedule, program } from '../program/current'
import { formatDate, localDate } from '../program/program'

// This also schedules the notifications, so keep it mounted even while its screen is hidden.
const emit = defineEmits<{ problem: [present: boolean] }>()

const status = ref<NotificationStatus>()
const next = ref<Date>()
const error = ref('')

// Told to the rest of the app, because this screen is usually hidden.
const hasProblem = computed(() => {
  const { supported, notificationsAllowed, exactAlarmsAllowed, channelMuted } = status.value ?? {}
  return error.value !== '' || (!!supported && (!notificationsAllowed || !exactAlarmsAllowed || !!channelMuted))
})
watch(hasProblem, (present) => emit('problem', present))

async function refresh(changed = false) {
  const current = await getStatus()
  try {
    // Never from the built-in program while there is an imported one.
    await loadProgram()
    next.value = await scheduleNotifications(schedule.value, choices.value, changed, program.value.at(-1)?.date)
  } finally {
    // Shown only once scheduling has finished, so the screen never says "none left" too early.
    status.value = current
  }
}

async function run(action: () => Promise<unknown>, changed = false) {
  error.value = ''
  try {
    await action()
    await refresh(changed)
  } catch (cause) {
    error.value = `Notifications failed: ${describe(cause)}`
  }
}

/** Goes up to draw the controls afresh when a choice was not stored, or they would still show it. */
const redraws = ref(0)

const change = (next: Partial<NotificationChoices>) =>
  run(async () => {
    try {
      choose(next)
    } catch (cause) {
      redraws.value++
      throw cause
    }
  }, true)

function onTime(event: Event) {
  const input = event.target as HTMLInputElement
  if (isTime(input.value)) void change({ time: input.value })
  // The clock can be cleared, but there is always a time.
  else input.value = choices.value.time
}

const toggle = (day: number) =>
  change({ days: choices.value.days.includes(day) ? choices.value.days.filter((other) => other !== day) : [...choices.value.days, day] })

const MODES = { program: 'Program', days: 'Pick days' } as const

const WEEKDAYS = [
  { day: 1, name: 'Monday' },
  { day: 2, name: 'Tuesday' },
  { day: 3, name: 'Wednesday' },
  { day: 4, name: 'Thursday' },
  { day: 5, name: 'Friday' },
  { day: 6, name: 'Saturday' },
  { day: 0, name: 'Sunday' },
]

// Reschedule on every return to the app: permissions, the date or the time zone may have changed.
const onVisible = () => {
  if (document.visibilityState === 'visible') void run(async () => {})
}

// An imported program, or an edited day. By content, because reading the log makes equal copies.
watch(
  () => JSON.stringify(schedule.value.filter(({ date }) => date >= localDate(new Date()))),
  () => void run(async () => {}, true),
)

/** The last program day, if there will be nothing after it. */
const stopsAfter = computed(() => (choices.value.mode === 'program' && !choices.value.restDays ? schedule.value.at(-1)?.date : undefined))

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
    <div :key="redraws" class="space-y-3">
      <label class="field-label">
        Time
        <input class="field" type="time" required :value="choices.time" @change="onTime" />
      </label>
      <fieldset>
        <legend class="mb-1 text-sm font-semibold">When</legend>
        <div class="flex gap-1 rounded-full bg-page p-1">
          <label v-for="(label, value) in MODES" :key="value" class="choice press flex-1 rounded-full py-3 text-center font-semibold">
            <input class="sr-only" type="radio" name="notification-mode" :value="value" :checked="choices.mode === value" @change="change({ mode: value })" />{{ label }}
          </label>
        </div>
      </fieldset>
      <label v-if="choices.mode === 'program'" class="flex min-h-12 items-center justify-between gap-3 font-semibold">
        Include rest days
        <input class="size-6 shrink-0 accent-accent" type="checkbox" :checked="choices.restDays" @change="change({ restDays: !choices.restDays })" />
      </label>
      <fieldset v-else>
        <legend class="mb-1 text-sm font-semibold">Days</legend>
        <div class="grid grid-cols-7 gap-1">
          <label v-for="{ day, name } in WEEKDAYS" :key="day" class="day-choice choice press grid min-h-12 place-items-center rounded-2xl text-[min(1rem,5vw)] font-semibold">
            <input class="sr-only" type="checkbox" :aria-label="name" :checked="choices.days.includes(day)" @change="toggle(day)" />{{ name[0] }}
          </label>
        </div>
      </fieldset>
      <label class="flex min-h-12 items-center justify-between gap-3 font-semibold">
        Stoic and motivating lines
        <input class="size-6 shrink-0 accent-accent" type="checkbox" :checked="choices.lines" @change="change({ lines: !choices.lines })" />
      </label>
    </div>
    <template v-if="status">
      <p v-if="!status.supported">Notifications only work in the Android app.</p>
      <template v-else>
        <template v-if="!status.notificationsAllowed">
          <p>Notifications are blocked, so you will not get the day’s session.</p>
          <button class="button-quiet" @click="run(requestNotifications)">Allow notifications</button>
          <p>If nothing happens, open Android Settings, Apps, Quarter, Notifications and turn them on.</p>
        </template>
        <template v-else>
          <p v-if="status.channelMuted">
            Training notifications are turned off. Open Android Settings, Apps, Quarter, Notifications and turn on
            Training.
          </p>
          <p v-if="next">Next: {{ formatNext(next) }}</p>
          <p v-else-if="!error">{{ choices.mode === 'days' ? 'No days chosen, so there are no notifications.' : 'No sessions left in the program. Include rest days to keep getting notifications.' }}</p>
          <p v-if="next && stopsAfter" class="text-sm text-muted">These stop after {{ formatDate(stopsAfter) }}, when the program ends.</p>
          <template v-if="!status.exactAlarmsAllowed">
            <p>Exact alarms are blocked, so notifications may be late.</p>
            <button class="button-quiet" @click="run(requestExactAlarms)">Allow exact alarms</button>
          </template>
        </template>
      </template>
    </template>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
