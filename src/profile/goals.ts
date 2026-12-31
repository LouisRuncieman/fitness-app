import { addDays, type ProgramDay } from '../program/program'

/** Something to train for. A competition is one kind. */
export interface Goal {
  id: string
  title: string
  isCompetition?: true
  /** YYYY-MM-DD. */
  date?: string
  notes?: string
  /** What matters most. At most one is. */
  isMain?: true
  isDone?: true
}

export function isGoal(value: unknown): value is Goal {
  const { id, title, date, notes } = (value ?? {}) as Record<string, unknown>
  const isText = (field: unknown) => typeof field === 'string'
  return isText(id) && isText(title) && (date === undefined || isText(date)) && (notes === undefined || isText(notes))
}

/** Reached, or its day has passed. */
export const isOver = ({ date, isDone }: Goal, today: string) => !!isDone || (date !== undefined && date < today)

/** The soonest first, then those without a date. */
export const upcoming = (goals: Goal[], today: string): Goal[] =>
  goals.filter((goal) => !isOver(goal, today)).sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))

/** The latest first. */
export const past = (goals: Goal[], today: string): Goal[] => goals.filter((goal) => isOver(goal, today)).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))

/** What to show on Home: the next one with a date, and the main one. */
export function goalsAhead(goals: Goal[], today: string): Goal[] {
  const ahead = upcoming(goals, today)
  const next = ahead.find(({ date }) => date)
  const main = ahead.find(({ isMain }) => isMain)
  return [...new Set([next, main])].filter((goal) => goal !== undefined)
}

/** Adds or replaces one. A new main goal takes over from the old one. */
export function withGoal(goals: Goal[], goal: Goal): Goal[] {
  const others = goals.map((other) => {
    if (!goal.isMain || !other.isMain) return other
    const { isMain: _, ...rest } = other
    return rest
  })
  return others.some(({ id }) => id === goal.id) ? others.map((other) => (other.id === goal.id ? goal : other)) : [...others, goal]
}

export function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000)
}

/** Competitions in the program that are not a goal yet. */
export const suggested = (goals: Goal[], schedule: ProgramDay[], today: string): ProgramDay[] =>
  schedule.filter(({ date, session }) => /\bcompetition$/i.test(session) && date >= today && !goals.some((goal) => goal.date !== undefined && goal.date >= addDays(date, -1) && goal.date <= addDays(date, 1)))
