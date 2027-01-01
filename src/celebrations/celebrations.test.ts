import { bestDue, expect, it } from 'vitest'
import { addDays } from '../program/program'
import { celebrationDue, celebrationOn, goalDue } from './celebrations'

const TODAY = '2026-12-30'
/** One sign a day, up to today: x is done, o is started, - is nothing. */
const log = (days: string) =>
  [...days].flatMap((day, i) => {
    const date = addDays(TODAY, i - days.length + 1)
    return day === '-' ? [] : [{ id: date, date, logged_at: '', raw_text: 'x', watch: { kind: 'running', seconds: day === 'x' ? 900 : 60 } }]
  })
const on = (days: string) => {
  const found = celebrationOn(log(days), TODAY)
  return found && `${found.kind} ${found.days}`
}
const x = (days: number) => 'x'.repeat(days)

it('celebrates each length of a streak once, not every week', () => {
  const reached = Array.from({ length: 366 }, (_, i) => i + 1).filter((days) => on(x(days)))
  expect(reached).toEqual([7, 30, 91, 182, 273, 365])
})

it('celebrates getting going after one missed day, and still the week', () => {
  expect([on('xxxx-xx'), on('xxxx-xxx'), on('xxxxoxxx'), on('xxxx-xxxx'), on(`xxxx-${x(7)}`)]).toEqual([undefined, 'again 3', 'again 3', undefined, 'streak 7'])
})

it('has a big one for a full week after a rough patch', () => {
  const rough = 'xxx-xxx-xxx-'
  expect([on(`${rough}xxx`), on(`${rough}${x(7)}`), on(`${rough}${x(30)}`)]).toEqual([undefined, 'back 7', 'streak 30'])
  expect(celebrationOn(log(`${rough}${x(7)}`), TODAY)).toMatchObject({ kind: 'back', big: true })
  // The first miss was more than two weeks before the streak.
  expect(on(`x-${x(13)}-${x(7)}`)).toBe('streak 7')
  expect(on(`x-${x(12)}-${x(7)}`)).toBe('back 7')
})

it('does not count days before the log as missed, nor today before it is over', () => {
  expect([on('xxx'), on('-xxx')]).toEqual([undefined, undefined])
  expect(celebrationDue(log(`${x(7)}-`), TODAY, [])?.id).toBe('7-2026-12-23')
})

it('leaves out what was seen, and what was reached longer ago', () => {
  expect(celebrationDue(log(x(7)), TODAY, [])?.id).toBe('7-2026-12-24')
  expect(celebrationDue(log(x(7)), TODAY, ['7-2026-12-24'])).toBeUndefined()
  expect(celebrationDue(log(x(9)), TODAY, [])).toBeUndefined()
  expect(celebrationDue(log(`${x(7)}--`), TODAY, [])).toBeUndefined()
})

it('celebrates a goal the log shows was reached, once, and while it is news', () => {
  const reached = (reachedOn?: string, more = {}) => [{ goal: { id: 'a', title: 'Deadlift 200 kg', ...more }, target: { kind: 'lift' as const, name: 'Deadlift', kg: 200 }, progress: { ...(reachedOn && { reachedOn }) }, isReached: true }]
  expect(goalDue(reached('2026-12-30'), '2026-12-31', [])).toMatchObject({ id: 'goal-a-Deadlift 200 kg', kind: 'goal', name: 'Deadlift 200 kg', type: 'powerlifting' })
  expect(goalDue(reached('2026-12-30'), '2026-12-31', ['goal-a-Deadlift 200 kg'])).toBeUndefined()
  // It was raised since.
  expect(goalDue(reached('2026-12-30'), '2026-12-31', ['goal-a-Deadlift 180 kg'])).toBeDefined()
  expect(goalDue(reached('2026-12-01'), '2026-12-31', [])).toBeUndefined()
  expect(goalDue(reached('2026-12-30', { isDone: true }), '2026-12-31', [])).toBeUndefined()
})

it('celebrates the whole program first, and then not the minimum for the same day', () => {
  const schedule = Array.from({ length: 7 }, (_, i) => ({ date: addDays(TODAY, -i), session: 'x', goal: '', minimum: '', type: 'running' as const, exercises: [] }))
  const ticks = (days: number) => schedule.slice(0, days).map(({ date }) => ({ id: `program-${date}`, date, logged_at: '', raw_text: 'Whole program done', program: true as const }))
  const due = (entries: Parameters<typeof celebrationDue>[0], seen: string[] = []) => {
    const found = celebrationDue(entries, TODAY, seen, schedule)
    return found && `${found.kind} ${found.days} ${found.big}`
  }
  expect(due(ticks(3))).toBe('program 3 true')
  expect(due(ticks(2))).toBeUndefined()
  const week = [...log(x(7)), ...ticks(7)]
  expect(due(week)).toBe('program 7 true')
  expect(due(week, [`program-7-${addDays(TODAY, -6)}`])).toBeUndefined()
  expect(due(log(x(7)))).toBe('streak 7 false')
})

it('cheers an exercise once a day, for its weight or for a set of it', () => {
  const heavy = { id: 'best-squat-2027-01-01', name: 'Squat 105 kg' }
  const set = { id: 'best-squat in a set-2027-01-01', name: 'Squat 5×85 kg' }
  expect(bestDue([set], [])?.id).toBe(heavy.id)
  expect(bestDue([heavy, set], [heavy.id])).toBeUndefined()
})
