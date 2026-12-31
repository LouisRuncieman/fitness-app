import type { Night } from '../log/log'

/** From one moment to another, in milliseconds since 1970. */
export interface Span {
  from: number
  to: number
}
export interface Sleep extends Span {
  stages: (Span & { stage: string })[]
}
/**
 * At least half of it lies in the other one, so they are the same night. Any less, and a doze before
 * midnight would pull the whole night after it into the wrong day.
 */
export function isPartOf(sleep: { from: string; to: string }, night: { from: string; to: string }): boolean {
  const [from, to] = [Date.parse(sleep.from), Date.parse(sleep.to)]
  return Math.min(Date.parse(night.to), to) - Math.max(Date.parse(night.from), from) >= (to - from) / 2
}
export interface Beat {
  time: number
  bpm: number
}

const MINUTE = 60_000

/** Joins what overlaps, because the same night can be there twice. */
export function joined(spans: Span[]): Span[] {
  const result: Span[] = []
  for (const { from, to } of [...spans].filter((span) => span.to > span.from).sort((a, b) => a.from - b.from)) {
    const last = result.at(-1)
    if (last && from <= last.to) last.to = Math.max(last.to, to)
    else result.push({ from, to })
  }
  return result
}

const minutes = (spans: Span[]) => Math.round(joined(spans).reduce((sum, { from, to }) => sum + to - from, 0) / MINUTE)

const BIN = 5 * MINUTE
/** Half an hour, so that one strange reading does not decide it. */
const BINS = 6
const LEAST_BINS = 4

/** The lowest half hour of the night. Undefined if there are too few readings to tell. */
export function lowestPulse(beats: Beat[], asleep: Span[]): number | undefined {
  let lowest = Infinity
  for (const { from, to } of joined(asleep)) {
    const bins = new Map<number, number[]>()
    for (const { time, bpm } of beats) {
      if (time < from || time >= to) continue
      const bin = Math.floor((time - from) / BIN)
      bins.set(bin, [...(bins.get(bin) ?? []), bpm])
    }
    const means = new Map([...bins].map(([bin, values]) => [bin, values.reduce((a, b) => a + b, 0) / values.length]))
    for (let start = 0; start + BINS <= Math.ceil((to - from) / BIN); start++) {
      const known = Array.from({ length: BINS }, (_, index) => means.get(start + index)).filter((value) => value !== undefined)
      if (known.length >= LEAST_BINS) lowest = Math.min(lowest, known.reduce((a, b) => a + b, 0) / known.length)
    }
  }
  return lowest === Infinity ? undefined : Math.round(lowest * 10) / 10
}

/** When someone was asleep: without the times awake, if the watch tells them apart. */
export const asleepIn = (sleeps: Sleep[]): Span[] =>
  joined(sleeps.flatMap(({ stages, from, to }) => (stages.length > 0 ? stages.filter(({ stage }) => stage !== 'awake' && stage !== 'inBed') : [{ from, to }])))

/** All sleep that ended on one day, naps and broken nights included, as one night. */
export function nightFrom(sleeps: Sleep[], beats: Beat[]): Night {
  const asleep = asleepIn(sleeps)
  const stages = sleeps.flatMap((sleep) => sleep.stages)
  const inStage = (name: string) => minutes(stages.filter(({ stage }) => stage === name))
  const pulse = lowestPulse(beats, asleep)
  return {
    asleep: minutes(asleep),
    from: new Date(Math.min(...sleeps.map(({ from }) => from))).toISOString(),
    to: new Date(Math.max(...sleeps.map(({ to }) => to))).toISOString(),
    ...(stages.length > 0 && { awake: inStage('awake'), deep: inStage('deep'), rem: inStage('rem') }),
    ...(pulse !== undefined && { pulse }),
  }
}
