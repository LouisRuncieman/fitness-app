/** One exercise, as typed. Everything but the name is optional, so lifting, rowing and yoga all fit. */
export interface Exercise {
  name: string
  sets?: string
  reps?: string
  /** In kg if it is only a number. */
  weight?: string
  /** In minutes if it is only a number, or like 7:30. */
  time?: string
  /** With its unit, such as 5 km or 45 cal. */
  distance?: string
  rpe?: string
  notes?: string
}

export const EXERCISE_FIELDS = ['name', 'sets', 'reps', 'weight', 'time', 'distance', 'rpe', 'notes'] as const
/** The numbers worth copying from last time. How it felt is different every time. */
export const LOAD_FIELDS = ['sets', 'reps', 'weight', 'time', 'distance'] as const

const isNumber = (value: string) => /^[\d.,–-]+$/.test(value)
const isRange = (value: string) => /\d\s*[–-]\s*\d/.test(value)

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
export function formatLoad({ sets, reps, weight, time, distance }: Exercise): string {
  const parts: string[] = []
  if (sets && reps) parts.push(`${sets}×${reps}`)
  else if (sets) parts.push(`${sets} sets`)
  else if (reps) parts.push(`${reps} reps`)
  if (weight) parts.push(isNumber(weight) ? `${weight}kg` : weight)
  if (time) parts.push(isNumber(time) ? `${time} min` : time)
  if (distance) parts.push(distance)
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
  [new RegExp(String.raw`(${RANGE})\s*[×x]\s*(${RANGE})(?![\d.,]*\s*(?:km|m|kg|cal|min|sec|s)\b)`, 'i'), (m) => ({ sets: m[1], reps: m[2] })],
  [new RegExp(`${FREE}reps\\b`, 'i'), (m) => ({ reps: m[1] })],
  [new RegExp(`(?:@|\\bat)?\\s*${FREE}kg\\b`, 'i'), (m) => ({ weight: m[1] })],
  [/\bbodyweight\b/i, (m) => ({ weight: m[0] })],
  [/\bRPE\s*([\d.,–-]*\d)/i, (m) => ({ rpe: m[1] })],
  [new RegExp(String.raw`${NOT_REST}(?<![\d:])\d+:\d{2}(?::\d{2})?\b(?!\s*rest)`, 'i'), (m) => ({ time: m[0] })],
  [new RegExp(`${NOT_REST}${FREE}min\\b(?!\\s*rest)`, 'i'), (m) => ({ time: m[1] })],
  [new RegExp(`${NOT_REST}${FREE}(?:sec|s)\\b(?!\\s*rest)`, 'i'), (m) => ({ time: m[0] })],
  [new RegExp(`${FREE}(?:km|m|cal)\\b`, 'i'), (m) => ({ distance: m[0] })],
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
export const exerciseKey = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').replace(/s$/, '')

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

/** What to start from when a planned exercise is logged. Ranges and effort are for the user to say. */
export function startFromPlan(plan: Exercise): Exercise {
  const start: Exercise = { name: plan.name }
  for (const field of LOAD_FIELDS) {
    const value = plan[field]
    if (value && !isRange(value)) start[field] = value
  }
  return start
}

/** Whether "did it" says everything, so there is nothing left to fill in. */
export function isExact(plan: Exercise): boolean {
  const hasLoad = Boolean(plan.weight || plan.time || plan.distance)
  return hasLoad && LOAD_FIELDS.every((field) => !plan[field] || !isRange(plan[field]))
}

/** An average has more decimals than anyone wants to read. */
export const tidyRpe = (rpe: number) => String(Math.round(rpe * 10) / 10)
