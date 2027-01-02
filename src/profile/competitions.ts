import type { PlannedExercise } from '../log/exercise'
import { schedule } from '../program/current'
import { addDays, TRAINING_TYPES, type ProgramDay, type TrainingType } from '../program/program'
import { isRun } from '../watch/activity'
import { withGoal, type CompetitionEvent, type EventExercise, type Goal } from './goals'
import { editProfile, profile } from './profile'

/** What another version may have stored in some other way is left out, and stays in the file. */
export const eventsOf = ({ events }: Goal): CompetitionEvent[] =>
  Array.isArray(events) ? events.filter((event) => typeof event?.id === 'string' && typeof event.name === 'string') : []

export const exercisesOf = ({ exercises }: CompetitionEvent): EventExercise[] =>
  Array.isArray(exercises) ? exercises.filter((exercise) => typeof exercise?.id === 'string' && typeof exercise.name === 'string') : []

/** What is ready to log on the day: the exercises of its events. A target time is what was hoped for, so it is not filled in. */
export const plannedOf = (goal: Goal): PlannedExercise[] =>
  eventsOf(goal)
    .flatMap(exercisesOf)
    // One with a result typed in here is done.
    .filter(({ result }) => !Object.values(result ?? {}).some((text) => text?.trim()))
    .map(({ name, target }) => {
      const { time: _, ...fixed } = target ?? {}
      return { name, ...fixed }
    })

export const hasExercises = (goal: Goal) => eventsOf(goal).some((event) => exercisesOf(event).length > 0)

/** Whether anything was typed as a result. */
export const hasResult = (goal: Goal) => eventsOf(goal).some((event) => !!event.result?.trim() || exercisesOf(event).some(({ result }) => Object.values(result ?? {}).some((text) => text?.trim())))

/** A session that is called a competition, such as "ATHX competition". */
const isCalledOne = ({ session }: ProgramDay) => /\bcompetition$/i.test(session)

/** The competition on a day. One that is only in the program has no goal yet, so its id is empty. */
export function competitionOn(goals: Goal[], plan: ProgramDay | undefined, date: string): Goal | undefined {
  const own = goals.find((goal) => goal.isCompetition && goal.date === date)
  if (own || !plan || !isCalledOne(plan)) return own
  // Added with a date that is a day off, it is that one.
  return goals.some((goal) => goal.isCompetition && goal.date !== undefined && goal.date >= addDays(date, -1) && goal.date <= addDays(date, 1)) ? undefined : { id: '', title: plan.session, isCompetition: true, date }
}

const IS_RACE = /\b(marathon|\d+\s?k(m)?\b|parkrun|race|ultra)\b/i

/** The kinds of training it is made of, for its colours. Until they are chosen, they come from its day in the program, or its name. */
export function typesFor({ types, title }: Goal, plan?: ProgramDay): TrainingType[] {
  const chosen = Array.isArray(types) ? TRAINING_TYPES.filter((type) => types.includes(type)) : []
  if (chosen.length > 0) return chosen
  return [plan?.type ?? (isRun(title) || IS_RACE.test(title) ? 'running' : 'conditioning')]
}
export const planFor = ({ date }: Goal) => schedule.value.find((day) => day.date === date)

/** Changes one as it is by now. A detail without a value goes. */
export function editCompetition(id: string, change: Partial<Goal>): void {
  const goal = profile.value.targets?.find((other) => other.id === id)
  if (!goal) return
  const next = Object.fromEntries(Object.entries({ ...goal, ...change }).filter(([, value]) => value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0))) as unknown as Goal
  void editProfile('targets', withGoal(profile.value.targets ?? [], next))
}

/** Returns its id. */
export function addCompetition(title: string, date?: string): string {
  const id = crypto.randomUUID()
  void editProfile('targets', [...(profile.value.targets ?? []), { id, title: title.trim(), isCompetition: true, ...(date && { date }) }])
  return id
}
export const removeCompetition = (id: string) => void editProfile('targets', (profile.value.targets ?? []).filter((goal) => goal.id !== id))
