import { beforeEach, describe, expect, it, vi } from 'vitest'
import { program } from '../program/bundled'
import { getStatus, scheduleProgram } from './notifications'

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

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ now: new Date(2027, 0, 21, 12, 0), toFake: ['Date'] })
  plugin.checkPermissions.mockResolvedValue({ display: 'granted' })
  plugin.checkExactNotificationSetting.mockResolvedValue({ exact_alarm: 'granted' })
  plugin.listChannels.mockResolvedValue({ channels: [] })
  plugin.getPending.mockResolvedValue({ notifications: [{ id: 20270119 }, { id: 20270121 }, { id: 20270122 }, { id: 1_000_000 }] })
})

describe('scheduleProgram', () => {
  it('schedules the remaining days exactly, then clears finished ones', async () => {
    expect(await scheduleProgram(program, '07:30')).toEqual(new Date(2027, 0, 22, 7, 30))
    const { notifications } = plugin.schedule.mock.calls[0]![0]
    expect(notifications).toHaveLength(2)
    expect(notifications[0]).toMatchObject({
      id: 20270122,
      channelId: 'training',
      schedule: { at: new Date(2027, 0, 22, 7, 30), allowWhileIdle: true },
      isExactNotification: true,
    })
    expect(plugin.cancel).toHaveBeenCalledWith({ notifications: [{ id: 20270119 }] })
    expect(plugin.schedule.mock.invocationCallOrder[0]).toBeLessThan(plugin.cancel.mock.invocationCallOrder[0]!)
  })

  it('does not schedule, and so does not prompt, without permission', async () => {
    plugin.checkPermissions.mockResolvedValue({ display: 'denied' })
    expect(await scheduleProgram(program, '07:30')).toBeUndefined()
    expect(plugin.schedule).not.toHaveBeenCalled()
  })

  it('does not ask for exact alarms when they are blocked', async () => {
    plugin.checkExactNotificationSetting.mockResolvedValue({ exact_alarm: 'denied' })
    await scheduleProgram(program, '07:30')
    expect(plugin.schedule.mock.calls[0]![0].notifications[0].isExactNotification).toBe(false)
  })

  it('works again after a failure', async () => {
    plugin.schedule.mockRejectedValueOnce(new Error('no'))
    await expect(scheduleProgram(program, '07:30')).rejects.toThrow('no')
    expect(await scheduleProgram(program, '07:30')).toBeInstanceOf(Date)
  })
})

it('notices when only the training category is turned off', async () => {
  plugin.listChannels.mockResolvedValue({ channels: [{ id: 'training', importance: 0 }] })
  expect(await getStatus()).toMatchObject({ notificationsAllowed: true, channelMuted: true })
})
