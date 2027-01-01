import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { localDate, type ProgramDay } from '../program/program'
import { createQueue } from '../queue'
import type { NotificationChoices } from './choices'
import { findLeftovers, notificationText, planNotifications, planReminders } from './plan'

const CHANNEL_ID = 'training'
/** Not a day's number, so it never takes the place of a real one. */
const TRIAL_ID = 1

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
 * Makes the phone's pending notifications match the choices for the coming weeks. After a change of
 * choices, today's old one goes too.
 * Returns the next one's time, or undefined if none are left or they are not allowed.
 */
async function sync(program: ProgramDay[], choices: NotificationChoices, changed: boolean, lastDay?: string): Promise<Date | undefined> {
  const status = await getStatus()
  if (!status.notificationsAllowed) return undefined

  const now = new Date()
  const daily = planNotifications(program, choices, now)
  const planned = [...daily, ...planReminders(lastDay, choices, now)]
  // Schedule before clearing leftovers, so being interrupted never leaves days without one.
  if (planned.length > 0) {
    await createChannel()
    await LocalNotifications.schedule({
      notifications: planned.map(({ id, title, body, at, extra }) => ({
        id,
        title,
        body,
        largeBody: body,
        channelId: CHANNEL_ID,
        ...(extra && { extra }),
        schedule: { at, allowWhileIdle: true },
        // Asking for an exact alarm without permission would open Android settings every time.
        isExactNotification: status.exactAlarmsAllowed,
      })),
    })
  }

  const { notifications: pending } = await LocalNotifications.getPending()
  const leftovers = findLeftovers(pending.map(({ id }) => id), planned, now, !changed)
  if (leftovers.length > 0) await LocalNotifications.cancel({ notifications: leftovers.map((id) => ({ id })) })

  return daily[0]?.at
}

const inTurn = createQueue()

/** Runs one sync at a time, because opening the app can trigger several at once. */
export const scheduleNotifications = (program: ProgramDay[], choices: NotificationChoices, changed = false, lastDay?: string): Promise<Date | undefined> =>
  inTurn(() => sync(program, choices, changed, lastDay))

/** Shows today's notification at once, to try it out. The scheduled ones stay as they are. */
export async function notifyNow(program: ProgramDay[], { lines }: NotificationChoices): Promise<void> {
  const { supported, notificationsAllowed, channelMuted } = await getStatus()
  if (!supported) throw new Error('Notifications only work in the Android app.')
  if (!notificationsAllowed || channelMuted) throw new Error('Notifications are turned off for Quarter.')
  await createChannel()
  const { title, body } = notificationText(program, localDate(new Date()), lines)
  await LocalNotifications.schedule({ notifications: [{ id: TRIAL_ID, title, body, largeBody: body, channelId: CHANNEL_ID }] })
}

/** Calls back when a notification is tapped, including the tap that opened the app. */
export function onNotificationTap(callback: (view?: 'program') => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {}
  const listener = LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => callback((notification?.extra as { view?: 'program' } | undefined)?.view))
  return () => void listener.then((handle) => handle.remove())
}
