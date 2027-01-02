import { sameExercise, type PlannedExercise } from '../log/exercise'
import { exerciseOf, programProgress } from '../log/history'
import { libraryName } from '../log/library'
import type { LogEntry } from '../log/log'
import { bareExercise } from '../program/bare'
import type { ProgramDay } from '../program/program'
import settings from '../settings.json'
import { isRun } from './activity'

/** Days before this were done by time alone, and stay so. */
const FROM = '2027-01-02'

/** "Shoulder to overhead" is any way of getting the bar there. */
const ALSO: Record<string, string[]> = {
  'Pull-up': ['Weighted Pull-up'],
  'Chin-up': ['Weighted Chin-up'],
  Dip: ['Weighted Dip'],
  'Shoulder to Overhead': ['Overhead Press', 'Push Press', 'Push Jerk', 'Split Jerk', 'Split Jerk Drills', 'Jerk Press'],
}
const covers = (needed: string, done: string) => [needed, ...(ALSO[needed] ?? [])].some((name) => sameExercise(name, done))

const textOf = (plan: ProgramDay) => bareExercise(plan)?.split(',')[0]!.trim() ?? ''
const isOneOf = (text: string) => /^(light|metcon)\b/i.test(text)
/** The lifts a wording names, undefined for one the app does not know. */
const liftsIn = (text: string) =>
  text
    .replace(/\btechnique\b/i, '')
    .split(/\s+and\s+/i)
    .map((part) => libraryName(part.trim()))

/** A short stretch after a run is not the day's yoga. */
const yogaSeconds = (entries: LogEntry[]) => entries.reduce((sum, { watch }) => sum + (watch?.kind === 'yoga' ? watch.seconds : 0), 0)

/*
 * A program that names no minimum exercise may still list the moves in its minimum: "rounds with 12.5kg
 * dumbbells: 10 front squats, 10 burpees." All of them have to be known, or none is taken.
 */
function listedMoves(minimum: string): PlannedExercise[] {
  const [, lead = '', list = ''] = /^(.*?):\s*(\d+ [^,:;.]+(?:,\s*(?:and\s+)?\d+ [^,:;.]+)+)/s.exec(minimum) ?? []
  const weight = /(\d+(?:\.\d+)?)\s*kg dumbbells/i.exec(lead)?.[1]
  const isCircuit = /\brounds?\b/i.test(lead)
  const moves = list.split(',').flatMap((part): PlannedExercise[] => {
    const [, count = '', unit, words = ''] = /^\s*(?:and\s+)?(\d+) (?:(sec|min) )?(.+?)(?:\s+each(?: arm| leg| side)?)?\s*$/.exec(part) ?? []
    const ways = [words, words.replace(/es$/i, '')]
    const held = weight && !unit ? ways.map((way) => libraryName(`dumbbell ${way}`)).find(Boolean) : undefined
    const name = held ?? ways.map(libraryName).find(Boolean)
    const amount = unit ? { time: unit === 'sec' ? `${count} sec` : count } : { reps: count }
    return name ? [{ name, ...amount, ...(held && { weight }), ...(isCircuit && { circuit: '1' }) }] : []
  })
  return list && moves.length === list.split(',').length ? moves : []
}

/** The planned exercises that make up the minimum, for minimum mode. None for a run or yoga. */
export function minimumMoves(plan: ProgramDay): PlannedExercise[] {
  const text = textOf(plan)
  if (plan.type === 'running' || plan.type === 'yoga') return []
  if (!text) {
    const listed = listedMoves(plan.minimum)
    return listed.length > 0 ? listed : plan.exercises
  }
  if (isOneOf(text)) return plan.exercises
  const moves = liftsIn(text).flatMap((needed): PlannedExercise | PlannedExercise[] => {
    if (!needed) return []
    return plan.exercises.find(({ name }) => sameExercise(name, needed)) ?? plan.exercises.find(({ name }) => covers(needed, name)) ?? { name: needed }
  })
  // A wording the app does not know leaves the session's own moves to choose from.
  return moves.length > 0 ? moves : plan.exercises
}

/**
 * What of the day's minimum exercise is not in the log yet, as words for "… not logged". Nothing for a
 * day without one. Runs and yoga count as the watch has them. Lifts have to be logged, every one that is
 * named; of light circuits and metcons, one of the moves is enough.
 */
export function minimumMissing(plan: ProgramDay | undefined, entries: LogEntry[]): string | undefined {
  const text = plan && plan.date >= FROM && textOf(plan)
  if (!text || programProgress(plan, entries).done) return undefined
  const names = entries.flatMap((entry) => (entry.watch ? [] : (exerciseOf(entry)?.name ?? [])))
  // A time added by hand says nothing about what it was, so on a run or yoga day it is taken for that.
  const byHand = entries.some(({ summary }) => summary)
  if (plan.type === 'running') return byHand || entries.some(({ watch }) => watch?.kind.startsWith('running')) || names.some(isRun) ? undefined : 'Run'
  if (plan.type === 'yoga') return byHand || yogaSeconds(entries) >= settings.minimumMinutes * 60 || names.some((name) => /\byoga\b/i.test(name)) ? undefined : 'Yoga'
  if (isOneOf(text)) {
    // "Core" stands for whatever core move was done.
    const isOpen = plan.exercises.length === 0 || plan.exercises.some(({ name }) => /^core$/i.test(name.trim()))
    if (!isOpen) return plan.exercises.some(({ name }) => names.some((done) => sameExercise(name, done))) ? undefined : 'Exercises'
    // No move is named, so any will do, also a circuit the watch recorded.
    return names.length > 0 || entries.some(({ watch }) => watch?.kind === 'crossTraining') ? undefined : 'Exercises'
  }
  const needed = liftsIn(text)
  // A wording the app does not know: anything logged will do.
  if (needed.some((name) => !name)) return names.length > 0 ? undefined : 'Exercises'
  const missing = (needed as string[]).filter((name) => !names.some((done) => covers(name, done)))
  return missing.length > 0 ? missing.join(' and ') : undefined
}
