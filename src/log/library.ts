import { ref } from 'vue'
import library from './library.json'

/*
 * One name for each exercise, so that its history and bests stay together. The app has a list, and the
 * owner adds to it. Another way of writing a name points to it. Only what cannot mean anything else is
 * decided here; the rest is asked about.
 */

interface Owned {
  /** Names the owner added. */
  added: string[]
  /** What else a name has been written as: by its match key, the name it means. */
  aliases: Record<string, string>
}

const KEY = 'library'

function read(): Owned {
  try {
    const { added = [], aliases = {} } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Owned>
    return { added, aliases }
  } catch {
    return { added: [], aliases: {} }
  }
}

export const owned = ref(read())

const SHORT: Record<string, string> = { db: 'dumbbell', kb: 'kettlebell', bb: 'barbell' }

/** The same for every way to write the words of a name: "DB Bench-press" and "dumbbell bench press". */
export const matchKey = (name: string) =>
  name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .map((word) => SHORT[word] ?? word)
    .join('')
    .replace(/s$/, '')

/** Other words for the same thing. */
const SAME: [name: string, ...others: string[]][] = [
  ['Push-up', 'press up'],
  ['Romanian Deadlift', 'rdl'],
  ['Overhead Press', 'ohp'],
  ['Shoulder to Overhead', 's2oh', 'stoh'],
  ['Dumbbell Bench Press', 'dumbbell bench'],
  ['Bench Press', 'barbell bench press'],
  ['Toes to Bar', 't2b', 'toes 2 bar'],
  ['Rowing', 'row erg', 'rower'],
  ['Skipping', 'jump rope'],
]

const usual = new Map<string, string>([
  ...(library as string[]).map((name): [string, string] => [matchKey(name), name]),
  ...SAME.flatMap(([name, ...others]) => others.map((other): [string, string] => [matchKey(other), name])),
])

/** The name in the library that this one means, if there is no doubt. */
export function libraryName(name: string): string | undefined {
  const key = matchKey(name)
  const { added, aliases } = owned.value
  return aliases[key] ?? added.find((other) => matchKey(other) === key) ?? usual.get(key)
}

/** A key that was saved before the library, or before the owner said what a name means. */
export function keyNow(stored: string): string {
  const name = stored.replace(/^(db|kb|bb)/, (short) => SHORT[short]!)
  // A key has lost its last "s" already ("legpres"), so it must not lose another.
  const known = libraryName(name) ?? libraryName(`${name}s`)
  return known ? matchKey(known) : name
}

/** All there is to choose from. */
export const libraryNames = () => [...new Set([...owned.value.added, ...(library as string[])])].sort()

function write(next: Owned) {
  owned.value = next
  localStorage.setItem(KEY, JSON.stringify(next))
}

/** The owner's own exercise. */
export const addToLibrary = (name: string) => write({ ...owned.value, added: [...owned.value.added, name] })
/** The owner says this is another way of writing that one. */
export const sameAs = (other: string, name: string) => write({ ...owned.value, aliases: { ...owned.value.aliases, [matchKey(other)]: name } })
