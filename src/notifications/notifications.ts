import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import type { ProgramDay } from '../program/program'
import { findLeftovers, planNotifications } from './plan'

const CHANNEL_ID = 'training'
// Outside the range of ids the program days use.
const TEST_NOTIFICATION_ID = 1_000_000
export const TEST_DELAY_SECONDS = 60

export interface NotificationStatus {
  /** False in a desktop browser, where there is nothing to check. */
  supported: boolean
  notificationsAllowed: boolean
  exactAlarmsAllowed: boolean
  /** The app may notify, but its Training category is turned off in Android settings. */
  channelMuted: boolean
}

export async function getStatus(): Promise<NotificationStatus> {
  if (!Capacitor.isNativePlatform()) {
    return { supported: false, notificationsAllowed: false, exactAlarmsAllowed: false, channelMuted: false }
  }
  const [permission, exact, { channels }] = await Promise.all([
    LocalNotifications.checkPermissions(),
    LocalNotifications.checkExactNotificationSetting(),
    LocalNotifications.listChannels(),
  ])
  return {
    supported: true,
    notificationsAllowed: permission.display === 'granted',
    exactAlarmsAllowed: exact.exact_alarm === 'granted',
    channelMuted: channels.some(({ id, importance }) => id === CHANNEL_ID && importance === 0),
  }
}

export async function requestNotifications(): Promise<void> {
  await LocalNotifications.requestPermissions()
}

/** Opens the "Alarms & reminders" settings page. Only needed on Android 12. */
export async function requestExactAlarms(): Promise<void> {
  await LocalNotifications.changeExactNotificationSetting()
}

async function createChannel(): Promise<void> {
  await LocalNotifications.createChannel({
    id: CHANNEL_ID,
    name: 'Training',
    description: 'The day’s session',
    importance: 4,
    vibration: true,
  })
}

/**
 * Makes the phone's pending notifications match the remaining program days.
 * Returns the next one's time, or undefined if none are left or they are not allowed.
 */
async function syncProgram(program: ProgramDay[], time: string): Promise<Date | undefined> {
  const status = await getStatus()
  if (!status.notificationsAllowed) return undefined

  const now = new Date()
  const planned = planNotifications(program, time, now)
  // Schedule before clearing leftovers, so being interrupted never leaves days without one.
  if (planned.length > 0) {
    await createChannel()
    await LocalNotifications.schedule({
      notifications: planned.map(({ id, title, body, at }) => ({
        id,
        title,
        body,
        largeBody: body,
        channelId: CHANNEL_ID,
        schedule: { at, allowWhileIdle: true },
        // Asking for an exact alarm without permission would open Android settings every time.
        isExactNotification: status.exactAlarmsAllowed,
      })),
    })
  }

  const { notifications: pending } = await LocalNotifications.getPending()
  const leftovers = findLeftovers(pending.map(({ id }) => id), planned, program, now)
  if (leftovers.length > 0) await LocalNotifications.cancel({ notifications: leftovers.map((id) => ({ id })) })

  return planned[0]?.at
}

let queue: Promise<unknown> = Promise.resolve()

/** Runs one sync at a time, because opening the app can trigger several at once. */
export function scheduleProgram(program: ProgramDay[], time: string): Promise<Date | undefined> {
  const result = queue.then(() => syncProgram(program, time))
  queue = result.catch(() => undefined)
  return result
}

/** Schedules a test through the same exact-alarm path as the daily notifications. */
export async function scheduleTest(): Promise<Date> {
  await createChannel()
  const at = new Date(Date.now() + TEST_DELAY_SECONDS * 1000)
  await LocalNotifications.schedule({
    notifications: [
      {
        id: TEST_NOTIFICATION_ID,
        title: 'Test notification',
        body: 'It works, even with the app closed.',
        channelId: CHANNEL_ID,
        schedule: { at, allowWhileIdle: true },
      },
    ],
  })
  return at
}

/** Calls back when a notification is tapped, including the tap that opened the app. */
export function onNotificationTap(callback: () => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {}
  const listener = LocalNotifications.addListener('localNotificationActionPerformed', callback)
  return () => void listener.then((handle) => handle.remove())
}
