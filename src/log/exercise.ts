import { libraryName, matchKey } from './library'
/** One exercise, as typed. Everything but the name is optional, so lifting, rowing and yoga all fit. */
export interface Exercise {
  name: string
  sets?: string
  reps?: string
  /** In kg if it is only a number. */
  weight?: string
  /** In minutes if it is only a number, or like 7:30. */
  time?: string
  /** With its unit, such as 5 km or 500 m. */
  distance?: string
  /** A number, as a cardio machine counts them. */
  calories?: string
  rpe?: string
  notes?: string
}

/** As a plan has it. Those with the same `circuit` are done round after round. */
export type PlannedExercise = Exercise & { circuit?: string }

export const EXERCISE_FIELDS = ['name', 'sets', 'reps', 'weight', 'time', 'distance', 'calories', 'rpe', 'notes'] as const
/** The numbers worth copying from last time. How it felt is different every time. */
export const LOAD_FIELDS = ['sets', 'reps', 'weight', 'time', 'distance', 'calories'] as const

const isNumber = (value: string) => /^[\d.,–-]+$/.test(value)
const isRange = (value: string) => /\d\s*[–-]\s*\d/.test(value)

/** Words that keep their small letter inside a name. */
const SMALL_WORDS = new Set(['a', 'an', 'and', 'for', 'of', 'on', 'the', 'to', 'with', 'x', 'm', 'km', 'kg', 's', 'sec', 'min', 'cal'])
const ABBREVIATIONS: Record<string, string> = { db: 'DB', kb: 'KB' }

/** "jerk press," as "Jerk Press": each word with a capital, and no punctuation left over. */
export const cleanName = (name: string) =>
  name
    .replace(/^[\s,;·:]+|[\s,;·:]+$/g, '')
    .split(/\s+/)
    .map((word, index) => {
      const small = word.toLowerCase()
      if (ABBREVIATIONS[small]) return ABBREVIATIONS[small]
      return index > 0 && SMALL_WORDS.has(small) ? small : word.replace(/^\p{Ll}/u, (letter) => letter.toUpperCase())
    })
    .join(' ')

/** After a comma, these say how an exercise is done. Anything else may be the next part of a complex. */
const HOW = /,\s+(?=(?:from|with|at|off|pause|paused|tempo|slow|controlled|each|per|light|heavy|easy|build|focus)\b)/i

/** As the library has it, or else tidied. */
export const properName = (name: string) => libraryName(name) ?? cleanName(name)

/** A line of a program, with its name written one way. How it is done, if it says so, is a note. */
export function plannedExercise(line: string): Exercise {
  const exercise = parseExercise(line)
  // Without numbers the line is one description, and stays whole.
  const cut = LOAD_FIELDS.some((field) => exercise[field]) ? HOW.exec(exercise.name) : null
  const name = cut ? exercise.name.slice(0, cut.index) : exercise.name
  const notes = [cut && exercise.name.slice(cut.index + cut[0].length), exercise.notes].filter(Boolean).join(' ')
  return { ...exercise, name: properName(name), ...(notes && { notes }) }
}

/** Drops empty fields and outer spaces. */
export function tidy(exercise: Exercise): Exercise {
  const result: Exercise = { name: exercise.name.trim() }
  for (const field of EXERCISE_FIELDS) {
    const value = exercise[field]?.trim()
    if (value) result[field] = value
  }
  return result
}

/** "3×5 95kg", without the name. */
export function formatLoad({ sets, reps, weight, time, distance, calories }: Exercise): string {
  const parts: string[] = []
  if (sets && reps) parts.push(`${sets}×${reps}`)
  else if (sets) parts.push(`${sets} sets`)
  else if (reps) parts.push(`${reps} reps`)
  if (weight) parts.push(isNumber(weight) ? `${weight}kg` : weight)
  if (time) parts.push(isNumber(time) ? `${time} min` : time)
  if (distance) parts.push(distance)
  if (calories) parts.push(isNumber(calories) ? `${calories} cal` : calories)
  return parts.join(' ')
}

