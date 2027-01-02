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

it('moves along with a finger sliding sideways, where it is asked to', async () => {
  const points = [10, 20, 30, 40].map((value) => ({ label: `${value}:00`, value, text: `${value} bpm` }))
  const wrapper = mount(TrendChart, { props: { title: 'Heart', kind: 'line', points, ends: ['Start', 'End'], format: String, summary: 'highest', peak: '44 bpm' } })
  const plot = wrapper.find('[role=slider]')
  plot.element.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100)
  const label = () => wrapper.find('.plot-value').exists() && wrapper.find('.plot-value').text()
  expect(wrapper.find('.headline').text()).toBe('44 bpm')

  // A finger going down the page picks nothing, even as it drifts sideways.
  await plot.trigger('pointerdown', { clientX: 10, clientY: 0 })
  await plot.trigger('pointermove', { clientX: 20, clientY: 40 })
  expect(label()).toBe(false)
  await plot.trigger('pointercancel')

  await plot.trigger('pointerdown', { clientX: 10 })
  await plot.trigger('pointermove', { clientX: 60 })
  expect(label()).toContain('30 bpm')
  await plot.trigger('pointermove', { clientX: 90 })
  expect(label()).toContain('40 bpm')
  await plot.trigger('pointerup')
  // The click a mouse adds leaves it picked.
  await plot.trigger('click', { clientX: 90 })
  expect(label()).toContain('40 bpm')
})
