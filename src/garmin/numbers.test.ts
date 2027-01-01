import { expect, it } from 'vitest'
import { fitnessDays, hrvDays, loadDays, measureDays, sleepDays, summaryDays, weightDays } from './numbers'

const D = '2026-12-30'

it('takes what it needs from the daily summaries', () => {
  const day = (rest: object) => ({ calendarDate: D, ...rest })
  const full = day({ bodyBattery: { maxValue: 88, minValue: 21, latestValue: 64 }, stress: { avgLevel: 31 }, wellnessChronology: { endTimestampGmt: '2026-12-30T18:05:00.0' } })
  expect([...summaryDays({ data: [full] })]).toEqual([[D, { battery: 88, batteryLow: 21, batteryNow: 64, batteryAt: '2026-12-30T18:05:00.000Z', stress: 31 }]])
  // Not known yet, and a day without the watch.
  expect([...summaryDays({ data: [day({ stress: { avgLevel: -1 }, bodyBattery: null }), { calendarDate: '2026-12-29' }] })]).toEqual([])
})

it('reads the sleep score, HRV status, VO2 max and load', () => {
  expect([...sleepDays([{ calendarDate: D, sleepScores: { overall: { value: 82, qualifierKey: 'GOOD' } } }, { calendarDate: '2026-12-29' }])]).toEqual([[D, { sleepScore: 82 }]])
  expect([...hrvDays({ hrvSummaries: [{ calendarDate: D, status: 'BALANCED' }, { calendarDate: '2026-12-29', status: 'NONE' }] })]).toEqual([[D, { hrvStatus: 'balanced' }]])
  expect([...fitnessDays([{ generic: { calendarDate: D, vo2MaxPreciseValue: 51.3, vo2MaxValue: 51 } }, { cycling: {} }])]).toEqual([[D, { vo2Max: 51.3 }]])
  const activity = (activityTrainingLoad?: number) => ({ startTimeLocal: `${D} 17:01:18`, activityTrainingLoad })
  expect([...loadDays([activity(60.24), activity(30.1), activity()])]).toEqual([[D, { load: 90.3 }]])
})

it('reads the other measurements, and the last weight of each day', () => {
  const full = { calendarDate: D, calories: { burnedActive: 512, burnedTotal: 2400 }, movement: { floorsAscended: { value: 11.6 } }, respiration: { avgValue: 15 }, pulseOx: { avgValue: 96 } }
  expect([...measureDays({ data: [full, { calendarDate: '2026-12-29', calories: { burnedActive: 0 }, pulseOx: null }] })]).toEqual([[D, { calories: 512, floors: 12, breaths: 15, oxygen: 96 }]])
  const at = (timestampGMT: number, weight: number, bodyFat?: number) => ({ calendarDate: D, timestampGMT, weight, bodyFat })
  expect([...weightDays([at(2, 82.349, 18.24), at(1, 83)])]).toEqual([[D, { weight: 82.3, bodyFat: 18.2 }]])
  expect([...weightDays([at(1, 82349)])]).toEqual([[D, { weight: 82.3 }]])
})

it('does not trip over an odd answer', () => {
  for (const read of [summaryDays, sleepDays, hrvDays, fitnessDays, loadDays, measureDays, weightDays]) {
    for (const answer of [undefined, null, '', {}, [null], [1], { data: 'x' }]) expect(read(answer).size).toBe(0)
  }
})
