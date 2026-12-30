// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import NotificationSettings from './NotificationSettings.vue'

const api = vi.hoisted(() => ({
  TEST_DELAY_SECONDS: 60,
  getStatus: vi.fn(),
  requestNotifications: vi.fn(),
  requestExactAlarms: vi.fn(),
  scheduleProgram: vi.fn(),
  scheduleTest: vi.fn(),
}))
vi.mock('../notifications/notifications', () => api)

const good = { supported: true, notificationsAllowed: true, exactAlarmsAllowed: true, channelMuted: false }

async function problemWith(status: object, schedule: () => Promise<unknown> = async () => new Date()) {
  api.getStatus.mockResolvedValue({ ...good, ...status })
  api.scheduleProgram.mockImplementation(schedule)
  const wrapper = mount(NotificationSettings)
  await flushPromises()
  const last = wrapper.emitted('problem')?.at(-1)?.[0] ?? false
  wrapper.unmount()
  return last
}

beforeEach(() => vi.resetAllMocks())

it('schedules on opening and reports no problem when all is well', async () => {
  expect(await problemWith({})).toBe(false)
  expect(api.scheduleProgram).toHaveBeenCalled()
  expect(await problemWith({ supported: false, notificationsAllowed: false })).toBe(false)
})

it('reports anything that could stop or delay the notification', async () => {
  expect(await problemWith({ notificationsAllowed: false })).toBe(true)
  expect(await problemWith({ exactAlarmsAllowed: false })).toBe(true)
  expect(await problemWith({ channelMuted: true })).toBe(true)
  expect(await problemWith({}, async () => Promise.reject(new Error('no')))).toBe(true)
})
