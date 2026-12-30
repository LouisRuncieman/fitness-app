// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'

const load = async () => {
  vi.resetModules()
  return import('./choices')
}
beforeEach(() => localStorage.clear())

it('starts with every day at 07:30, and remembers changes', async () => {
  const { choices, choose } = await load()
  expect(choices.value).toEqual({ time: '07:30', days: [0, 1, 2, 3, 4, 5, 6] })
  choose({ time: '06:15' })
  choose({ days: [1, 3] })
  expect((await load()).choices.value).toEqual({ time: '06:15', days: [1, 3] })
})

it('allows no days, but falls back from damaged values', async () => {
  const read = async (value: string) => {
    localStorage.setItem('notifications', value)
    return (await load()).choices.value
  }
  expect((await read('{"time":"06:15","days":[]}')).days).toEqual([])
  for (const bad of ['', 'null', '{"time":"25:00","days":"x"}', '{']) {
    expect(await read(bad)).toEqual({ time: '07:30', days: [0, 1, 2, 3, 4, 5, 6] })
  }
})
