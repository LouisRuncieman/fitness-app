import { exerciseKey } from '../log/exercise'
import { keyNow, weightedName } from '../log/library'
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
    const typedBests = Object.entries(profile.bests ?? {})
    // One typed for pull-ups was always about the weight added to them.
    const own = (typedBests.find(([stored]) => keyNow(stored) === key) ?? typedBests.find(([stored]) => exerciseKey(weightedName(keyNow(stored))) === key))?.[1]
    const best = stands(done.filter((lift) => lift.key === key), typedKg(own?.kg ?? ''), own?.at, heavier)
    return { key, name, typed: own?.kg ?? '', ...(best && { best }) }
  })
  return [...usual, ...others.sort((a, b) => a.name.localeCompare(b.name))]
}

const secondsIn = (text: string) => (/^\d+(:\d\d){1,2}$/.test(text.trim()) ? text.trim().split(':').reduce((sum, part) => sum * 60 + Number(part), 0) : undefined)

/** The time for the distance at the pace of the best run that went at least that far. */
export function runBest(entries: LogEntry[], runDays: ReadonlySet<string>, profile: Profile, { field, km }: (typeof RUN_BESTS)[number]): Best | undefined {
  // When that day's latest entry was saved, so a run later on the day a time was typed counts.
  const savedAt = new Map<string, string>()
  for (const { date, logged_at } of entries) if (logged_at > (savedAt.get(date) ?? '')) savedAt.set(date, logged_at)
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

/** A best set today, if there was one to beat. The first time something is done is not a best. */
export function newBests(entries: LogEntry[], runDays: ReadonlySet<string>, profile: Profile, today: string): NewBest[] {
  const before = entries.filter(({ date }) => date < today)
  const now = entries.filter(({ date }) => date === today)
  const had = new Map(liftBests(before, profile).map((lift) => [lift.key, lift]))
  const keyOf = (key: string) => USUAL.find(({ keys }) => keys.test(key))
  const top = new Map<string, { name: string; value: number }>()
  for (const { key, name, value } of liftsDone(now)) {
    const usual = keyOf(key)
    const slot = usual ? exerciseKey(usual.label) : key
    if (value > (top.get(slot)?.value ?? 0)) top.set(slot, { name, value })
  }
  const lifts = [...top].flatMap(([key, { name, value }]) => {
    const old = had.get(key)?.best
    return old && value > old.value ? [{ id: `best-${key}-${value}`, name: `${name} ${value} kg` }] : []
  })
  const runs = RUN_BESTS.flatMap((run) => {
    const old = runBest(before, runDays, profile, run)
    const done = runsIn(now, runDays).filter(({ km }) => km >= run.km)
    const value = done.length > 0 ? Math.round(Math.min(...done.map(({ pace }) => pace)) * run.km) : undefined
    return old && value !== undefined && value < old.value ? [{ id: `best-${run.field}-${value}`, name: `${run.label} in ${formatDuration(value)}` }] : []
  })
  return [...lifts, ...runs]
}
