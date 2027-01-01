// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import TimeKeypad from './TimeKeypad.vue'

const typed = async (...keys: string[]) => {
  const wrapper = mount(TimeKeypad, { props: { label: 'Time', seconds: 900, min: 15, max: 99 * 60 } })
  const tap = (text: string) => wrapper.findAll('button').find((button) => button.text() === text)!.trigger('click')
  for (const key of keys) await tap(key)
  await tap('Set')
  return wrapper.emitted('set')![0]![0]
}

it('takes digits from the right as minutes and seconds, within the limits', async () => {
  expect(await typed('8', '7')).toBe(87)
  expect(await typed('1', '2', '7')).toBe(87)
  expect(await typed('2', '0', '00')).toBe(1200)
  expect(await typed('5')).toBe(15)
  expect(await typed('9', '9', '9', '9')).toBe(99 * 60)
  expect(await typed('0', '8', '7')).toBe(87)
  // Nothing typed changes nothing.
  expect(await typed()).toBe(900)
})
