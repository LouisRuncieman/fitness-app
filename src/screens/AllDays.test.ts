// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'

vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: { readFile: () => Promise.reject(new Error('File does not exist.')), writeFile: () => Promise.resolve(), appendFile: () => Promise.resolve() },
}))

it('shows this week in full and the other weeks from Monday to Sunday', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 6))
  const { default: AllDays } = await import('./AllDays.vue')
  const { loadProgram } = await import('../program/current')
  const { refreshLog } = await import('../log/current')
  await loadProgram()
  await refreshLog()
  const wrapper = mount(AllDays, { props: { today: '2027-01-06' } })
  await flushPromises()

  // The week of today, each day with its whole name.
  expect(wrapper.findAll('.tile.is-row')).toHaveLength(7)
  expect(wrapper.find('.tile.is-now').text()).toContain('Run intervals')
  expect(wrapper.find('.tile.is-now .is-today').text()).toBe('Today')
  expect(wrapper.findAll('h3').map((week) => week.text())).toEqual(['Week of 28th Dec 2026', 'Week of 11th Jan', 'Week of 18th Jan'])
  const squares = wrapper.findAll('.tile.is-square')
  expect(squares.slice(6, 9).map((tile) => tile.find('.name').text())).toEqual(['Heavy legs', 'Run', '3 km'])
  // From the Tuesday the program began on, so Monday's place is empty.
  expect(squares).toHaveLength(7 + 6 + 6)

  await squares[6]!.find('button').trigger('click')
  expect(wrapper.emitted('open')).toEqual([['2027-01-11']])
  await wrapper.findAll('button').find((button) => button.text() === 'All programs')!.trigger('click')
  expect(wrapper.emitted('programs')).toHaveLength(1)
  vi.useRealTimers()
})
