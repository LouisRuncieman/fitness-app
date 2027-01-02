// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'

const line = (date: string) => JSON.stringify({ id: date, date, logged_at: '', raw_text: 'Squat', exercise: { name: 'Squat' } })
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: { readFile: ({ path }: { path: string }) => (path === 'log.jsonl' ? Promise.resolve({ data: `${line('2022-03-01')}\n${line('2024-05-01')}\n` }) : Promise.reject(new Error('File does not exist.'))) },
}))

it('offers no year that is empty', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 2))
  const { default: AllDays } = await import('./AllDays.vue')
  const { refreshLog } = await import('../log/current')
  const wrapper = mount(AllDays, { props: { today: '2027-01-02' } })
  await refreshLog()
  await flushPromises()
  const press = async (text: string) => wrapper.findAll('button').find((button) => button.text() === text)!.trigger('click')
  const texts = (group: string) => wrapper.findAll(`[aria-label=${group}] button`).map((button) => button.text())
  await wrapper.findAll('input[name=scope]')[1]!.trigger('change')
  await press(wrapper.find('[aria-expanded]').text())
  await press('Everything')
  await press(wrapper.find('[aria-expanded]').text())
  expect(texts('Year').filter((year) => year !== '2026')).toEqual(['Everything', '2022', '2024', '2027'])
  await press('2022')
  expect(texts('Month')[0]).toEqual('Mar')
  await press('Everything')
  expect(wrapper.text()).not.toContain('2023')
  vi.useRealTimers()
})
