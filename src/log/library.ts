import { ref } from 'vue'
import settings from '../settings.json'
import library from './library.json'

/*
 * One name for each exercise, so that its history and bests stay together. The app ships a fixed list
 * (library.json, by group, checked against the public-domain free-exercise-db), and the owner can add
 * to it on the phone. Another way of writing a name points to it.
 */

interface Owned {
  /** Names the owner added. */
  added: string[]
  /** Names that were pointed to another in earlier versions: by match key, the name meant. */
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
  ['Overhead Press', 'ohp', 'strict press', 'military press'],
  ['Shoulder to Overhead', 's2oh', 'stoh'],
  ['Dumbbell Ground to Overhead', 'dumbbell gtoh', 'dumbbell g2oh'],
  ['Ground to Overhead', 'gtoh', 'g2oh'],
  ['Dumbbell Bench Press', 'dumbbell bench'],
  ['Bench Press', 'bench', 'barbell bench press'],
  ['Barbell Lunge', 'lunge'],
  ['Burpee Over Bench', 'burpees over bench'],
  ['Sandbag Squat', 'sandbag squats'],
  ['Bulgarian Split Squat', 'rear foot elevated split squat', 'rfess'],
  ['Toes to Bar', 't2b', 'toes 2 bar'],
  ['Chest-to-bar Pull-up', 'c2b', 'chest to bar'],
  ['Handstand Push-up', 'hspu'],
  ['Skull Crusher', 'skullcrusher'],
  ['Squat', 'back squat'],
  ['Rowing Machine', 'row', 'rowing', 'row erg', 'rower'],
  ['Assault Bike', 'air bike', 'echo bike'],
  ['Skipping', 'jump rope'],
  ['Farmer\'s Carry', 'farmer carry', 'farmer walk', 'farmers walk'],
]

const shipped = Object.values(library as Record<string, string[]>).flat()

const usual = new Map<string, string>([
  ...shipped.map((name): [string, string] => [matchKey(name), name]),
  ...SAME.flatMap(([name, ...others]) => others.map((other): [string, string] => [matchKey(other), name])),
])

/** The name in the library that this one means, if there is no doubt. */
export function libraryName(name: string): string | undefined {
  const key = matchKey(name)
  const { added, aliases } = owned.value
  // A name the app ships is always itself: an old saved choice must not move its history elsewhere.
  const own = shipped.find((other) => matchKey(other) === key)
  if (own) return own
  const alias = aliases[key]
  // What was pointed to may have been renamed since ("Back Squat" is now "Squat").
  if (alias) return usual.get(matchKey(alias)) ?? alias
  return added.find((other) => matchKey(other) === key) ?? usual.get(key)
}

/** The name in the list the app ships, without what was added on the phone. Old free text has none. */
export function curatedName(name: string): string | undefined {
  const known = libraryName(name)
  return known && shipped.includes(known) ? known : undefined
}

/** These have a name of their own once a weight is added. */
const WEIGHTED: Record<string, string> = { 'Pull-up': 'Weighted Pull-up', 'Chin-up': 'Weighted Chin-up', Dip: 'Weighted Dip' }
/** The one with a weight, or the same name where there is no such thing. */
export const weightedName = (name: string): string => WEIGHTED[libraryName(name) ?? ''] ?? name
/** "10", "+10 kg" and "bodyweight + 10" are added. "bodyweight" alone is not, and "-20" is help. */
const ADDED = /^(?:(?:bodyweight|bw)\s*\+|\+)?\s*(?=[\d.,]*[1-9])\d/i
/**
 * The body's own weight used to be written down for a plain pull-up, to count the volume. "own" is surely that.
 * "ask" may be that or a heavy weight on a belt, which only the owner knows.
 */
export function bodyIn(name: string, weight = ''): 'own' | 'ask' | undefined {
  const known = libraryName(name) ?? ''
  if (!(known in WEIGHTED) || !/^\d+(?:[.,]\d+)?\s*(?:kgs?)?$/i.test(weight.trim())) return undefined
  const { from, to, askFrom } = settings.logging.ownWeight
  const kg = parseFloat(weight.trim().replace(',', '.'))
  if (known !== 'Dip' && kg >= from && kg <= to) return 'own'
  return kg >= askFrom ? 'ask' : undefined
}

/** A pull-up with a weight has another name, and one with the body's own weight has none: volume counts that by itself. */
export function namedByWeight<T extends { name: string; weight?: string; notes?: string }>(exercise: T): T {
  const { name, weight, notes = '' } = exercise
  // The kilos of a band are help.
  if (!weight || !ADDED.test(weight.trim()) || /\b(band|assist)/i.test(notes)) return exercise
  const body = bodyIn(name, weight)
  if (body === 'ask') return exercise
  if (!body) return { ...exercise, name: weightedName(name) }
  const { weight: _, ...rest } = exercise
  return rest as T
}

/** A key that was saved before the library, or before the owner said what a name means. */
export function keyNow(stored: string): string {
  const name = stored.replace(/^(db|kb|bb)/, (short) => SHORT[short]!)
  // A key has lost its last "s" already ("legpres"), so it must not lose another.
  const known = libraryName(name) ?? libraryName(`${name}s`)
  return known ? matchKey(known) : name
}

/** One of the owner's own, added by mistake. What was logged under it keeps its name. */
export const removeFromLibrary = (name: string) => write({ ...owned.value, added: owned.value.added.filter((other) => other !== name) })

/** All there is to choose from. */
export const libraryNames = () => [...new Set([...owned.value.added, ...shipped])].sort()

function write(next: Owned) {
  owned.value = next
  localStorage.setItem(KEY, JSON.stringify(next))
}

/** The owner's own exercise. */
export const addToLibrary = (name: string) => write({ ...owned.value, added: [...owned.value.added, name] })
