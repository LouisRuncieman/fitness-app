import { beforeEach, describe, expect, it, vi } from 'vitest'
import { program } from '../program/bundled'
import { getStatus, notifyNow, scheduleNotifications } from './notifications'

const plugin = vi.hoisted(() => ({
  checkPermissions: vi.fn(),
  checkExactNotificationSetting: vi.fn(),
  listChannels: vi.fn(),
  createChannel: vi.fn(),
  schedule: vi.fn(),
  getPending: vi.fn(),
  cancel: vi.fn(),
}))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: plugin }))

const daily = { time: '07:30', mode: 'program' as const, restDays: true, lines: false, days: [0, 1, 2, 3, 4, 5, 6] }

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ now: new Date(2027, 0, 21, 12, 0), toFake: ['Date'] })
  plugin.checkPermissions.mockResolvedValue({ display: 'granted' })
  plugin.checkExactNotificationSetting.mockResolvedValue({ exact_alarm: 'granted' })
  plugin.listChannels.mockResolvedValue({ channels: [] })
  plugin.getPending.mockResolvedValue({ notifications: [{ id: 20270119 }, { id: 20270121 }, { id: 20270122 }, { id: 1_000_000 }] })
})

describe('scheduleNotifications', () => {
  it('schedules the coming weeks exactly, then clears finished ones', async () => {
    expect(await scheduleNotifications(program, daily)).toEqual(new Date(2027, 0, 22, 7, 30))
    const { notifications } = plugin.schedule.mock.calls[0]![0]
    expect(notifications).toHaveLength(27)
    // The program ends on the 23rd.
    expect(notifications[2]).toMatchObject({ id: 20270124, title: 'Time to train' })
    expect(notifications[0]).toMatchObject({
      id: 20270122,
      channelId: 'training',
      schedule: { at: new Date(2027, 0, 22, 7, 30), allowWhileIdle: true },
      isExactNotification: true,
    })
    expect(plugin.cancel).toHaveBeenCalledWith({ notifications: [{ id: 20270119 }] })
    expect(plugin.schedule.mock.invocationCallOrder[0]).toBeLessThan(plugin.cancel.mock.invocationCallOrder[0]!)
  })

  it('clears days that are no longer chosen, today included', async () => {
    await scheduleNotifications(program, { ...daily, mode: 'days', days: [] }, true)
    expect(plugin.schedule).not.toHaveBeenCalled()
    expect(plugin.cancel).toHaveBeenCalledWith({ notifications: [{ id: 20270119 }, { id: 20270121 }, { id: 20270122 }] })
  })

  it('does not schedule, and so does not prompt, without permission', async () => {
    plugin.checkPermissions.mockResolvedValue({ display: 'denied' })
    expect(await scheduleNotifications(program, daily)).toBeUndefined()
    expect(plugin.schedule).not.toHaveBeenCalled()
  })

  it('does not ask for exact alarms when they are blocked', async () => {
    plugin.checkExactNotificationSetting.mockResolvedValue({ exact_alarm: 'denied' })
    await scheduleNotifications(program, daily)
    expect(plugin.schedule.mock.calls[0]![0].notifications[0].isExactNotification).toBe(false)
  })

  it('works again after a failure', async () => {
    plugin.schedule.mockRejectedValueOnce(new Error('no'))
    await expect(scheduleNotifications(program, daily)).rejects.toThrow('no')
    expect(await scheduleNotifications(program, daily)).toBeInstanceOf(Date)
  })
})

it('notices when only the training category is turned off', async () => {
  plugin.listChannels.mockResolvedValue({ channels: [{ id: 'training', importance: 0 }] })
  expect(await getStatus()).toMatchObject({ notificationsAllowed: true, channelMuted: true })
})

it('shows today\'s notification at once, next to the scheduled ones', async () => {
  await notifyNow(program, daily)
  const [notification] = plugin.schedule.mock.calls[0]![0].notifications
  expect(notification).toMatchObject({ id: 1, body: program.find(({ date }) => date === '2027-01-21')!.goal })
  expect(notification.schedule).toBeUndefined()
  plugin.checkPermissions.mockResolvedValue({ display: 'denied' })
  await expect(notifyNow(program, daily)).rejects.toThrow('turned off')
})
