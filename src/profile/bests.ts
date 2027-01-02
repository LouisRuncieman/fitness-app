import { timesMoved } from '../log/counting'
import { exerciseKey } from '../log/exercise'
import { hasBest, keyNow, weightedName } from '../log/library'
import type { LogEntry } from '../log/log'
import { kilos, liftsIn } from '../progress/lifts'
import { runsIn } from '../progress/runs'
import { formatDuration } from '../watch/workout'
import { parseKg, type Profile, type ProfileField } from './profile'

/*
 * All-time bests come from the log. A figure the owner typed stands instead, until something logged
 * after it beats it.
 */

/** The boxes that are always there, and the names they may have in the log. */
export const USUAL: { field: ProfileField; label: string; keys: RegExp }[] = [
  { field: 'squatKg', label: 'Squat', keys: /^(back)?squat$/ },
  { field: 'benchPressKg', label: 'Bench press', keys: /^(barbell)?bench(pres)?$/ },
  { field: 'deadliftKg', label: 'Deadlift', keys: /^(conventional|sumo)?deadlift$/ },
  { field: 'overheadPressKg', label: 'Overhead press', keys: /^(overheadpres|ohp|strictpres|militarypres)$/ },
]
export const RUN_BESTS: { field: ProfileField; label: string; km: number }[] = [
  { field: 'run5km', label: '5 km', km: 5 },
  { field: 'run10km', label: '10 km', km: 10 },
]

export interface Best {
  /** In kg, or seconds for a run. */
  value: number
  /** The day it was done. Missing for a typed one. */
  date?: string
}

interface Done {
  value: number
  date: string
  /** When it was saved. */
  at: string
}

/** The best of a typed figure and what the log has. `isBetter` says which of two figures wins. */
function stands(done: Done[], typed: number | undefined, typedAt: string | undefined, isBetter: (a: number, b: number) => boolean): Best | undefined {
  // What was logged before a figure was typed does not undo it. Without a time for it, everything counts.
  const counted = typed === undefined ? done : done.filter(({ at, value }) => (!typedAt || at > typedAt) && isBetter(value, typed))
  const top = counted.reduce<Done | undefined>((best, next) => (!best || isBetter(next.value, best.value) ? next : best), undefined)
  if (top) return { value: top.value, date: top.date }
  return typed === undefined ? undefined : { value: typed }
}

/** "100", "100kg" or "42,5". */
const typedKg = (text: string) => kilos(text) ?? parseKg(text)

const heavier = (a: number, b: number) => a > b
const faster = (a: number, b: number) => a < b

/** The lifts that can have a best. A pull-up or dip with a weight is the weighted one, however it was logged. */
export const mainLifts = (entries: LogEntry[]) =>
  liftsIn(entries).flatMap((lift) => {
    const name = weightedName(lift.name)
    return hasBest(name) ? [{ ...lift, name, key: exerciseKey(name) }] : []
  })

const liftsDone = (entries: LogEntry[]) => {
  const saved = new Map(entries.map((entry) => [entry, entry.logged_at]))
  return [...saved].flatMap(([entry, at]) => mainLifts([entry]).filter(({ reps }) => reps > 0).map((lift) => ({ key: lift.key, name: lift.name, value: lift.weight, reps: lift.reps, id: entry.id, date: lift.date, at })))
}

export interface LiftBest {
  key: string
  name: string
  /** One of the usual boxes. */
  field?: ProfileField
  best?: Best
  /** What was typed, as typed. */
  typed: string
}

/** The usual lifts first, then every other one with a weight in the log, by name. */
export function liftBests(entries: LogEntry[], profile: Profile): LiftBest[] {
  const done = liftsDone(entries)
  const usual = USUAL.map(({ field, label, keys }): LiftBest => {
    const typed = profile[field]
    const best = stands(done.filter(({ key }) => keys.test(key)), typedKg(typed), profile.bestsAt?.[field], heavier)
    return { key: exerciseKey(label), name: label, field, typed, ...(best && { best }) }
  })
  const names = new Map(done.filter(({ key }) => !USUAL.some(({ keys }) => keys.test(key))).map(({ key, name }) => [key, name]))
  const others = [...names].map(([key, name]): LiftBest => {
    const own = Object.entries(profile.bests ?? {}).find(([stored]) => keyNow(stored) === key)?.[1]
    const best = stands(done.filter((lift) => lift.key === key), typedKg(own?.kg ?? ''), own?.at, heavier)
    return { key, name, typed: own?.kg ?? '', ...(best && { best }) }
  })
  return [...usual, ...others.sort((a, b) => a.name.localeCompare(b.name))]
}

const secondsIn = (text: string) => (/^\d+(:\d\d){1,2}$/.test(text.trim()) ? text.trim().split(':').reduce((sum, part) => sum * 60 + Number(part), 0) : undefined)

/** When each day's latest entry was saved, so a run later on the day a time was typed counts. */
function lastSaved(entries: LogEntry[]): Map<string, string> {
  const savedAt = new Map<string, string>()
  for (const { date, logged_at } of entries) if (logged_at > (savedAt.get(date) ?? '')) savedAt.set(date, logged_at)
  return savedAt
}

/** The time for the distance at the pace of the best run that went at least that far. */
export function runBest(entries: LogEntry[], runDays: ReadonlySet<string>, profile: Profile, { field, km }: (typeof RUN_BESTS)[number]): Best | undefined {
  const savedAt = lastSaved(entries)
  const done = runsIn(entries, runDays)
    .filter((run) => run.km >= km)
    .map((run) => ({ value: Math.round(run.pace * km), date: run.date, at: savedAt.get(run.date) ?? run.date }))
  return stands(done, secondsIn(profile[field]), profile.bestsAt?.[field], faster)
}

