// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import DayGoals from './DayGoals.vue'

afterEach(() => vi.useRealTimers())

it('offers Undo for a few minutes after a tick, and later on a tap of the tick', async () => {
  vi.useFakeTimers()
  const wrapper = mount(DayGoals, { props: { date: '2027-01-02', today: '2027-01-02', entries: [] } })
  const undo = () => wrapper.find('[aria-label="Undo the minimum’s tick"]').exists()
  await wrapper.findAll('button').find((button) => button.text() === 'Tick it off')!.trigger('click')
  await wrapper.setProps({ entries: [{ id: 'minimum-2027-01-02', date: '2027-01-02', logged_at: '', raw_text: '15-minute minimum done', minimum: true }] })
  expect(undo()).toBe(true)
  vi.advanceTimersByTime(3 * 60_000)
  await nextTick()
  expect(undo()).toBe(false)
  await wrapper.find('h2 button').trigger('click')
  expect(wrapper.find('[aria-label="Clear the minimum’s tick"]').text()).toBe('Clear')
})

it('puts the watch’s time and average heart rate in one circle', () => {
  const run = (id: string, seconds: number, heartRate: number) => ({ id, date: '2027-01-02', logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds, heartRate } })
  const wrapper = mount(DayGoals, { props: { date: '2027-01-02', today: '2027-01-02', entries: [run('a', 600, 120), run('b', 1200, 150)] } })
  expect(wrapper.find('.workout button').text()).toContain('30:00')
  expect(wrapper.find('.workout button').text()).toContain('140')
})
