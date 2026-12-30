// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'

const load = async () => {
  vi.resetModules()
  return import('./choices')
}
const usual = { time: '07:30', mode: 'program', restDays: true, lines: true, days: [0, 1, 2, 3, 4, 5, 6] }

beforeEach(() => localStorage.clear())

it('starts with every day at 07:30, and remembers changes', async () => {
  const { choices, choose } = await load()
  expect(choices.value).toEqual(usual)
  choose({ time: '06:15' })
  choose({ mode: 'days', restDays: false, lines: false, days: [1, 3] })
  expect((await load()).choices.value).toEqual({ time: '06:15', mode: 'days', restDays: false, lines: false, days: [1, 3] })
})

it('allows no days, but falls back from damaged values', async () => {
  const read = async (value: string) => {
    localStorage.setItem('notifications', value)
    return (await load()).choices.value
  }
  expect((await read('{"time":"06:15","days":[]}')).days).toEqual([])
  for (const bad of ['', 'null', '{"time":"25:00","days":"x"}', '{']) {
    expect(await read(bad)).toEqual(usual)
  }
})

it('keeps the choice made in version 0.0.16', async () => {
  localStorage.setItem('notifications', '{"time":"06:15","days":[1,3]}')
  expect((await load()).choices.value).toMatchObject({ time: '06:15', mode: 'days', days: [1, 3] })
  localStorage.setItem('notifications', '{"time":"06:15","days":[0,1,2,3,4,5,6]}')
  expect((await load()).choices.value).toEqual({ ...usual, time: '06:15' })
})
