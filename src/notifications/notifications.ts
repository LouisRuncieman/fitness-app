import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'

const CHANNEL_ID = 'training'
// Kept well away from the ids the program days will use.
const TEST_NOTIFICATION_ID = 1_000_000
export const TEST_DELAY_SECONDS = 60

export interface NotificationStatus {
  /** False in a desktop browser, where there is nothing to check. */
  supported: boolean
  notificationsAllowed: boolean
  exactAlarmsAllowed: boolean
}

export async function getStatus(): Promise<NotificationStatus> {
  if (!Capacitor.isNativePlatform()) {
    return { supported: false, notificationsAllowed: false, exactAlarmsAllowed: false }
  }
  const [permission, exact] = await Promise.all([
    LocalNotifications.checkPermissions(),
    LocalNotifications.checkExactNotificationSetting(),
  ])
  return {
    supported: true,
    notificationsAllowed: permission.display === 'granted',
    exactAlarmsAllowed: exact.exact_alarm === 'granted',
  }
}

export async function requestNotifications(): Promise<void> {
  await LocalNotifications.requestPermissions()
}

/** Opens the "Alarms & reminders" settings page. Only needed on Android 12. */
export async function requestExactAlarms(): Promise<void> {
  await LocalNotifications.changeExactNotificationSetting()
}

/** Schedules a test through the same exact-alarm path the 07:30 notification will use. */
export async function scheduleTest(): Promise<Date> {
  await LocalNotifications.createChannel({
    id: CHANNEL_ID,
    name: 'Training',
    description: 'The day’s session',
    importance: 4,
    vibration: true,
  })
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