export const formatFeel = ({ rpe, notes }: Exercise) => [rpe && `RPE ${rpe}`, notes].filter(Boolean).join(' · ')

/** "Squat 3×5 95kg · RPE 7 · felt strong" */
export const formatExercise = (exercise: Exercise) =>
  [`${exercise.name} ${formatLoad(exercise)}`.trim(), formatFeel(exercise)].filter(Boolean).join(' · ')

const RANGE = String.raw`\d+(?:[.,]\d+)?(?:\s*[–-]\s*\d+(?:[.,]\d+)?)?`
// Not part of a longer number, "+10kg", or the 400 m in "10×400 m".
const FREE = String.raw`(?<![\d.,+–-]|\d\s*[×x]\s*)(${RANGE})\s*`
// A rest is not training time.
const NOT_REST = String.raw`(?<!\brest\s*(?:of\s*)?)`
const PATTERNS: [RegExp, (match: RegExpExecArray) => Partial<Exercise>][] = [
  [new RegExp(String.raw`(${RANGE})\s*[×x]\s*(${RANGE})(?![\d.,]*\s*(?:km|m|kg|kcal|cals?|calories|min|sec|s)\b)`, 'i'), (m) => ({ sets: m[1], reps: m[2] })],
  [new RegExp(`${FREE}reps\\b`, 'i'), (m) => ({ reps: m[1] })],
  [new RegExp(`(?:@|\\bat)?\\s*${FREE}kg\\b`, 'i'), (m) => ({ weight: m[1] })],
  [/\bbodyweight\b/i, (m) => ({ weight: m[0] })],
  [/\bRPE\s*([\d.,–-]*\d)/i, (m) => ({ rpe: m[1] })],
  [new RegExp(String.raw`${NOT_REST}(?<![\d:])\d+:\d{2}(?::\d{2})?\b(?!\s*rest)`, 'i'), (m) => ({ time: m[0] })],
  [new RegExp(`${NOT_REST}${FREE}min\\b(?!\\s*rest)`, 'i'), (m) => ({ time: m[1] })],
  [new RegExp(`${NOT_REST}${FREE}(?:sec|s)\\b(?!\\s*rest)`, 'i'), (m) => ({ time: m[0] })],
  [new RegExp(`${FREE}(?:km|m)\\b`, 'i'), (m) => ({ distance: m[0] })],
  [new RegExp(`${FREE}(?:kcal|cals?|calories)\\b`, 'i'), (m) => ({ calories: m[1] })],
]

/** Reads one line such as "Squat 3×5 95kg". What does not fit an empty field becomes notes, so nothing is lost. */
export function parseExercise(text: string): Exercise {
  // Warm-ups on the same line: there is no telling which weight belongs to which sets.
  if ((text.match(/\d\s*kg\b/gi) ?? []).length > 1) {
    const [, start = '', others = ''] = /^(\D*)(.*)$/s.exec(text.trim())!
    return start.trim() ? tidy({ name: start, notes: others }) : { name: text.trim() }
  }
  let exercise: Exercise = { name: '' }
  // A mark no one types stands where each number was: the name is what comes before the first.
  let rest = text
  for (const [pattern, read] of PATTERNS) {
    const match = pattern.exec(rest)
    if (!match) continue
    const found = read(match)
    if ((Object.keys(found) as (keyof Exercise)[]).some((field) => exercise[field])) continue
    exercise = { ...exercise, ...found }
    rest = rest.slice(0, match.index) + '\0' + rest.slice(match.index + match[0].length)
  }
  const [name = '', ...others] = rest.split('\0').map((part) => part.replace(/^[\s,;·:]+|[\s,;·:@]+$/g, ''))
  // Without a name in front, the whole line is the name.
  if (!name) return { name: text.trim() }
  return tidy({ ...exercise, name, notes: others.filter(Boolean).join(' ') })
}

