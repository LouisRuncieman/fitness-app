// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { isRunning, run, start } from '../tools/runner'
import ClockPill from './ClockPill.vue'

it('goes back to the clock on a tap, and offers pause and delete when held', async () => {
  start()
  const wrapper = mount(ClockPill)
  const pill = wrapper.find('.clock-pill')
  const press = (label: string) => wrapper.findAll('button').find((button) => button.text() === label)!.trigger('click')

  await pill.trigger('click')
  expect(wrapper.emitted('open')).toHaveLength(1)
  await pill.trigger('contextmenu')
  await press('Pause')
  expect([isRunning.value, wrapper.find('.clock-menu').exists()]).toEqual([false, false])
  await pill.trigger('contextmenu')
  await press('Carry on')
  expect(isRunning.value).toBe(true)
  await pill.trigger('contextmenu')
  await press('Delete')
  expect(run.value).toBeUndefined()
  expect(wrapper.emitted('open')).toHaveLength(1)
})
