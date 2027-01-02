import { phone } from '../testing/phone'
import { Filesystem } from '@capacitor/filesystem'
import { afterEach, expect, it, vi } from 'vitest'

const { log, refreshLog } = await import('./current')
const { loadProgram } = await import('../program/current')

const line = (id: string, reps: string) => `\n${JSON.stringify({ id, date: '2026-01-05', logged_at: '2026-01-05T10:00:00Z', raw_text: `Pull-up 1×${reps}`, exercise: { name: 'Pull-up', sets: '1', reps } })}`
const logReads = () => vi.mocked(Filesystem.readFile).mock.calls.filter(([{ path }]) => path === 'log.jsonl').length

afterEach(() => vi.restoreAllMocks())

it('reads the log once when there is nothing to tidy, and once more for each tidy-up that wrote', async () => {
  phone.files.set('log.jsonl', line('a', '5'))
  await loadProgram()
  await refreshLog()
  const read = vi.spyOn(Filesystem, 'readFile')
  await refreshLog()
  expect(logReads()).toBe(1)
  read.mockClear()
  phone.files.set('log.jsonl', phone.files.get('log.jsonl') + line('b', '10,7,7'))
  await refreshLog()
  expect(logReads()).toBe(2)
  expect(log.value!.entries.map(({ exercise }) => `${exercise!.sets}×${exercise!.reps}`)).toEqual(['1×5', '1×10', '2×7'])
})
