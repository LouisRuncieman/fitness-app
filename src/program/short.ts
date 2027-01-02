import { program as bundled } from './bundled'
import type { ProgramDay, TrainingType } from './program'

/** As many letters as a seventh of a phone's width takes. */
const FITS = 7
const OF_TYPE: Record<TrainingType, string> = { running: 'Run', powerlifting: 'Lift', bodybuilding: 'Lift', calisthenics: 'Cals', yoga: 'Yoga', conditioning: 'Mixed' }

/** The name for a small tile, from a longer one: its first word or two, if they fit, or else the kind of training. */
export function shorten(name: string, type: TrainingType): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter((word) => word && word !== 'and')
  const [first, second] = words
  if (!first || first.length > FITS) return OF_TYPE[type]
  // A second word only where it was said right after the first, not "Upper core" for "Upper + core".
  return second && second.length <= FITS && name.startsWith(`${first} ${second}`) ? `${first} ${second}` : first
}

/** One or two words that each fit. A program can have been given anything. */
const isShort = (name: string) => {
  const words = name.split(/\s+/)
  return words.length <= 2 && words.every((word) => word.length <= FITS)
}

/** As the program names it, if that fits. A copy of the built-in program from before it had them still gets its own. */
export function shortName(plan: ProgramDay): string {
  const named = plan.shortName ?? bundled.find(({ date, session }) => date === plan.date && session === plan.session)?.shortName
  return named && isShort(named) ? named : shorten(named ?? plan.session, plan.type)
}