/** The profile with its bests filled in, for what reads them as text. */
export function withBests(profile: Profile, entries: LogEntry[], runDays: ReadonlySet<string>): Profile {
  const filled = { ...profile }
  for (const { field, best } of liftBests(entries, profile)) if (field && best?.date) filled[field] = String(best.value)
  for (const run of RUN_BESTS) {
    const best = runBest(entries, runDays, profile, run)
    if (best?.date) filled[run.field] = formatDuration(best.value)
  }
  return filled
}

export interface NewBest {
  id: string
  name: string
  /** The logged lines that earned it: each one that beat all before it. */
  lines: string[]
  /** The first time it was done, with nothing to beat. */
  first: boolean
}

/** One thing that can have a best, as one line or run. */
interface Try {
  slot: string
  value: number
  text: string
  date: string
  at: string
  line?: string
  /** With nothing before it, it only sets the mark to beat. */
  needsMark?: true
}

/**
 * The bests set on each day, taking the log line by line. Heaviest weight and fastest time count from the first time on.
 * The most moved in one set, as reps times weight, counts once there is an earlier one to beat. The number of sets does not matter.
 * In one go over the whole log, because the list of all days asks for every one of them.
 */
export function bestsByDay(entries: LogEntry[], runDays: ReadonlySet<string>, profile: Profile): Map<string, NewBest[]> {
  const found = new Map<string, NewBest[]>()
  /** `typed` has what the owner filled in for a slot, and when. */
  const collect = (tries: Try[], typed: Map<string, { value?: number; at?: string }>, isBetter: (a: number, b: number) => boolean) => {
    const days = new Map<string, Try[]>()
    for (const one of tries) days.set(one.date, [...(days.get(one.date) ?? []), one])
    const standing = new Map([...typed].flatMap(([slot, { value }]) => (value === undefined ? [] : [[slot, value] as const])))
    /** The best of what was logged before the figure for it was typed. */
    const before = new Map<string, number>()
    for (const [date, done] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
      const known = new Set(standing.keys())
      /** The last one of a slot is the best of the day. */
      const earned = new Map<string, NewBest>()
      for (const { slot, value, text, at, line, needsMark } of done) {
        const own = typed.get(slot)
        // What was logged before a figure was typed does not undo it, but does count against what else was.
        const isBefore = own?.value !== undefined && !!own.at && at <= own.at
        let old = standing.get(slot)
        const earlier = isBefore ? before.get(slot) : undefined
        if (earlier !== undefined && isBetter(earlier, old!)) old = earlier
        if (old === undefined ? !needsMark : isBetter(value, old)) {
          const lines = [...(earned.get(slot)?.lines ?? []), ...(line ? [line] : [])]
          // Once a day for the pop-up, however often it is raised.
          earned.set(slot, { id: `best-${slot}-${date}`, name: text, lines, first: !known.has(slot) })
        }
        if (old === undefined || isBetter(value, old)) (isBefore ? before : standing).set(slot, value)
      }
      if (earned.size > 0) found.set(date, [...(found.get(date) ?? []), ...earned.values()])
    }
  }

  const ownLifts = [
    ...USUAL.map(({ field, label }) => [exerciseKey(label), { value: typedKg(profile[field]), at: profile.bestsAt?.[field] }] as const),
    ...Object.entries(profile.bests ?? {}).map(([key, { kg, at }]) => [keyNow(key), { value: typedKg(kg), at }] as const),
  ]
  const slotOf = (key: string) => {
    const usual = USUAL.find(({ keys }) => keys.test(key))
    return usual ? exerciseKey(usual.label) : key
  }
  collect(
    liftsDone(entries).flatMap(({ key, name, value, reps, id, date, at }): Try[] => {
      const slot = slotOf(key)
      const weight = { slot, value, text: `${name} ${value} kg`, date, at, line: id }
      if (reps < 2) return [weight]
      // Both dumbbells and both sides count.
      return [weight, { slot: `${slot} in a set`, value: reps * value * timesMoved(name), text: `${name} ${reps}×${value} kg`, date, at, line: id, needsMark: true }]
    }),
    new Map(ownLifts.reverse()),
    heavier,
  )
  const savedAt = lastSaved(entries)
  const runs = runsIn(entries, runDays)
  collect(
    RUN_BESTS.flatMap(({ field, label, km }) =>
      runs.filter((run) => run.km >= km).map(({ date, pace }) => {
        const value = Math.round(pace * km)
        return { slot: field, value, text: `${label} in ${formatDuration(value)}`, date, at: savedAt.get(date) ?? date }
      }),
    ),
    new Map(RUN_BESTS.map(({ field }) => [field as string, { value: secondsIn(profile[field]), at: profile.bestsAt?.[field] }])),
    faster,
  )
  // A line that is both the heaviest and the most in a set is said once, by its weight. No line loses its medal by it.
  for (const [date, bests] of found) {
    const said = bests.filter((best) => {
      const weight = best.id.includes(' in a set-') && bests.find((other) => !other.id.includes(' in a set-') && other.lines.includes(best.lines.at(-1)!))
      if (weight) weight.lines = [...new Set([...best.lines, ...weight.lines])]
      return !weight
    })
    found.set(date, said)
  }
  return found
}
