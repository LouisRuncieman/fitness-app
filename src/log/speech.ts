import { exerciseKey, tidy, type Exercise } from './exercise'

/** One exercise out of what was said, with the words it came from. */
export interface Spoken {
  heard: string
  exercise: Exercise
}

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const ONE = ONES.slice(1, 10).join('|')
const BELOW_100 = `(?:(?:${TENS.join('|')})(?:[ -](?:${ONE}))?|${ONES.join('|')})`
// "One-arm row" and "single leg" are names.
const NUMBER_WORDS = new RegExp(`\\b(?:(?:(${ONE}|a) )?(hundred)(?: (?:and )?(${BELOW_100}))?|(${BELOW_100}))\\b(?![ -](?:arm|leg|hand|side)(?:ed)?\\b)`, 'gi')

function below100(words = ''): number {
  return words.toLowerCase().split(/[ -]/).reduce((sum, word) => sum + (TENS.includes(word) ? (TENS.indexOf(word) + 2) * 10 : Math.max(0, ONES.indexOf(word))), 0)
}

/** "ninety two point five kilos" becomes "92.5 kg". */
function normalise(text: string): string {
  const swaps: [RegExp, string][] = [
    [/(\d+) (?:and )?a half\b/g, '$1.5'],
    [/(\d+) point (\d+)/g, '$1.$2'],
    [/(\d),(\d{1,2})(?!\d)/g, '$1.$2'],
    [/(\d+(?:\.\d+)?)\s*(?:to|-|–)\s*(\d+(?:\.\d+)?)/g, '$1–$2'],
    [/\b(?:kilos?|kilograms?|kgs?)\b|(?<=\d)kgs?\b/g, 'kg'],
    [/\b(?:pounds?|lbs?)\b|(?<=\d)lbs?\b/g, 'lb'],
    [/\b(?:seconds?|secs?)\b|(?<=\d)s\b/g, 'sec'],
    [/\b(?:minutes?|mins?)\b/g, 'min'],
    [/\bhours?\b/g, 'h'],
    [/\b(?:kilomet(?:re|er)s?|kms?)\b|(?<=\d\s*)k(?:m)?\b/g, 'km'],
    [/\bmet(?:re|er)s?\b/g, 'm'],
    [/\b(?:calories|calorie|cals?)\b/g, 'cal'],
    [/\br\.? ?p\.? ?e\b\.?/g, 'rpe'],
    [/\bbody weight\b/g, 'bodyweight'],
  ]
  const digits = text.replace(NUMBER_WORDS, (_, hundreds: string | undefined, hundred: string | undefined, rest: string | undefined, small: string | undefined) =>
    String(hundred ? (hundreds && hundreds.toLowerCase() !== 'a' ? below100(hundreds) : 1) * 100 + below100(rest) : below100(small)))
  return swaps.reduce((result, [from, to]) => result.replace(new RegExp(from.source, 'gi'), to), digits).replace(/\s+/g, ' ').trim()
}

const NUMBER = String.raw`\d+(?:\.\d+)?(?:–\d+(?:\.\d+)?)?`
const UNIT = String.raw`\s*(?:sec|min|h|km|m|cal|kg|lb)\b`
/** What can come right before the next exercise: the end of the numbers of this one. */
const END = String.raw`(?:\d|\b(?:kg|lb|sec|min|h|km|m|cal|reps?|sets?|bodyweight|each|side|rest))`

/** Where one exercise ends and the next begins: at "then", or where a known name comes right after numbers. */
function split(text: string, names: string[]): string[] {
  const parts = text.split(/\n|;|[.!?](?=\s|$)|,?\s*\b(?:and then|then|after that|followed by|next)\b,?/i)
  const known = [...new Set(names.map((name) => normalise(name).toLowerCase()))].filter((name) => /[a-z]{3}/.test(name)).sort((a, b) => b.length - a.length)
  if (known.length === 0) return parts
  const pattern = new RegExp(`(?<=${END}),? (?:and )?(?=(?:${known.map((name) => name.replace(/[^\p{L}\p{N}]+/gu, String.raw`[^\p{L}\p{N}]+`)).join('|')})s?(?![\\p{L}\\p{N}]))`, 'giu')
  return parts.flatMap((part) => {
    const result: string[] = []
    for (const piece of part.split(pattern)) {
      // "20 min yoga": the number belongs to the name after it.
      const isNamed = result.length > 0 && /[\p{L}]{3}/u.test(result.at(-1)!.replace(new RegExp(`${NUMBER}(?:${UNIT})?|\\b(?:sets?|reps?|of|rpe|and|did)\\b`, 'gi'), ''))
      if (result.length === 0 || isNamed) result.push(piece)
      else result.push(`${result.pop()} ${piece}`)
    }
    return result
  })
}

/** Little words around the numbers, at either end of a name or note. */
const trim = (text: string) => text.replace(/^(?:[\s,·:-]|\b(?:i did|did|today|and|also|some|so|um|uh|for|at|in|with|of|a|the|i|was|it)\b)+/i, '').replace(/(?:[\s,·:-]|\b(?:for|at|in|with|of|and|a|the|was|it|did)\b)+$/i, '')

