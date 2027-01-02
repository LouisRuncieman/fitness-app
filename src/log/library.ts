import { ref, shallowRef } from 'vue'
import bundled from '../../exercises.csv?raw'
import { parseCsv } from '../csv'
import settings from '../settings.json'

/*
 * One name for each exercise, so that its history and bests stay together. The list is exercises.csv
 * (checked against the public-domain free-exercise-db). The app ships a copy and fetches the latest,
 * so it changes without a new version, and the owner can add to it on the phone. Another way of writing
 * a name points to it.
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
export const matchKey = (name: string) => {
  let key = keys.get(name)
  if (key === undefined) {
    key = name
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .map((word) => SHORT[word] ?? word)
      .join('')
      .replace(/s$/, '')
    keys.set(name, key)
  }
  return key
}
/** A log of years asks for the same few names thousands of times. */
const keys = new Map<string, string>()

const HEAD = 'name,group,two dumbbells,each arm or leg,other names,personal best'

/** Throws if the file cannot be used as a whole, so that half a list never takes the place of a good one. */
export function readList(text: string) {
  const [head, ...rows] = parseCsv(text)
  if (head?.map((cell) => cell.trim().toLowerCase()).join() !== HEAD) throw new Error(`The first line has to be: ${HEAD}`)
  const names: string[] = []
  /** By match key. A name comes before what is only another word for one. */
  const byName = new Map<string, string>()
  const byOther = new Map<string, string>()
  const counting = new Map<string, { two: boolean; sides: boolean }>()
  const withBest = new Set<string>()
  for (const row of rows) {
    const [name = '', group = '', two = '', sides = '', others = '', best = ''] = row.map((cell) => cell.trim())
    const flags = [two, sides, best].map((flag) => flag.toLowerCase())
    if (row.length !== 6 || !matchKey(name) || !group || flags.some((flag) => flag !== 'yes' && flag !== '') || byName.has(matchKey(name))) throw new Error(`This row cannot be used: ${row.join()}`)
    names.push(name)
    byName.set(matchKey(name), name)
    counting.set(name, { two: flags[0] === 'yes', sides: flags[1] === 'yes' })
    if (flags[2] === 'yes') withBest.add(name)
    for (const other of others.split(';')) {
      const key = matchKey(other)
      if (!key) continue
      // Which one it means would depend on the order of the rows.
      if ((byOther.get(key) ?? name) !== name) throw new Error(`"${other.trim()}" is another name for two exercises`)
      byOther.set(key, name)
    }
  }
  if (names.length === 0) throw new Error('The list is empty')
  return { names, byName, usual: new Map([...byName, ...byOther]), counting, withBest }
}

const version = import.meta.env.VITE_APP_VERSION ?? 'dev'
const LIST_KEY = 'exercises'
const DAY = 86_400_000

interface Fetched {
  /** The version of the app that fetched it: a newer app may ship a newer list than this. */
  version: string
  at: number
  csv: string
}

function fetched(): { at: number; list: ReturnType<typeof readList> } | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(LIST_KEY)!) as Fetched
    return saved.version === version ? { at: saved.at, list: readList(saved.csv) } : undefined
  } catch {
    return undefined
  }
}

const shippedList = readList(bundled)
const list = shallowRef(fetched()?.list ?? shippedList)

/*
 * Other words that saved entries may be rewritten from. They are fixed here and never taken from the
 * list: one added there by mistake, or to fold two exercises into one, would be saved over the log.
 */
const REWRITTEN: Record<string, string[]> = {
  'Push-up': ['press up'],
  'Romanian Deadlift': ['rdl'],
  'Overhead Press': ['ohp', 'strict press', 'military press'],
  'Shoulder to Overhead': ['s2oh', 'stoh'],
  'Dumbbell Ground to Overhead': ['dumbbell gtoh', 'dumbbell g2oh'],
  'Ground to Overhead': ['gtoh', 'g2oh'],
  'Dumbbell Bench Press': ['dumbbell bench'],
  'Bench Press': ['bench', 'barbell bench press'],
  'Barbell Lunge': ['lunge'],
  'Burpee Over Bench': ['burpees over bench'],
  'Sandbag Squat': ['sandbag squats'],
  'Bulgarian Split Squat': ['rear foot elevated split squat', 'rfess'],
  'Toes to Bar': ['t2b', 'toes 2 bar'],
  'Chest-to-bar Pull-up': ['c2b', 'chest to bar'],
  'Handstand Push-up': ['hspu'],
  'Skull Crusher': ['skullcrusher'],
  Squat: ['back squat'],
  'Rowing Machine': ['row', 'rowing', 'row erg', 'rower'],
  'Assault Bike': ['air bike', 'echo bike'],
  Skipping: ['jump rope'],
  "Farmer's Carry": ['farmer carry', 'farmer walk', 'farmers walk'],
}
const forRewrites = {
  ...shippedList,
  usual: new Map([...shippedList.byName, ...Object.entries(REWRITTEN).flatMap(([name, others]) => others.map((other): [string, string] => [matchKey(other), name]))]),
}

