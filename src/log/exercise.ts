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
const PATTERNS: [RegExp, (exercise: Exercise, match: RegExpExecArray) => void][] = [
  [new RegExp(String.raw`(${RANGE})\s*[×x]\s*(${RANGE})`, 'i'), (e, m) => ((e.sets = m[1]), (e.reps = m[2]))],
  [new RegExp(String.raw`(${RANGE})\s*reps\b`, 'i'), (e, m) => (e.reps ??= m[1])],
  [new RegExp(String.raw`(?:@|\bat)?\s*(${RANGE})\s*kg\b`, 'i'), (e, m) => (e.weight = m[1])],
  [/\bbodyweight\b/i, (e, m) => (e.weight = m[0])],
  [/\bRPE\s*([\d.,–-]*\d)/i, (e, m) => (e.rpe = m[1])],
  [/\b\d+:\d{2}(?::\d{2})?\b/, (e, m) => (e.time = m[0])],
  [new RegExp(String.raw`(${RANGE})\s*min\b`, 'i'), (e, m) => (e.time ??= m[1])],
  [new RegExp(String.raw`${RANGE}\s*(?:km|m|cal)\b`, 'i'), (e, m) => (e.distance = m[0])],
]

/** Reads one line such as "Squat 3×5 95kg". Words that do not fit a field become notes, so none are lost. */
export function parseExercise(text: string): Exercise {
  const exercise: Exercise = { name: '' }
  // A mark no one types stands where each number was: the name is what comes before the first.
  let rest = text
  for (const [pattern, apply] of PATTERNS) {
    const match = pattern.exec(rest)
    if (!match) continue
    apply(exercise, match)
    rest = rest.slice(0, match.index) + '\0' + rest.slice(match.index + match[0].length)
  }
  const [name = '', ...others] = rest.split('\0').map((part) => part.replace(/^[\s,;·:]+|[\s,;·:@]+$/g, ''))
  const notes = others.filter(Boolean).join(' ')
  // Without a name in front, the whole line is the name.
  if (!name) return { name: text.trim() }
  return tidy({ ...exercise, name, notes })
}

/** "Push-ups" and "push up" are the same exercise. */
export const sameExercise = (a: string, b: string) => simplify(a) === simplify(b)
const simplify = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').replace(/s$/, '')

/** Minutes from "20" or "7:30", or undefined if it says neither. */
export function minutesOf(time: string | undefined): number | undefined {
  if (!time) return undefined
  if (/^\d+(:\d{2}){1,2}$/.test(time)) {
    const seconds = time.split(':').reduce((total, part) => total * 60 + Number(part), 0)
    return seconds / 60
  }
  const match = /^(\d+(?:[.,]\d+)?)\s*(?:m|mins?|minutes?)?$/i.exec(time)
  return match ? Number(match[1]!.replace(',', '.')) : undefined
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
