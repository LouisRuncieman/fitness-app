// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { GarminError } from '../garmin/api'

const api = vi.hoisted(() => ({ connect: vi.fn(), disconnect: vi.fn(), isConnected: vi.fn(), syncBody: vi.fn(), readAgain: vi.fn() }))
vi.mock('../garmin/sync', () => api)
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))
const { default: GarminSettings } = await import('./GarminSettings.vue')

enableAutoUnmount(afterEach)
beforeEach(() => {
  for (const mock of Object.values(api)) mock.mockReset().mockResolvedValue(undefined)
  api.syncBody.mockResolvedValue({ added: 2, problems: [] })
})
async function open(isOn: boolean) {
  api.isConnected.mockResolvedValue(isOn)
  const wrapper = mount(GarminSettings)
  await flushPromises()
  const press = async (label: string) => {
    await wrapper.findAll('button').find((button) => button.text() === label)!.trigger('click')
    await flushPromises()
  }
  return { wrapper, press }
}
const paste = async (wrapper: Awaited<ReturnType<typeof open>>['wrapper']) => {
  await wrapper.find('input').setValue('my-key')
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

it('connects with a pasted key, reads at once and does not keep the key on screen', async () => {
  const { wrapper, press } = await open(false)
  expect(api.syncBody).not.toHaveBeenCalled()
  await paste(wrapper)
  expect(api.connect).toHaveBeenCalledWith('my-key')
  expect(wrapper.emitted('logged')).toHaveLength(1)
  expect(wrapper.text()).toContain('2 added')
  expect(wrapper.find('input').exists()).toBe(false)
  await press('Disconnect')
  expect(api.disconnect).not.toHaveBeenCalled()
  await press('Delete the key')
  expect(wrapper.find('input').element.value).toBe('')
})

it('says what is wrong with a key, and keeps it to correct', async () => {
  api.connect.mockRejectedValue(new GarminError('key', 'not accepted'))
  const { wrapper } = await open(false)
  await paste(wrapper)
  expect([wrapper.find('[role=alert]').text(), wrapper.find('input').element.value]).toEqual(['not accepted', 'my-key'])
})

it('asks for a new key once the old one has ended, until there is one', async () => {
  api.syncBody.mockRejectedValue(new GarminError('key', 'ended'))
  const { wrapper } = await open(true)
  expect(wrapper.emitted('problem')!.at(-1)).toEqual([expect.stringContaining('new one')])
  api.syncBody.mockResolvedValue({ added: 0, problems: [] })
  await paste(wrapper)
  expect(wrapper.emitted('problem')!.at(-1)).toEqual([''])
  expect(wrapper.text()).toContain('Connected')
})

it('lets each kind of data come from the other one', async () => {
  const { wrapper } = await open(true)
  const boxes = () => wrapper.findAll('select').map((box) => box.element.value)
  expect(boxes()).toEqual(['garmin', 'garmin', 'health', 'garmin'])
  await wrapper.findAll('select')[0]!.setValue('health')
  await flushPromises()
  expect(api.readAgain).not.toHaveBeenCalled()
  await wrapper.findAll('select')[2]!.setValue('garmin')
  await flushPromises()
  expect(api.readAgain).toHaveBeenCalledOnce()
  expect(JSON.parse(localStorage.getItem('sources')!)).toEqual({ workouts: 'health', sleep: 'garmin', steps: 'garmin', body: 'garmin' })
})
