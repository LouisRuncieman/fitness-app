import { expect, it } from 'vitest'
import { decodeLog, encodeBody, encodeEffort, encodeEntries, encodeNights } from '../log/log'
import { program } from '../program/bundled'
import { widgetData } from './widget'

const TODAY = '2026-12-31'

/**
 * The Java tests draw every widget from this same file, so neither side can change a name alone.
 * After a change that is meant, run `npx vitest run src/widget -u`, and then the Java tests.
 */
it('gives the widgets exactly what their own tests draw', async () => {
  const at = (date: string, more: object) => ({ id: date, date, logged_at: '', raw_text: 'Run', ...more })
  const text =
    encodeEntries([
      at('2026-12-30', { raw_text: 'Squat 3×5 95kg', exercise: { name: 'Squat', sets: '3', reps: '5', weight: '95' } }),
      at(TODAY, { watch: { kind: 'running', seconds: 1651, metres: 5018, heartRate: 152 } }),
    ]) +
    encodeEffort(TODAY, 4) +
    encodeNights([[TODAY, { asleep: 400, from: '2026-12-30T23:00:00Z', to: '2026-12-31T05:40:00Z' }]]) +
    encodeBody([[TODAY, { batteryNow: 64, batteryAt: new Date(`${TODAY}T18:05:00`).toISOString(), sleepScore: 81, steps: 7421, vo2Max: 50.4 }]])
  const days = program.filter(({ date }) => date < '2027-01-03')
  const data = JSON.stringify(widgetData(days, decodeLog(text), TODAY), null, 2)
  await expect(`${data}\n`).toMatchFileSnapshot('../../android/app/src/test/resources/widget.json')
})
