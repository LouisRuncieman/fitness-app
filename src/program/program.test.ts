import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseCsv } from '../csv'
import { program } from './bundled'
import { localDate, lookUp, parseProgram, fromToday, addDays } from './program'

const HEADER = 'Date,Day,Session,Goal session,15-minute minimum,Type,Effort'

describe('parseCsv', () => {
  it('handles quoted commas, quotes and line breaks', () => {
    expect(parseCsv('a,"b, c","say ""go""","x\ny"\r\n1,2,,4\n')).toEqual([
      ['a', 'b, c', 'say "go"', 'x\ny'],
      ['1', '2', '', '4'],
    ])
  })

  it('ignores a byte order mark and blank lines', () => {
    expect(parseCsv('\uFEFFa,b\n\n1,2')).toEqual([['a', 'b'], ['1', '2']])
  })
})

describe('the bundled program', () => {
  it('has one complete row for every day from 29 December to 23 January', () => {
    expect(program).toHaveLength(26)
    program.forEach((day, i) => {
      expect(day.date).toBe(localDate(new Date(2026, 11, 29 + i)))
      expect(day.session && day.goal && day.minimum).toBeTruthy()
    })
  })

  it('keeps commas and × and drops the labels', () => {
    expect(program[0]).toEqual({
      date: '2026-12-29',
      session: 'Squat',
      shortName: 'Squat',
      goal: 'squat 3×5 at 90–100kg, RPE 6. If tired, use 90kg. Rest 2–3 min.',
      minimum: '15 min: warm up with light squats, then 1–2 sets of 5 at 90kg.',
      minimumExercise: 'Squat technique, 1–2 work sets',
      type: 'powerlifting',
      exercises: [{ name: 'Squat', sets: '3', reps: '5', weight: '90–100', rpe: '6' }],
    })
  })
})

describe('parseProgram', () => {
  it('rejects a missing column or a bad date', () => {
    expect(() => parseProgram('Date,Session\n2026-12-29,Squat')).toThrow('Goal session')
    expect(() => parseProgram(`${HEADER}\n29/12/2026,Tue,Squat,g,m,yoga,1`)).toThrow('29/12/2026')
    expect(() => parseProgram(`${HEADER}\n2026-12-29,Tue,Squat,g,m,golf,1`)).toThrow('golf')
    // Older files have a column for how hard a day is, which is not used any more.
    expect(parseProgram(`${HEADER}\n2026-12-29,Tue,Squat,g,m,yoga,3`)).toEqual(parseProgram(`${HEADER.replace(',Effort', '')}\n2026-12-29,Tue,Squat,g,m,yoga`))
  })

  it('explains the mistakes a written program is likely to have', () => {
    const row = (text: string) => () => parseProgram(`${HEADER}\n${text}`)
    expect(row('2027-02-31,Wed,Squat,g,m,yoga,1')).toThrow('invalid date')
    expect(row('2026-12-29,Wed,Squat,g,m,yoga,1')).toThrow('is Wed, but it is Tue')
    expect(row('2026-12-29,Tue,Squat,3x5, easy,m,yoga,1')).toThrow('too many commas')
    expect(row('2026-12-29,Tue,,g,m,yoga,1')).toThrow('no session name')
    expect(row('2026-12-29,Tue,A,g,m,yoga,1\n2026-12-29,Tue,B,g,m,yoga,1')).toThrow('twice')
    // The inches of a box must not swallow the days after it.
    expect(row('2026-12-29,Tue,A,24" box,m,yoga,1\n2026-12-30,Wed,B,12" box,m,yoga,1')()).toMatchObject([{ goal: '24" box' }, { goal: '12" box' }])
    expect(row('2026-12-29,Tue,A,"24" box, easy",m,yoga,1')).toThrow('quotes are wrong')
    expect(row('2026-12-29,Tue,A,"24,m,yoga,1')).toThrow('never closed')
    expect(row('2026-12-29,Tue,A,g,m,yoga,1\n,,,,,,\n  \n')()).toHaveLength(1)
    expect(parseProgram(`${HEADER.replaceAll(',', ';')}\n2026-12-29;Tue;A;g, h;m;yoga;1`)).toMatchObject([{ goal: 'g, h' }])
    expect(parseProgram(`${HEADER},Exercises\n2026-12-29,Tue,A,g,m,yoga,1,"Squat 3x5\nPlank"`)[0]!.exercises).toHaveLength(2)
    expect(row('2026-12-29, Tuesday ,A,g,m, Yoga , 1 ')()).toMatchObject([{ type: 'yoga' }])
  })
})

describe('lookUp', () => {
  it('finds the first, a middle and the last day', () => {
    for (const [date, session] of [
      ['2026-12-29', 'Squat'],
      ['2027-01-01', 'S2OH technique + upper'],
      ['2027-01-23', 'ATHX competition'],
    ] as const) {
      expect(lookUp(program, date)).toMatchObject({ kind: 'session', day: { date, session } })
    }
  })

  it('reports days outside the program', () => {
    expect(lookUp(program, '2026-12-28')).toMatchObject({ kind: 'before', firstDay: { date: '2026-12-29' } })
    expect(lookUp(program, '2027-01-24')).toMatchObject({ kind: 'after', lastDay: { date: '2027-01-23' } })
  })

  it('reports a missing day and an empty program', () => {
    const gappy = parseProgram(`${HEADER}\n2027-01-03,Sun,B,g,m,yoga,1\n2027-01-01,Fri,A,g,m,yoga,1`)
    expect(lookUp(gappy, '2027-01-02')).toEqual({ kind: 'gap' })
    expect(lookUp([], '2027-01-02')).toEqual({ kind: 'empty' })
  })
})

describe('localDate', () => {
  afterEach(() => vi.unstubAllEnvs())

  it.each(['Pacific/Auckland', 'America/Los_Angeles', 'Europe/London'])('uses the local day in %s', (zone) => {
    vi.stubEnv('TZ', zone)
    expect(localDate(new Date(2027, 0, 5, 0, 1))).toBe('2027-01-05')
    expect(localDate(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05')
  })
})

it('says how far a day is from today', () => {
  const from = (days: number) => fromToday(addDays('2026-12-30', days), '2026-12-30')
  expect([0, 1, 2, 7, 8, 10, 14].map(from)).toEqual(['Today', 'Tomorrow', '+2 days', '+1 week', '+1 week, 1 day', '+1 week, 3 days', '+2 weeks'])
  expect([-1, -2, -7, -10].map(from)).toEqual(['Yesterday', '2 days ago', '1 week ago', '1 week, 3 days ago'])
  // The further off, the coarser: weeks up to twenty, then months, then years and months.
  const on = (date: string) => fromToday(date, '2027-01-02')
  expect(['2026-08-16', '2026-08-15', '2026-03-01', '2026-01-02', '2024-10-20', '2025-01-03', '2027-11-05'].map(on)).toEqual(['19 weeks, 6 days ago', '4 months ago', '10 months ago', '1 year ago', '2 years, 2 months ago', '1 year, 11 months ago', '+10 months'])
})