/** "Push-ups" and "push up" are the same exercise. */
export const sameExercise = (a: string, b: string) => exerciseKey(a) === exerciseKey(b)
/** The same for every way to write one name. */
export const exerciseKey = (name: string) => matchKey(libraryName(name) ?? name)

/** Minutes from "20", "7:30", "30 sec" or "1 h 10 min", or undefined if it says none of these. */
export function minutesOf(time: string | undefined): number | undefined {
  const text = time?.trim().toLowerCase().replace(/\.$/, '').replaceAll(',', '.')
  if (!text) return undefined
  if (/^\d+(:\d{2}){1,2}$/.test(text)) {
    const seconds = text.split(':').reduce((total, part) => total * 60 + Number(part), 0)
    return seconds / 60
  }
  const number = String.raw`(\d+(?:\.\d+)?)\s*`
  const match = new RegExp(`^(?:${number}h(?:rs?|ours?)?\\s*)?(?:${number}(?:(?:m|mins?|minutes?)\\s*|$))?(?:${number}(?:s|secs?|seconds?))?$`).exec(text)
  if (!match) return undefined
  const [hours = 0, minutes = 0, seconds = 0] = match.slice(1).map((part) => Number(part ?? 0))
  return hours * 60 + minutes + seconds / 60
}

/** Whether "95" is in "90–100kg". A lighter day should not start from last time's heavy one. */
function isWithin(value: string, range: string): boolean {
  const [low = NaN, high = NaN] = (range.match(/\d+(?:[.,]\d+)?/g) ?? []).map((number) => Number(number.replace(',', '.')))
  const number = Number(/^\d+(?:[.,]\d+)?/.exec(value)?.[0].replace(',', '.'))
  return number >= low && number <= high
}

/**
 * What to start from when a planned exercise is logged. Where the plan gives a range or no weight, that is
 * what was done last time, if it fits. Effort is for the user to say.
 */
export function startFromPlan(plan: Exercise, last?: Exercise): Exercise {
  const start: Exercise = { name: plan.name }
  for (const field of LOAD_FIELDS) {
    const value = plan[field]
    const before = value || field === 'weight' ? last?.[field] : undefined
    if (value && !isRange(value)) start[field] = value
    else if (before && !isRange(before) && (!value || isWithin(before, value))) start[field] = before
  }
  return start
}

/** Whether "did it" says everything, so there is nothing left to fill in. Push-ups had no weight last time either. */
export function isExact(plan: Exercise, last?: Exercise): boolean {
  const hasLoad = Boolean(plan.weight || plan.time || plan.distance || plan.calories || (plan.reps && last?.reps && !last.weight))
  // The plan does not say it, so the user should.
  if (!plan.weight && last?.weight) return false
  return hasLoad && LOAD_FIELDS.every((field) => !plan[field] || !isRange(plan[field]))
}

/** One step up or down from what is typed, or from the hint in an empty field. Undefined if that is not one number. */
export function stepped(text: string | undefined, hint: string | undefined, step: number): string | undefined {
  const typed = text?.trim() || hint?.trim() || '0'
  const match = /^(\d+(?:[.,]\d+)?)\s*(?:kg)?$/i.exec(typed)
  if (!match) return undefined
  const value = Math.round((Number(match[1]!.replace(',', '.')) + step) * 100) / 100
  return value > 0 ? String(value) : undefined
}

/** Its colour, from the ten in style.css. An average or "7–8" takes the nearest. */
export const rpeStyle = (rpe: number | string) => ({ background: `var(--rpe-${Math.min(10, Math.max(1, Math.round(parseFloat(String(rpe).replace(',', '.')) || 1)))})` })

/** An average has more decimals than anyone wants to read. */
export const tidyRpe = (rpe: number) => String(Math.round(rpe * 10) / 10)
