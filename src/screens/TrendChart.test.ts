// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import TrendChart from './TrendChart.vue'

it('picks a point with a tap, puts it away with another, and leaves it alone while a finger scrolls', async () => {
  const points = [10, 20, 30, 40].map((value) => ({ label: `Day ${value}`, value, text: `${value} min` }))
  const wrapper = mount(TrendChart, { props: { title: 'Time', kind: 'bars', points, ends: ['Start', 'Today'], format: String } })
  const plot = wrapper.find('[role=slider]')
  plot.element.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100)
  const label = () => wrapper.find('.plot-value').exists() && wrapper.find('.plot-value').text()
  // A scroll has no click: the browser takes the finger over.
  const scroll = async () => {
    await plot.trigger('pointerdown', { clientX: 90, buttons: 1 })
    await plot.trigger('pointermove', { clientX: 90, buttons: 1 })
    await plot.trigger('pointercancel')
  }

  await scroll()
  expect(label()).toBe(false)
  await plot.trigger('click', { clientX: 40 })
  expect(label()).toContain('20 min')
  await scroll()
  expect(label()).toContain('20 min')
  await plot.trigger('click', { clientX: 40 })
  expect(label()).toBe(false)
  await plot.trigger('keydown', { key: 'ArrowLeft' })
  expect(label()).toContain('30 min')
})
