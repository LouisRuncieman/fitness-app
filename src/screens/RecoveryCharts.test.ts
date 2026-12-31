// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import type { Night } from '../log/log'
import { addDays } from '../program/program'
import RecoveryCharts from './RecoveryCharts.vue'

const today = '2026-12-31'
const night = (more: Partial<Night> = {}): Night => ({ asleep: 420, from: '', to: '', pulse: 50, ...more })
const open = (last: Night | undefined, earlier = 10) => {
  const nights = new Map(Array.from({ length: earlier }, (_, index) => [addDays(today, -1 - index), night()]))
  if (last) nights.set(today, last)
  return mount(RecoveryCharts, { props: { nights, from: '2026-12-07', today } })
}

it('shows nothing without nights', () => {
  expect(open(undefined, 0).find('.panel').exists()).toBe(false)
})

it('says how last night compares', () => {
  expect(open(night()).text()).toContain('Nothing here says to hold back')
  const tired = open(night({ asleep: 300, pulse: 58 })).text()
  expect(tired).toContain('5 h of sleep, less than usual')
  expect(tired).toContain('58 bpm, higher than usual')
  expect(tired).toContain('More than one sign')
  expect(open(night({ asleep: 170 })).text()).toContain('A very short night')
  expect(open(night(), 2).text()).toContain('After 7 nights')
})

it('leaves out what the watch does not share', () => {
  const text = open(undefined).text()
  expect(text).not.toContain('Last night')
  expect(text).not.toContain('variability')
  expect(text).not.toContain('An average night')
})
