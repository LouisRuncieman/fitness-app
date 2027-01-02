import { expect, it } from 'vitest'
import { createEntry, type LogEntry } from '../log/log'
import { amountsText, resultOf } from './results'

const run = (id: string, metres: number, seconds: number): LogEntry => ({ id, date: '2027-04-04', logged_at: '', raw_text: 'Run', watch: { kind: 'running', metres, seconds } })
const lift = (id: string, reps: string, weight: string) => createEntry(id, '2027-04-04', new Date(), { name: 'Squat', reps, weight })

it('takes the run closest to the distance of the event, and none that is nowhere near', () => {
  const race = { id: 'a', name: 'Run', target: { distance: '10 km' } }
  expect(resultOf(race, [run('w', 1500, 600), run('r', 10050, 2700)])).toEqual({ distance: '10.05 km', time: '45:00' })
  expect(resultOf(race, [run('w', 1500, 600)])).toEqual({})
})

it('fills in a lift only where it is clear, and keeps what was typed', () => {
  const squat = { id: 'a', name: 'Squat', target: { reps: '3' } }
  expect(resultOf(squat, [lift('1', '5', '60'), lift('2', '3', '100'), lift('3', '3', '110')])).toEqual({ reps: '3', weight: '110' })
  expect(resultOf({ id: 'a', name: 'Squat' }, [lift('1', '5', '60'), lift('2', '3', '100')])).toEqual({})
  expect(resultOf({ ...squat, result: { weight: '120' } }, [lift('2', '3', '100')])).toEqual({ weight: '120' })
})

it('says a distance in the exercise’s own unit, as the log does', () => {
  expect([amountsText('Run', { distance: '3' }), amountsText('Rowing Machine', { distance: '500' })]).toEqual(['3 km', '500 m'])
})
