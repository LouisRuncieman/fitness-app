import type { Goal } from '../profile/goals'
import { HALF_MARATHON, isTarget, MARATHON, type Subject, type Target } from '../profile/targets'

/** What is chosen and typed in the goal form, as text, so nothing half typed is lost. */
export interface GoalFields {
  subject: Subject | ''
  name: string
  /** For calisthenics. */
  measure: 'reps' | 'hold'
  amount: string
  /** In km, or "other" with the number in `amount`. */
  distance: string
  isTimed: boolean
  hours: string
  minutes: string
  seconds: string
}
export type GoalForm = Goal & { fields?: GoalFields }

export const DISTANCES: Record<string, string> = { 5: '5 km', 10: '10 km', [HALF_MARATHON]: 'Half marathon', [MARATHON]: 'Marathon', other: 'Another distance' }

const EMPTY: GoalFields = { subject: '', name: '', measure: 'reps', amount: '', distance: '5', isTimed: false, hours: '', minutes: '', seconds: '' }

export const isGoalForm = ({ fields }: GoalForm): boolean =>
  fields === undefined || (fields !== null && (Object.keys(EMPTY) as (keyof GoalFields)[]).every((key) => typeof fields[key] === typeof EMPTY[key]))

const clock = (total: number) => ({ hours: total >= 3600 ? String(Math.floor(total / 3600)) : '', minutes: String(Math.floor((total % 3600) / 60)), seconds: total % 60 ? String(total % 60) : '' })

export function fieldsOf(target: Target | undefined): GoalFields {
  if (!isTarget(target)) return EMPTY
  switch (target.kind) {
    case 'lift':
      return { ...EMPTY, subject: 'strength', name: target.name, amount: String(target.kg) }
    case 'run': {
      const isListed = Object.hasOwn(DISTANCES, target.km)
      return { ...EMPTY, subject: 'running', distance: isListed ? String(target.km) : 'other', amount: isListed ? '' : String(target.km), ...(target.seconds && { isTimed: true, ...clock(target.seconds) }) }
    }
    case 'reps':
      return { ...EMPTY, subject: 'calisthenics', name: target.name, amount: String(target.reps) }
    case 'hold':
      return { ...EMPTY, subject: 'calisthenics', name: target.name, measure: 'hold', ...clock(target.seconds) }
    case 'streak':
      return { ...EMPTY, subject: 'training', amount: String(target.days) }
  }
}

/** A number as typed, also with a comma. NaN if it is anything else. */
const number = (text: string) => (/^\s*\d+(?:[.,]\d+)?\s*$/.test(text) ? Number(text.replace(',', '.')) : NaN)
const whole = (text: string) => (Number.isInteger(number(text)) ? number(text) : NaN)

/** Undefined until everything is filled in. */
export function targetOf({ subject, name, measure, amount, distance, isTimed, ...time }: GoalFields): Target | undefined {
  const seconds = whole(time.hours || '0') * 3600 + whole(time.minutes || '0') * 60 + whole(time.seconds || '0')
  const found =
    subject === 'strength'
      ? { kind: 'lift', name, kg: number(amount) }
      : subject === 'running'
        ? { kind: 'run', km: number(distance === 'other' ? amount : distance), ...(isTimed && { seconds }) }
        : subject === 'calisthenics'
          ? measure === 'reps'
            ? { kind: 'reps', name, reps: whole(amount) }
            : { kind: 'hold', name, seconds }
          : { kind: 'streak', days: whole(amount) }
  return subject && isTarget(found) ? found : undefined
}
