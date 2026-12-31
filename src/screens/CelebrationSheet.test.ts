// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import type { Celebration } from '../celebrations/celebrations'
import CelebrationSheet from './CelebrationSheet.vue'

it('does not let a double tap close the next one unseen', async () => {
  let now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  const goal: Celebration = { id: 'goal-a', kind: 'goal', days: 0, name: 'Deadlift 200 kg', type: 'powerlifting', big: true }
  const wrapper = mount(CelebrationSheet, { props: { celebration: goal }, attachTo: document.body })
  const tapAt = async (time: number) => {
    now = time
    await wrapper.find('button').trigger('click')
    return wrapper.emitted('close')?.length ?? 0
  }
  expect(await tapAt(300)).toBe(0)
  // Worked out afresh, but still the same.
  await wrapper.setProps({ celebration: { ...goal } })
  expect(await tapAt(700)).toBe(1)
  await wrapper.setProps({ celebration: { id: '7', kind: 'streak', days: 7, name: 'A week', big: false } })
  expect([await tapAt(900), await tapAt(1400)]).toEqual([1, 2])
})
