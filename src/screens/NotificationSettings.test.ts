// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import { program } from '../program/current'
import { addDays, localDate } from '../program/program'
import NotificationSettings from './NotificationSettings.vue'

const api = vi.hoisted(() => ({
  getStatus: vi.fn(),
  requestNotifications: vi.fn(),
  requestExactAlarms: vi.fn(),
  scheduleNotifications: vi.fn(),
}))
vi.mock('../notifications/notifications', () => api)
vi.mock('@capacitor/filesystem', () => ({
  Directory: {},
  Encoding: {},
  Filesystem: { readFile: async () => Promise.reject(new Error('File does not exist.')) },
}))

const good = { supported: true, notificationsAllowed: true, exactAlarmsAllowed: true, channelMuted: false }

async function problemWith(status: object, schedule: () => Promise<unknown> = async () => new Date()) {
  api.getStatus.mockResolvedValue({ ...good, ...status })
  api.scheduleNotifications.mockImplementation(schedule)
  const wrapper = mount(NotificationSettings)
  await flushPromises()
  const last = wrapper.emitted('problem')?.at(-1)?.[0] ?? false
  wrapper.unmount()
  return last
}

beforeEach(() => vi.resetAllMocks())

it('schedules on opening and reports no problem when all is well', async () => {
  expect(await problemWith({})).toBe(false)
  expect(api.scheduleNotifications).toHaveBeenCalled()
  expect(await problemWith({ supported: false, notificationsAllowed: false })).toBe(false)
})

it('reports anything that could stop or delay the notification', async () => {
  expect(await problemWith({ notificationsAllowed: false })).toBe(true)
  expect(await problemWith({ exactAlarmsAllowed: false })).toBe(true)
  expect(await problemWith({ channelMuted: true })).toBe(true)
  expect(await problemWith({}, async () => Promise.reject(new Error('no')))).toBe(true)
})

it('reschedules when the time or days change, and ignores a cleared time', async () => {
  localStorage.clear()
  api.getStatus.mockResolvedValue(good)
  const wrapper = mount(NotificationSettings)
  await flushPromises()
  const time = wrapper.find<HTMLInputElement>('input[type=time]')
  await time.setValue('06:15')
  await flushPromises()
  await wrapper.find('input[value=days]').trigger('change')
  await flushPromises()
  await wrapper.find('[aria-label=Sunday]').trigger('change')
  await flushPromises()
  const last = api.scheduleNotifications.mock.calls.at(-1)!
  expect(last.slice(1, 3)).toEqual([{ time: '06:15', mode: 'days', restDays: true, lines: true, days: [1, 2, 3, 4, 5, 6] }, true])
  const calls = api.scheduleNotifications.mock.calls.length
  await time.setValue('')
  await flushPromises()
  expect([time.element.value, api.scheduleNotifications.mock.calls.length]).toEqual(['06:15', calls])
  wrapper.unmount()
})

it('reschedules with the new plan as soon as the program changes', async () => {
  api.getStatus.mockResolvedValue(good)
  const wrapper = mount(NotificationSettings)
  await flushPromises()
  const date = addDays(localDate(new Date()), 1)
  const before = program.value
  program.value = [{ ...before[0]!, date, session: 'Swapped' }]
  await flushPromises()
  const [plans, , changed] = api.scheduleNotifications.mock.calls.at(-1)!
  expect([plans[0].session, changed]).toEqual(['Swapped', true])
  program.value = before
  wrapper.unmount()
})

it('shows the stored choice again when a new one cannot be stored', async () => {
  localStorage.clear()
  api.getStatus.mockResolvedValue(good)
  const wrapper = mount(NotificationSettings)
  await flushPromises()
  const rest = () => wrapper.find<HTMLInputElement>('input[type=checkbox]')
  const shown = rest().element.checked
  vi.stubGlobal('localStorage', {
    setItem() {
      throw new Error('full')
    },
  })
  await rest().setValue(!shown)
  await flushPromises()
  vi.unstubAllGlobals()
  expect(rest().element.checked).toBe(shown)
  expect(wrapper.find('[role=alert]').text()).toContain('full')
  wrapper.unmount()
})
