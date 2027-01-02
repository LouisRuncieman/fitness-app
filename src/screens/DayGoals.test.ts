// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import DayGoals from './DayGoals.vue'

afterEach(() => vi.useRealTimers())

it('offers Undo for a few minutes after a tick, and later on a tap of the circle', async () => {
  vi.useFakeTimers()
  const wrapper = mount(DayGoals, { props: { date: '2027-01-02', today: '2027-01-02', entries: [], show: 'program' } })
  const undo = () => wrapper.find('[aria-label="Undo the program’s tick"]').exists()
  await wrapper.findAll('button').find((button) => button.text() === 'Did it all')!.trigger('click')
  await wrapper.setProps({ entries: [{ id: 'program-2027-01-02', date: '2027-01-02', logged_at: '', raw_text: 'Whole program done', program: true }] })
  expect(undo()).toBe(true)
  vi.advanceTimersByTime(3 * 60_000)
  await nextTick()
  expect(undo()).toBe(false)
  await wrapper.find('.done-button').trigger('click')
  expect(undo()).toBe(true)
})
