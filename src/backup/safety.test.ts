// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { addLater, mergeLog } from './merge'
import { isLogWhole } from './safety'

const line = (value: unknown) => `\n${JSON.stringify(value)}`
const DATES = ['2026-12-28', '2026-12-29', '2026-12-30']
const plan = (session: string) => ({ session, type: 'running', effort: 'hard', goal: '', minimum: '', exercises: [] })

/** A log as the app could have written it, always the same for the same seed. */
function randomLog(seed: number, start = ''): string {
  let state = seed
  const pick = (count: number) => {
    state = (state * 48271) % 2147483647
    return state % count
  }
  let text = start
  for (let i = 0; i < 8; i++) {
    const [date, id, version] = [DATES[pick(3)]!, `e${pick(3)}`, pick(9)]
    const watch = { kind: 'running', seconds: 1200 + pick(3) * 60, ...(pick(2) && { heartRate: 120 + pick(3) }) }
    text += line(
      [
        { id, date, logged_at: `2026-12-30T10:0${version}:00Z`, raw_text: `v${version}`, exercise: { name: `v${version}` } },
        { id: `watch-${pick(2)}`, date, logged_at: '', raw_text: 'Run', watch, ...(pick(2) && { exercise: { name: '', rpe: String(version) } }) },
        { deleted: id },
        { effort: date, rpe: pick(4) === 0 ? null : version + 1 },
        { night: date, asleep: 400 + version, from: '2026-12-29T23:00:00Z', to: '2026-12-30T06:00:00Z', ...(pick(2) && { hrv: 50 + version }) },
        { body: date, steps: 1000 * version, ...(pick(2) && { load: version }) },
        { plan: date, day: { date, ...plan('Old') }, ...(pick(2) && { edited: { date, ...plan(`x${version}`) } }) },
        { order: date, ids: [id] },
      ][pick(8)],
    )
  }
  return text
}

it('is not alarmed by any restore, also when more is logged after it', () => {
  const alarms: number[] = []
  for (let seed = 1; seed <= 400; seed++) {
    const [before, backup] = [randomLog(seed), randomLog(seed + 1000)]
    for (const planned of ['', '2026-12-30']) {
      const after = mergeLog(before, backup, planned)
      if (![after, randomLog(seed + 2000, after), addLater(after, randomLog(seed + 3000))].every((now) => isLogWhole(before, now))) alarms.push(seed)
    }
  }
  expect(alarms).toEqual([])
})

it('notices anything lost from a log that was cut short, also when more is logged after it', () => {
  const entry = (raw_text: string) => ({ id: 'a', date: DATES[0], logged_at: '2026-12-28T10:00:00Z', raw_text, exercise: { name: raw_text } })
  const start = line(entry('Squat'))
  for (const lost of [{ ...entry('Squat 100kg'), edited_at: '2026-12-28T11:00:00Z' }, { effort: DATES[0], rpe: 7 }, { order: DATES[0], ids: ['a'] }]) {
    for (const now of [start, start + line({ body: DATES[1], steps: 9 })]) expect([lost, isLogWhole(start + line(lost), now)]).toEqual([lost, false])
  }
})
