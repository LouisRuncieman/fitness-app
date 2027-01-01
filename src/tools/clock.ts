/** The clocks on the wall of a CrossFit gym, worked out from the time passed, so none of them can drift. */
export const MODES = ['stopwatch', 'amrap', 'emom', 'intervals'] as const
export type Mode = (typeof MODES)[number]

/** Times are in seconds. */
export interface ClockSettings {
  mode: Mode
  leadIn: boolean
  sound: boolean
  /** When the stopwatch stops by itself. 0 is never. */
  cap: number
  amrap: number
  every: number
  everyRounds: number
  work: number
  rest: number
  rounds: number
}

export const DEFAULTS: ClockSettings = {
  mode: 'stopwatch',
  leadIn: true,
  sound: true,
  cap: 0,
  amrap: 15 * 60,
  every: 60,
  everyRounds: 15,
  work: 20,
  rest: 10,
  rounds: 8,
}

export const LEAD_IN = 3

export interface Phase {
  kind: 'ready' | 'work' | 'rest'
  /** Infinity for a stopwatch without a cap. */
  seconds: number
  round: number
}

export function phasesOf(settings: ClockSettings): Phase[] {
  const work = (seconds: number, round = 1): Phase => ({ kind: 'work', seconds, round })
  const rounds = (count: number) => Array.from({ length: count }, (_, index) => index + 1)
  const phases = {
    stopwatch: () => [work(settings.cap || Infinity)],
    amrap: () => [work(settings.amrap)],
    emom: () => rounds(settings.everyRounds).map((round) => work(settings.every, round)),
    intervals: () =>
      rounds(settings.rounds).flatMap((round): Phase[] =>
        // No rest after the last round, which would only delay the end.
        settings.rest > 0 && round < settings.rounds ? [work(settings.work, round), { kind: 'rest', seconds: settings.rest, round }] : [work(settings.work, round)],
      ),
  }[settings.mode]()
  return settings.leadIn ? [{ kind: 'ready', seconds: LEAD_IN, round: 1 }, ...phases] : phases
}

export interface Moment {
  phase: Phase
  /** Seconds into this phase, and left of it. */
  passed: number
  left: number
  done: boolean
}

export function momentAt(phases: Phase[], ms: number): Moment {
  let start = 0
  for (const phase of phases) {
    const passed = ms / 1000 - start
    if (passed < phase.seconds) return { phase, passed, left: phase.seconds - passed, done: false }
    start += phase.seconds
  }
  const phase = phases.at(-1)!
  return { phase, passed: phase.seconds, left: 0, done: true }
}

export type Cue = 'tick' | 'go' | 'rest' | 'end'

/** A sound that comes too late is worse than none, such as after the phone was asleep. */
const LATE_MS = 500

/** What should sound after `from`, up to and including `to`: 3, 2, 1 before every change, and the change itself. */
export function cuesBetween(phases: Phase[], from: number, to: number): Cue[] {
  const cues: Cue[] = []
  const add = (cue: Cue, at: number) => {
    if (at > from && at <= to && to - at < LATE_MS) cues.push(cue)
  }
  let end = 0
  phases.forEach(({ kind, seconds }, index) => {
    end += seconds * 1000
    const next = phases[index + 1]
    // The countdown beeps through, however short.
    if (seconds > 3 || kind === 'ready') for (const before of [3, 2, 1]) add('tick', end - before * 1000)
    add(!next ? 'end' : next.kind === 'rest' ? 'rest' : 'go', end)
  })
  return cues
}

/** Seconds as on a gym clock: 0:09, 12:30, 1:02:03. */
export function formatClock(seconds: number): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return `${hours > 0 ? `${hours}:${pad(minutes)}` : minutes}:${pad(Math.floor(seconds % 60))}`
}
