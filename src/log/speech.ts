import { exerciseKey, tidy, type Exercise } from './exercise'

/** One exercise out of what was said, with the words it came from. */
interface Spoken {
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
    [/(\d),(\d{3})(?!\d)/g, '$1$2'],
    [/\bhalf an hour\b/g, '30 min'],
    [/\ban? (hour|minute) and a half\b/g, '1.5 $1'],
    [/(\d+) (hours?|minutes?) and a half\b/g, '$1.5 $2'],
    // Not "20 calories a minute".
    [/(?<!\b(?:cal|calories|beats|times|reps|metres|meters|m) )\ba minute\b/g, '1 min'],
    [/\ban hour\b/g, '1 h'],
    [/(\d+)(?: and a half\b| a half\b| ?(?:and )?(?:½|1\/2))/g, '$1.5'],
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
    // Android writes "3 by 3" in many ways.
    [/\b(?:tree|free)(?=[ -](?:by|buy|bye)\b)/g, '3'],
    [/(?<=\d[ -](?:by|buy|bye)[ -])(?:tree|free)\b/g, '3'],
    [/(?<=\d)(?:\s*[×x*]\s*|[ -]?(?:by|buy|bye)[ -]?)(?=\d)/g, ' by '],
    // A slash only right after the name, and not in "felt like 5/10", "on 3/12" and "3/4 mile".
    [/((?:^|[\n;.] ?|\bthen )(?![a-z' -]*\b(?:felt|feels?|feeling|effort|difficulty|energy|rpe|hard|was|on|is|sleep|mood|stress|pain|sore|soreness)\b)[a-z' -]*,? ?(?:\d+(?:\.\d+)? (?:kg|lb) )?)(?<!\bat )(?!1 ?\/ ?[234]\b|2 ?\/ ?3\b|3 ?\/ ?4\b)([1-6]) ?\/ ?(?=\d{1,2}(?:$|\n|[;,.]| (?:at|by|with|then|and|reps?|for|rpe|felt|each|per)\b| @| \d))/g, '$1$2 by '],
    [/(\d+) sets? by (?=\d)/g, '$1 sets of '],
    [/(\d+) rounds? of (?=\d)/g, '$1 sets of '],
    // "3 by 3 by 100" and "3 by 3, 100".
    [/(\d+ (?:by|sets of) \d+(?:–\d+)?(?: reps?)?) by (?=\d)/g, '$1 at '],
    [/(\d+ (?:by|sets of) \d+(?:–\d+)?(?: reps?)?),? (?=(?:[2-9]\d|\d{3})(?:\.\d+)?(?:$|\n|[,;.] (?!\d)| then\b| and then\b))/g, '$1 at '],
  ]
  const digits = text.replace(NUMBER_WORDS, (_, hundreds: string | undefined, hundred: string | undefined, rest: string | undefined, small: string | undefined) =>
    String(hundred ? (hundreds && hundreds.toLowerCase() !== 'a' ? below100(hundreds) : 1) * 100 + below100(rest) : below100(small)))
  return swaps.reduce((result, [from, to]) => result.replace(new RegExp(from.source, 'gi'), to), digits).replace(/\s+/g, ' ').trim()
}

const NUMBER = String.raw`\d+(?:\.\d+)?(?:–\d+(?:\.\d+)?)?`
const UNIT = String.raw`\s*(?:sec|min|h|km|m|cal|kg|lb)\b`
/** What can come right before the next exercise: the end of the numbers of this one. */
const END = String.raw`(?:\d|\b(?:kg|lb|sec|min|h|km|m|cal|reps?|sets?|each|side|rests?))$`

