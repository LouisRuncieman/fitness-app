import { beforeEach, expect, it, vi } from 'vitest'

let file = ''
vi.mock('@capacitor/filesystem', () => ({
  Directory: {},
  Encoding: {},
  Filesystem: { readFile: async () => ({ data: file }), appendFile: async ({ data }: { data: string }) => void (file += data) },
}))

const { doublesIn, keepOne } = await import('./doubles')
const { forgetLog, readLog } = await import('../log/storage')

const typed = (date: string, more = {}) => ({ id: `typed-${date}`, date, logged_at: '', raw_text: 'Workout 60 min', summary: true, exercise: { name: 'Workout', time: '60', ...more } })
const watch = (date: string) => ({ id: `watch-${date}`, date, logged_at: '', raw_text: 'Strength', watch: { kind: 'strengthTraining', seconds: 2880 } })
const lift = { id: 'lift', date: '2026-03-01', logged_at: '', raw_text: 'Squat', exercise: { name: 'Squat' } }

beforeEach(() => {
  forgetLog()
  file = [typed('2026-03-01', { rpe: '7', notes: 'hard' }), watch('2026-03-01'), lift, typed('2026-03-02'), watch('2026-03-02'), typed('2026-03-03')].map((entry) => JSON.stringify(entry) + '\n').join('')
})

it('finds the days with a typed time and one from the watch', async () => {
  expect(doublesIn((await readLog()).entries).map(({ date }) => date)).toEqual(['2026-03-02', '2026-03-01'])
})

it('keeps the watch and moves the RPE and notes over, or keeps what was typed', async () => {
  await keepOne(['2026-03-01 gym'], 'watch')
  await keepOne(['2026-03-02 gym'], 'typed')
  const { entries } = await readLog()
  expect(entries.map(({ id }) => id).sort()).toEqual(['lift', 'typed-2026-03-02', 'typed-2026-03-03', 'watch-2026-03-01'])
  expect(entries.find(({ id }) => id === 'watch-2026-03-01')).toMatchObject({ exercise: { rpe: '7', notes: 'hard' }, watch: { seconds: 2880 } })
  expect(doublesIn(entries)).toEqual([])
})

it('leaves a run beside a typed gym session, and gives the longest workout what was typed', async () => {
  const run = { ...watch('2026-04-01'), id: 'run', watch: { kind: 'running', seconds: 1800 } }
  const warmUp = { ...watch('2026-04-02'), id: 'warm-up', watch: { kind: 'strengthTraining', seconds: 300 } }
  file = [typed('2026-04-01'), run, warmUp, watch('2026-04-02'), typed('2026-04-02', { name: 'Gym', rpe: '8', distance: '2 km' })].map((entry) => JSON.stringify(entry) + '\n').join('')
  const found = doublesIn((await readLog()).entries)
  expect(found.map(({ key }) => key)).toEqual(['2026-04-02 gym'])
  await keepOne(found.map(({ key }) => key), 'watch')
  const { entries } = await readLog()
  expect(entries.map(({ id }) => id).sort()).toEqual(['run', 'typed-2026-04-01', 'warm-up', 'watch-2026-04-02'])
  expect(entries.find(({ id }) => id === 'watch-2026-04-02')!.exercise).toMatchObject({ rpe: '8', notes: '2 km' })
  expect(entries.find(({ id }) => id === 'warm-up')!.exercise).toBeUndefined()
})

it('keeps both where only what was typed knows how far the run was', async () => {
  const run = { ...watch('2026-05-01'), watch: { kind: 'runningTreadmill', seconds: 1800 } }
  file = [typed('2026-05-01', { distance: '5 km' }), run].map((entry) => JSON.stringify(entry) + '\n').join('')
  expect(doublesIn((await readLog()).entries)).toEqual([])
})
