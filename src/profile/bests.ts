import { exerciseKey } from '../log/exercise'
import { keyNow } from '../log/library'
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

const liftsDone = (entries: LogEntry[]) => {
  const saved = new Map(entries.map((entry) => [entry, entry.logged_at]))
  return [...saved].flatMap(([entry, at]) => liftsIn([entry]).filter(({ reps }) => reps > 0).map((lift) => ({ key: lift.key, name: lift.name, value: lift.weight, date: lift.date, at })))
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
}

/** One thing that can have a best, on one day. */
interface Try {
  slot: string
  value: number
  text: string
  date: string
  at: string
}

/**
 * The bests set on each day, where there was one to beat. The first time something is done is not a best.
 * In one go over the whole log, because the list of all days asks for every one of them.
 */
export function bestsByDay(entries: LogEntry[], runDays: ReadonlySet<string>, profile: Profile): Map<string, NewBest[]> {
  const found = new Map<string, NewBest[]>()
  /** `typed` has what the owner filled in for a slot, and when. */
  const collect = (tries: Try[], typed: Map<string, { value?: number; at?: string }>, isBetter: (a: number, b: number) => boolean) => {
    const days = new Map<string, Try[]>()
    for (const one of tries) days.set(one.date, [...(days.get(one.date) ?? []), one])
    const standing = new Map([...typed].flatMap(([slot, { value }]) => (value === undefined ? [] : [[slot, value] as const])))
    for (const [date, done] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
      const top = new Map<string, Try>()
      for (const one of done) if (!top.has(one.slot) || isBetter(one.value, top.get(one.slot)!.value)) top.set(one.slot, one)
      for (const [slot, { value, text }] of top) {
        const old = standing.get(slot)
        if (old !== undefined && isBetter(value, old)) found.set(date, [...(found.get(date) ?? []), { id: `best-${slot}-${value}`, name: text }])
      }
      for (const { slot, value, at } of done) {
        const own = typed.get(slot)
        // What was logged before a figure was typed does not undo it.
        if (own?.value !== undefined && own.at && at <= own.at) continue
        const old = standing.get(slot)
        if (old === undefined || isBetter(value, old)) standing.set(slot, value)
      }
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
    liftsDone(entries).map(({ key, name, value, date, at }) => ({ slot: slotOf(key), value, text: `${name} ${value} kg`, date, at })),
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
  return found
}