const total = (h = '', min = '', sec = '') => {
  const minutes = Number(h || 0) * 60 + Number(min || 0)
  if (sec) return minutes ? `${minutes}:${sec.padStart(2, '0')}` : `${sec} sec`
  return String(Math.round(minutes * 100) / 100)
}

const PATTERNS: [RegExp, (match: string[]) => Partial<Exercise>][] = [
  // A rest is not training time.
  [/(?:\brest(?:ing)?(?: of| for)? \d+(?::\d\d|\.\d+)?(?: (?:sec|min))?|\d+(?::\d\d|\.\d+)? (?:sec|min)(?: of)? rest)\b/i, ([all]) => ({ notes: all })],
  [new RegExp(`(?:\\bat )?(?:\\ban )?\\brpe (?:of |was )?(${NUMBER})`, 'i'), ([, rpe]) => ({ rpe })],
  [new RegExp(`(?:@ ?|\\b(?:at|with|of) )?(${NUMBER})\\s*(kg|lb)\\b`, 'i'), ([, weight, unit]) => ({ weight: unit!.toLowerCase() === 'lb' ? `${weight} lb` : weight })],
  [/\bbodyweight\b/i, ([all]) => ({ weight: all })],
  [new RegExp(`(\\d+) sets? (?:of )?(${NUMBER})(?!${UNIT})(?: reps?)?(?![\\d.–])`, 'i'), ([, sets, reps]) => ({ sets, reps })],
  [new RegExp(`(\\d+)\\s*(?:×|x|by|times)\\s*(${NUMBER})(?!${UNIT})(?: reps?)?(?![\\d.–])`, 'i'), ([, sets, reps]) => ({ sets, reps })],
  [new RegExp(`(\\d+)(?: sets?(?: of)?|\\s*(?:×|x|by|times)(?=\\s*\\d))`, 'i'), ([, sets]) => ({ sets })],
  [new RegExp(`(${NUMBER}) reps?\\b`, 'i'), ([, reps]) => ({ reps })],
  [/\b\d+:\d\d(?::\d\d)?\b/, ([all]) => ({ time: all })],
  [/\b(\d+(?:\.\d+)?) ?h\b(?:(?: and)? (\d+)(?: min\b)?)?/i, ([, h, min]) => ({ time: total(h, min) })],
  [/\b(\d+(?:\.\d+)?) ?min\b(?:(?: and)? (\d+)(?: sec\b|$))?/i, ([, min, sec]) => ({ time: total('', min, sec) })],
  [/\b(\d+) ?sec\b/i, ([, sec]) => ({ time: total('', '', sec) })],
  [new RegExp(`(${NUMBER}) ?(km|m|cal)\\b`, 'i'), ([, amount, unit]) => ({ distance: `${amount} ${unit!.toLowerCase()}` })],
  // "At 95" can only be the weight.
  [new RegExp(`(?:@ ?|\\b(?:at|with) )(${NUMBER})(?![\\d.–%])(?! percent)`, 'i'), ([, weight]) => ({ weight })],
]

function read(heard: string, names: string[]): Exercise {
  const text = normalise(heard)
  // Warm-ups in the same breath: there is no telling which weight belongs to which sets.
  if ((text.match(/\d\s*(?:kg|lb)\b/gi) ?? []).length > 1) {
    const [, start = '', others = ''] = /^(\D*)(.*)$/s.exec(text)!
    if (trim(start)) return tidy({ name: spelled(trim(start), names), notes: others })
  }
  let exercise: Exercise = { name: '' }
  let rest = text
  for (const [pattern, fields] of PATTERNS) {
    const match = pattern.exec(rest)
    if (!match) continue
    const found = fields([...match])
    if ((Object.keys(found) as (keyof Exercise)[]).some((field) => exercise[field])) continue
    exercise = { ...exercise, ...found }
    rest = `${rest.slice(0, match.index)}\n${rest.slice(match.index + match[0].length)}`
  }
  const parts = rest.split('\n').map(trim).filter(Boolean)
  // "20 push-ups" and "push-ups 20".
  if (!exercise.reps && !exercise.time && !exercise.distance && parts[0]) {
    const bare = /^(\d+) (?=\D*$)|(?<=^\D*) (\d+)$/.exec(parts[0])
    if (bare) {
      exercise.reps = bare[1] ?? bare[2]!
      parts[0] = trim(parts[0].replace(bare[0], ' '))
    }
  }
  const [name = '', ...others] = parts
  // Nothing is lost if it makes no sense: the words are the name.
  if (!/\p{L}{2}/u.test(name)) return { name: heard }
  return tidy({ ...exercise, name: spelled(name, names), notes: [exercise.notes, ...others].filter(Boolean).join(', ') })
}

/** As it is written in the log or the program, so its history stays together. */
const spelled = (name: string, names: string[]) =>
  names.find((known) => exerciseKey(known) === exerciseKey(name) || exerciseKey(normalise(known)) === exerciseKey(name)) ?? name.charAt(0).toUpperCase() + name.slice(1)

/** Reads "squat three sets of five at ninety five, then plank one minute". */
export function parseSpoken(text: string, names: string[]): Spoken[] {
  return split(normalise(text), names).map((part) => part.replace(/^[\s,]+|[\s,]+$/g, '')).filter((part) => /[\p{L}\d]/u.test(part)).map((heard) => ({ heard, exercise: read(heard, names) }))
}
