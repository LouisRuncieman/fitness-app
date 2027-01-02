import { phone } from '../testing/phone'
import { Filesystem } from '@capacitor/filesystem'
import { afterEach, expect, it, vi } from 'vitest'

const { log, refreshLog } = await import('./current')
const { loadProgram } = await import('../program/current')
const { addEntries, forgetLog } = await import('./storage')

const line = (id: string, reps: string) => `\n${JSON.stringify({ id, date: '2026-01-05', logged_at: '2026-01-05T10:00:00Z', raw_text: `Pull-up 1×${reps}`, exercise: { name: 'Pull-up', sets: '1', reps } })}`
const logReads = () => vi.mocked(Filesystem.readFile).mock.calls.filter(([{ path }]) => path === 'log.jsonl').length

afterEach(() => vi.restoreAllMocks())

it('reads the file once, and not again for what it adds itself, tidy-ups included', async () => {
  phone.files.set('log.jsonl', line('a', '5'))
  await loadProgram()
  const read = vi.spyOn(Filesystem, 'readFile')
  await refreshLog()
  await refreshLog()
  await addEntries([JSON.parse(line('b', '10,7,7'))])
  await refreshLog()
  expect(logReads()).toBe(1)
  const shown = log.value!.entries.map(({ exercise }) => `${exercise!.sets}×${exercise!.reps}`)
  expect(shown).toEqual(['1×5', '1×10', '2×7'])
  // And what it holds is what the file says.
  forgetLog()
  await refreshLog()
  expect(log.value!.entries.map(({ exercise }) => `${exercise!.sets}×${exercise!.reps}`)).toEqual(shown)
})

it('reads the file again after an addition that failed, which may have been written in part', async () => {
  phone.files.set('log.jsonl', line('a', '5'))
  forgetLog()
  await refreshLog()
  vi.spyOn(Filesystem, 'appendFile').mockImplementationOnce(async ({ data }) => {
    phone.files.set('log.jsonl', phone.files.get('log.jsonl') + String(data).slice(0, 20))
    throw new Error('No space left.')
  })
  await expect(addEntries([JSON.parse(line('c', '3'))])).rejects.toThrow('No space left.')
  await refreshLog()
  expect([log.value!.entries.map(({ id }) => id), log.value!.unreadable]).toEqual([['a'], 1])
})
