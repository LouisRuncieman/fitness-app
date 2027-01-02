import { addDays, type ProgramDay, type TrainingType } from '../program/program'
import { checker, isTarget, type CheckData, type Progress, type Target } from './targets'

export const TERMS = { short: 'Short term', medium: 'Medium term', long: 'Long term' } as const
export type Term = keyof typeof TERMS

/** A part of a competition, in the user's own words. */
/** The numbers of an exercise in an event, as they are typed in the log. */
export type Amounts = Partial<Record<'sets' | 'reps' | 'weight' | 'time' | 'distance' | 'calories', string>>
export interface EventExercise {
  id: string
  name: string
  target?: Amounts
  /** Only what the user typed. */
  result?: Amounts
}

export interface CompetitionEvent {
  id: string
  name: string
  /** Such as "under 22 min". */
  target?: string
  result?: string
  /** What it is made of, in order. `target` and `result` are then for the event as a whole. */
  exercises?: EventExercise[]
}

/** Something to train for: a competition, or a goal. */
export interface Goal {
  id: string
  title: string
  /** What the goal is. Those from before version 0.0.86 have only a title, so the user ticks them off. */
  target?: Target
  isCompetition?: true
  /** Of a competition: the kinds of training in it, where and when, who with, and its events. Read these with `competitions.ts`. */
  types?: TrainingType[]
  place?: string
  /** HH:MM */
  start?: string
  team?: string
  events?: CompetitionEvent[]
  /** YYYY-MM-DD. For a goal, when it should be done by. */
  date?: string
  notes?: string
  term?: Term
  /** Ticked off by the user, if it has no target. What the log shows is worked out each time (`check`), so correcting the log corrects the goal. */
  isDone?: true
  /** When the user ticked it off. */
  doneOn?: string
  /** The day it was set, and the first day that counts. Unknown for some from before version 0.0.87. */
  since?: string
}

export function isGoal(value: unknown): value is Goal {
  const { id, title, date, notes, term, since, doneOn } = (value ?? {}) as Record<string, unknown>
  const isText = (field: unknown) => typeof field === 'string'
  return isText(id) && isText(title) && [date, notes, term, since, doneOn].every((field) => field === undefined || isText(field))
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
  /** By the log, or else by the user. */
  reachedOn?: string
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
      const reachedOn = progress.reachedOn ?? (goal.isDone ? goal.doneOn : undefined)
      return { goal, ...(target && { target }), progress, isReached: !!goal.isDone || progress.reachedOn !== undefined, ...(reachedOn && { reachedOn }) }
    })
}

/** By the year they were set in, the latest first. Without a year come those of which that is not known. */
export function goalsByYear(goals: CheckedGoal[]): { year?: string; list: CheckedGoal[] }[] {
  const years = [...new Set(goals.map(({ goal }) => goal.since?.slice(0, 4)))].sort((a, b) => (b ?? '').localeCompare(a ?? ''))
  return years.map((year) => ({
    ...(year && { year }),
    list: goals.filter(({ goal }) => goal.since?.slice(0, 4) === year).sort((a, b) => (b.goal.since ?? '').localeCompare(a.goal.since ?? '')),
  }))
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