/** Numbers that belong to the name after them, as in "20 push-ups", "3 sets of 20 push-ups" and "20 min of yoga". */
const LEAD = new RegExp(String.raw`(?:^|\s)(?:an? )?(?:\d+ (?:sets? (?:of )?|x |by |times ))?${NUMBER}(?:${UNIT}| reps?)?(?: of)? $`, 'i')
const FILLERS = new RegExp(String.raw`${NUMBER}(?:${UNIT})?|\b(?:sets?|reps?|of|at|for|with|rpe|and|did|today|some|also)\b`, 'gi')
const isNamed = (text: string) => /\p{L}{3}/u.test(text.replace(FILLERS, ''))

/** Where one exercise ends and the next begins: at "then", or around a name that is known. */
function split(text: string, names: string[]): string[] {
  const parts = text.split(/\n|;|[.!?](?=\s|$)|,?\s*\b(?:and then|then|after that|followed by|next)\b,?/i)
  const known = [...new Set(names.map((name) => normalise(name).toLowerCase()))].filter((name) => /[a-z]{3}/.test(name)).sort((a, b) => b.length - a.length)
  if (known.length === 0) return parts
  const pattern = new RegExp(`(?<= )(?:${known.map((name) => name.replace(/[^\p{L}\p{N}]+/gu, String.raw`[^\p{L}\p{N}]+`)).join('|')})s?(?![\\p{L}\\p{N}])`, 'giu')
  return parts.flatMap((part) => {
    const result: string[] = []
    let start = 0
    for (const { index } of part.matchAll(pattern)) {
      const before = part.slice(start, index)
      const lead = LEAD.exec(before)
      const head = lead ? before.slice(0, lead.index) : ''
      // "50 push-ups and 20 pull-ups", but not "squat at 60 push-ups 30".
      // After "60 kg", a bare count or "3 sets of 20" can only be the next one's.
      const isCount = !!lead && /^\s*(?:\d+ sets? of )?\d+(?: reps)? $/i.test(lead[0]) && new RegExp(`(?:\\d${UNIT}|\\d (?:by|sets of) \\d+(?: reps?)?)$`, 'i').test(head)
      const isLed = isNamed(head) && (/(?:\band|,)$/i.test(head) || /^\s*(?:i did )?\d/i.test(before) || isCount)
      const isEnd = isNamed(before) && new RegExp(END, 'i').test(before.replace(/(?:,|\s|\band)+$/i, ''))
      if (!isLed && !isEnd) continue
      const cut = start + (isLed ? head.length : before.length)
      result.push(part.slice(start, cut))
      start = cut
    }
    return [...result, part.slice(start)]
  })
}

/** Little words around the numbers, at either end of a name or note. */
const trim = (text: string) => text.replace(/^(?:[\s,·:-]|\b(?:i did|did|today|and|also|some|so|um|uh|for|at|in|with|of|a|the|i|was|it)\b)+/i, '').replace(/(?:[\s,·:-]|\b(?:for|at|in|with|of|and|a|the|was|it|did)\b)+$/i, '')

const total = (h = '', min = '', sec = '') => {
  const minutes = Number(h || 0) * 60 + Number(min || 0)
  if (sec) return minutes ? `${minutes}:${sec.padStart(2, '0')}` : `${sec} sec`
  return String(Math.round(minutes * 100) / 100)
}

/** "70 by 8" is a weight. */
const MOST_SETS = 20

