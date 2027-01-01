import { expect, it, vi } from 'vitest'
import type { LogEntry } from '../log/log'
import { program } from './bundled'
import { cleanCsv } from './import'
import { createPack, programCsv, type PackData } from './pack'
import { parseProgram } from './program'

vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Encoding: {}, Filesystem: {} }))

const TODAY = '2026-12-31'
const entry = (date: string, raw_text: string, more: Partial<LogEntry> = {}): LogEntry => ({ id: raw_text, date, logged_at: '', raw_text, ...more })
const profile = { goals: 'Total 500 kg\nby June', squatKg: '140', benchPressKg: '', deadliftKg: '', overheadPressKg: '', run5km: '', run10km: '', maxHeartRate: '', bodyweightKg: '', equipment: '', injuries: 'Left knee', coaches: '', other: '', targets: [{ id: 'a', title: 'ATHX', isCompetition: true as const, date: '2027-03-06', notes: 'Team of two' }, { id: 'b', title: 'Over', isCompetition: true as const, date: '2020-01-01' }, { id: 'c', title: 'Squat 100 kg', term: 'short' as const, target: { kind: 'lift' as const, name: 'Squat', kg: 100 } }, { id: 'd', title: 'Squat 80 kg', target: { kind: 'lift' as const, name: 'Squat', kg: 80 } }] }
const data: PackData = {
  profile,
  entries: [entry('2026-12-29', 'Squat 3×5 90kg · RPE 8'), entry('2026-12-30', 'Run 5.02 km · 27:31', { watch: { kind: 'running', seconds: 1651 }, exercise: { name: '', rpe: '6', notes: 'windy' } })],
  plans: new Map([['2026-12-29', { day: program[0]!, edited: { ...program[0]!, session: 'Light squat' } }]]),
  efforts: new Map([['2026-12-30', 6]]),
  program,
  today: TODAY,
}
const next = { kind: 'next', from: '2027-01-24', to: '2027-02-20', wishes: 'More\nrunning' } as const

it('puts what was done next to what was planned', () => {
  const text = createPack(data, next)
  expect(text).toContain('from 2027-01-24 Sun to 2027-02-20 Sat')
  expect(text).toMatch(/windy\n- How hard the whole session was: RPE 6\n/)
  expect(text).toContain('- What I want: More / running')
  expect(text).toContain('- Competition: ATHX (on 2027-03-06 Sat). Team of two\n- Goal: Squat 100 kg (short term, best so far: 90 kg, Tue 29th Dec)\n- What I want from training: Total 500 kg / by June\n- Best squat: 140 kg\n- Injuries or limits: Left knee')
  expect(text).toMatch(/2026-12-29 Tue\n- Planned: Squat \(weight training, big day\).*Exercises: Squat 3×5 90–100kg · RPE 6\. Minimum: .*\n- I changed it to: Light squat.*\n- Done: Squat 3×5 90kg · RPE 8/)
  expect(text).toContain('- Done: Run 5.02 km · 27:31 · RPE 6 · windy')
  // Today is not over.
  expect(text).not.toContain('2026-12-31 Thu\n')
})

it('says what was not logged, and asks when it knows nothing', () => {
  expect(createPack({ ...data, today: '2027-01-02' }, next)).toMatch(/2026-12-31 Thu\n- Planned: Upper \+ core.*\n- Done: nothing logged/)
  const { targets: _, ...rest } = profile
  const empty = Object.fromEntries(Object.keys(rest).map((key) => [key, ''])) as typeof rest
  const text = createPack({ ...data, profile: empty, entries: [], plans: new Map(), program: [] }, next)
  expect(text).toContain('Nothing is logged yet.')
  expect(text).toContain('My profile is empty.')
  expect(text).not.toContain('planned from tomorrow')
})

it('exports a program as it was', () => {
  expect(parseProgram(programCsv(program))).toEqual(program)
})

it('gives an example and the days left that the import accepts', () => {
  const blocks = [...createPack(data, { ...next, kind: 'rest' }).matchAll(/```\n[\s\S]*?```/g)].map(([block]) => parseProgram(cleanCsv(block)))
  expect(blocks).toHaveLength(2)
  expect(blocks[0]).toEqual(program.filter(({ date }) => date >= TODAY))
  // Once today is done, it is no longer open.
  const done = createPack({ ...data, entries: [entry(TODAY, 'Run', { watch: { kind: 'running', seconds: 1800 } })] }, { ...next, kind: 'rest' })
  expect(done).toContain('planned from tomorrow')
  expect(blocks[1]![0]!.exercises).toMatchObject([{ name: 'Squat', weight: '95' }, { name: 'Plank' }])
})
