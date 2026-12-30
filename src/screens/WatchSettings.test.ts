// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import WatchSettings from './WatchSettings.vue'

const api = vi.hoisted(() => ({ getAccess: vi.fn(), syncWorkouts: vi.fn(), requestAccess: vi.fn(), openHealthSettings: vi.fn() }))
vi.mock('../watch/watch', () => api)

it('says what a refresh found, only when asked', async () => {
  api.getAccess.mockResolvedValue('full')
  api.syncWorkouts.mockResolvedValue({ added: 0, found: 2, otherApps: [] })
  const wrapper = mount(WatchSettings)
  await flushPromises()
  const status = () => wrapper.find('[role=status]')
  expect(status().exists()).toBe(false)
  const check = async () => {
    await wrapper.find('button').trigger('click')
    await flushPromises()
  }
  await check()
  expect(status().text()).toContain('nothing new')
  api.syncWorkouts.mockResolvedValue({ added: 1, found: 3, otherApps: [] })
  await check()
  expect(status().text()).toContain('1 workout added')
  expect(wrapper.emitted('logged')).toHaveLength(1)
  api.syncWorkouts.mockRejectedValue(new Error('no'))
  await check()
  expect(status().exists()).toBe(false)
  expect(wrapper.find('[role=alert]').text()).toContain('no')
  wrapper.unmount()
})