const PATTERNS: [RegExp, (match: string[]) => Partial<Exercise>][] = [
  // A rest is not training time.
  [/(?:\brest(?:ing)?(?: of| for)? \d+(?::\d\d|\.\d+)?(?: (?:sec|min))?|\d+(?::\d\d|\.\d+)? (?:sec|min)(?: of)? rests?)\b/i, ([all]) => ({ notes: all })],
  // Neither is a pace, and watts are not a weight.
  [/(?:\d+:\d\d(?: min)?|\d+ min(?: \d+(?: sec)?)?) ?(?:\/|per|an?) ?(?:km|mile|500 ?m)\b/i, ([all]) => ({ notes: all })],
  [/\d+(?:\.\d+)? ?(?:watts?|bpm|beats(?: (?:per|a) min)?|km\/h|kph|km (?:per|an) h|percent|%)(?![\p{L}])/iu, ([all]) => ({ notes: all })],
  [new RegExp(`(?:\\bat )?(?:\\ban )?\\brpe (?:of |was )?(${NUMBER})`, 'i'), ([, rpe]) => ({ rpe })],
  [new RegExp(`(?:@ ?|\\b(?:at|with|of) )?(${NUMBER})\\s*(kg|lb)\\b`, 'i'), ([, weight, unit]) => ({ weight: unit!.toLowerCase() === 'lb' ? `${weight} lb` : weight })],
  [/\bbodyweight\b/i, ([all]) => ({ weight: all })],
  [new RegExp(`(\\d+) sets? (?:of )?(${NUMBER})(?!${UNIT})(?: reps?)?(?![\\d.–])`, 'i'), ([, sets, reps]) => ({ sets, reps })],
  [new RegExp(`(\\d+)\\s*(?:×|x|by|times)\\s*(${NUMBER})(?!${UNIT})(?: reps?)?(?![\\d.–])`, 'i'), ([, first, reps]) => (Number(first) > MOST_SETS ? { weight: first, reps } : { sets: first, reps })],
  // "Deadlift 140 for 5".
  [new RegExp(`\\b([2-9]\\d|\\d{3})(\\.\\d+)? for (\\d+)(?!${UNIT})(?: reps?)?(?![\\d.–])`, 'i'), ([, kilos, decimals = '', reps]) => ({ weight: `${kilos}${decimals}`, reps })],
  [new RegExp(`(\\d+)(?: sets?(?: of)?|\\s*(?:×|x|by|times)(?=\\s*\\d))`, 'i'), ([, sets]) => ({ sets })],
  [new RegExp(`(${NUMBER}) reps?\\b`, 'i'), ([, reps]) => ({ reps })],
  [/\b\d+:\d\d(?::\d\d)?\b/, ([all]) => ({ time: all })],
  [/\b(\d+(?:\.\d+)?) ?h\b(?:(?: and)? (\d+)(?: min\b|$))?/i, ([, h, min]) => ({ time: total(h, min) })],
  [/\b(\d+(?:\.\d+)?) ?min\b(?:(?: and)? (\d+)(?: sec\b|$))?/i, ([, min, sec]) => ({ time: total('', min, sec) })],
  [/\b(\d+) ?sec\b/i, ([, sec]) => ({ time: total('', '', sec) })],
  [new RegExp(`(${NUMBER}) ?(km|m)\\b`, 'i'), ([, amount, unit]) => ({ distance: `${amount} ${unit!.toLowerCase()}` })],
  [new RegExp(`(${NUMBER}) ?cal\\b`, 'i'), ([, calories]) => ({ calories })],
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
    if ((Object.keys(found) as (keyof Exercise)[]).some((field) => field !== 'notes' && exercise[field])) continue
    exercise = { ...exercise, ...found, notes: [exercise.notes, found.notes].filter(Boolean).join(', ') }
    rest = `${rest.slice(0, match.index)}\n${rest.slice(match.index + match[0].length)}`
  }
  const parts = rest.split('\n').map(trim).filter(Boolean)
  // "20 push-ups" and "push-ups 20". With a time or distance as well, only if the rest is a known name.
  if (!exercise.reps && parts[0]) {
    const bare = /^(\d+) (?=\D*$)|(?<=^\D*) (\d+)$/.exec(parts[0])
    const left = bare && trim(parts[0].replace(bare[0], ' '))
    const isKnown = names.some((known) => exerciseKey(known) === exerciseKey(left ?? ''))
    if (bare && left && (isKnown || (!exercise.time && !exercise.distance && !exercise.calories))) {
      exercise.reps = bare[1] ?? bare[2]!
      parts[0] = left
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