/** Set while the log is being rewritten. */
let only: typeof shippedList | undefined
const current = () => only ?? list.value

/**
 * For what rewrites the log for good. A mistake in the fetched list can be put right there, but a name
 * that was saved over another could not be.
 */
export function asShipped<T>(read: () => T): T {
  only = forRewrites
  try {
    return read()
  } finally {
    only = undefined
  }
}

/** Fetches the latest list, at most once a day. Anything wrong with it leaves the one there is. */
export async function refreshList(): Promise<void> {
  const saved = fetched()
  if (saved && Date.now() - saved.at < DAY) return
  try {
    const response = await fetch(settings.exerciseListUrl, { cache: 'no-store' })
    if (!response.ok) return
    const csv = await response.text()
    const next = readList(csv)
    // Far shorter than what came with the app is a file cut off.
    if (next.names.length < shippedList.names.length / 2) return
    localStorage.setItem(LIST_KEY, JSON.stringify({ version, at: Date.now(), csv } satisfies Fetched))
    list.value = next
  } catch {
    // Offline, or not a list.
  }
}

/** Whether the latest list has this as an exercise in itself, and not as another word for one. */
export const isListed = (name: string) => list.value.byName.has(matchKey(name))

/** Only the lifts that are worth a personal best have one. Which, the list says. One of the owner's own has none. */
export const hasBest = (name: string) => current().withBest.has(libraryName(name) ?? '')

/** What the list says about how an exercise is counted. Nothing for one of the owner's own. */
export const listedCounting = (name: string) => current().counting.get(libraryName(name) ?? '')

/** What each name was found to mean, by the list and the owner's own names it was looked up in. */
const meant = new WeakMap<object, { owned: Owned; names: Map<string, string | undefined> }>()

/**
 * The same object for as long as every name means what it meant, for what keeps what it worked out. A new
 * list or a change of the owner's own names makes another.
 */
export function libraryState() {
  const list = current()
  const own = owned.value
  let found = meant.get(list)
  if (found?.owned !== own) meant.set(list, (found = { owned: own, names: new Map() }))
  return found
}

/** The name in the library that this one means, if there is no doubt. */
export function libraryName(name: string): string | undefined {
  const list = current()
  const found = libraryState()
  const own = found.owned
  // A log of years asks for the same few names thousands of times.
  if (!found.names.has(name)) found.names.set(name, lookUpName(name, list, own))
  return found.names.get(name)
}

function lookUpName(name: string, list: typeof shippedList, { added, aliases }: Owned): string | undefined {
  const key = matchKey(name)
  // A name the app ships is always itself: an old saved choice must not move its history elsewhere.
  const own = list.byName.get(key)
  if (own) return own
  const alias = aliases[key]
  // What was pointed to may have been renamed since ("Back Squat" is now "Squat").
  if (alias) return list.usual.get(matchKey(alias)) ?? alias
  return added.find((other) => matchKey(other) === key) ?? list.usual.get(key)
}

/** The name in the list the app ships, without what was added on the phone. Old free text has none. */
export function curatedName(name: string): string | undefined {
  const known = libraryName(name)
  return known && current().counting.has(known) ? known : undefined
}

/** With a weight added, these are another exercise. */
const WEIGHTED: Record<string, string> = { 'Pull-up': 'Weighted Pull-up', 'Chin-up': 'Weighted Chin-up', Dip: 'Weighted Dip' }
/** The one with a weight, or the same name where there is no such thing. */
export const weightedName = (name: string): string => WEIGHTED[libraryName(name) ?? ''] ?? name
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
export const libraryNames = () => [...new Set([...owned.value.added, ...current().names])].sort()

function write(next: Owned) {
  owned.value = next
  localStorage.setItem(KEY, JSON.stringify(next))
}

/** The owner's own exercise. */
export const addToLibrary = (name: string) => write({ ...owned.value, added: [...owned.value.added, name] })
