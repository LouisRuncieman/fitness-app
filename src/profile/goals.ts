import { addDays, type ProgramDay } from '../program/program'
import { checker, isTarget, type CheckData, type Progress, type Target } from './targets'

export const TERMS = { short: 'Short term', medium: 'Medium term', long: 'Long term' } as const
export type Term = keyof typeof TERMS

/** Something to train for: a competition, or a goal. */
export interface Goal {
  id: string
  title: string
  /** What the goal is. Those from before version 0.0.86 have only a title, so the user ticks them off. */
  target?: Target
  isCompetition?: true
  /** YYYY-MM-DD. For a goal, when it should be done by. */
  date?: string
  notes?: string
  term?: Term
  /** Ticked off by the user, if it has no target. What the log shows is worked out each time (`check`), so correcting the log corrects the goal. */
  isDone?: true
  /** The first day that counts: the day its target was chosen. */
  since?: string
}

export function isGoal(value: unknown): value is Goal {
  const { id, title, date, notes, term, since } = (value ?? {}) as Record<string, unknown>
  const isText = (field: unknown) => typeof field === 'string'
  return isText(id) && isText(title) && [date, notes, term, since].every((field) => field === undefined || isText(field))
}

const byDate = (a: Goal, b: Goal) => (a.date ?? '9999').localeCompare(b.date ?? '9999')

const isOver = ({ date, isDone }: Goal, today: string) => !!isDone || (date !== undefined && date < today)

/** The soonest first, then those without a date. */
export const competitionsAhead = (goals: Goal[], today: string): Goal[] => goals.filter((goal) => goal.isCompetition && !isOver(goal, today)).sort(byDate)
/** The latest first. */
export const competitionsOver = (goals: Goal[], today: string): Goal[] => goals.filter((goal) => goal.isCompetition && isOver(goal, today)).sort((a, b) => byDate(b, a))

export interface CheckedGoal {
  goal: Goal
  target?: Target
  progress: Progress
  isReached: boolean
}

const order = (term: Term | undefined) => [...Object.keys(TERMS), undefined].indexOf(term)

/** Every goal that is not a competition, with what the log says about it. Short term first, and the soonest first within it. */
export function check(goals: Goal[], data: CheckData): CheckedGoal[] {
  const read = checker(data)
  return goals
    .filter(({ isCompetition }) => !isCompetition)
    .sort((a, b) => order(a.term) - order(b.term) || byDate(a, b))
    .map((goal) => {
      // One from a newer version may be of a kind that this one does not know.
      const target = isTarget(goal.target) ? goal.target : undefined
      const progress = target ? read(target, goal.since) : {}
      return { goal, ...(target && { target }), progress, isReached: !!goal.isDone || progress.reachedOn !== undefined }
    })
}

/** Adds or replaces one. */
export const withGoal = (goals: Goal[], goal: Goal): Goal[] =>
  goals.some(({ id }) => id === goal.id) ? goals.map((other) => (other.id === goal.id ? goal : other)) : [...goals, goal]

export function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000)
}

/** Competitions in the program that are not in the list yet. */
export const suggested = (goals: Goal[], schedule: ProgramDay[], today: string): ProgramDay[] =>
  schedule.filter(({ date, session }) => /\bcompetition$/i.test(session) && date >= today && !goals.some((goal) => goal.date !== undefined && goal.date >= addDays(date, -1) && goal.date <= addDays(date, 1)))
