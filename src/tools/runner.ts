import { Capacitor, registerPlugin } from '@capacitor/core'
import { computed, ref, watch } from 'vue'
import { cuesBetween, DEFAULTS, formatClock, MODES, momentAt, phasesOf, type ClockSettings, LEAD_IN } from './clock'
import { allowSound, play } from './sound'

/*
 * One clock for the whole app, so it carries on while another page is open. It is stored as the moment
 * it started, so it is still right if Android closes the app in the middle of a workout.
 */
interface Run {
  /** The phone's time when it was last started. Undefined while paused. */
  startedAt?: number
  /** Milliseconds counted before that. */
  counted: number
  /** When each round was finished, in milliseconds counted. */
  marks: number[]
}

const KEY = 'clock'
const TICK_MS = 100
/** A double tap is not two rounds. */
const SHORTEST_ROUND_MS = 1000
const SHORTEST_KEPT_MS = 10_000
/** A clock that was forgotten must not empty the battery. */
const SCREEN_ON_MS = 3 * 60 * 60 * 1000

const isAmount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0

/** The countdown of clocks saved before it was shortened, which is part of the time they counted. */
const OLD_LEAD_IN = 10

interface Stored {
  /** The countdown its clocks were timed with. */
  leadIn?: number
  settings: ClockSettings
  run?: Run
  /** The clock before this one, in case it was cleared by accident. */
  last?: { settings: ClockSettings; run: Run }
}

const isRun = (run?: Run): run is Run =>
  !!run && isAmount(run.counted) && Array.isArray(run.marks) && run.marks.every(isAmount) && (run.startedAt === undefined || isAmount(run.startedAt))

function read(): Stored {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Stored>
    const settings: ClockSettings = { ...DEFAULTS, ...stored.settings }
    const amounts = [settings.cap, settings.rest, settings.amrap, settings.every, settings.everyRounds, settings.work, settings.rounds]
    if (!MODES.includes(settings.mode) || !amounts.every(isAmount)) return { settings: DEFAULTS }
    let { run, last } = stored
    if (stored.leadIn !== LEAD_IN) {
      const shorter = (ms: number) => Math.max(0, ms - (OLD_LEAD_IN - LEAD_IN) * 1000)
      const moved = (old: Run): Run => ({ ...old, counted: shorter(old.counted), marks: old.marks.map(shorter) })
      if (isRun(run) && settings.leadIn) run = moved(run)
      if (last && isRun(last.run) && last.settings.leadIn) last = { ...last, run: moved(last.run) }
    }
    return { settings, ...(isRun(run) && { run }), ...(last && isRun(last.run) && { last }) }
  } catch {
    return { settings: DEFAULTS }
  }
}

const stored = read()
export const settings = ref(stored.settings)
export const run = ref<Run | undefined>(stored.run)
export const last = ref(stored.last)
const now = ref(Date.now())

const countedBy = (time: number) => {
  const { startedAt, counted = 0 } = run.value ?? {}
  // Never backwards, even if the phone corrects its time.
  return startedAt === undefined ? counted : counted + Math.max(0, time - startedAt)
}

export const phases = computed(() => phasesOf(settings.value))
export const elapsed = computed(() => countedBy(now.value))
export const moment = computed(() => momentAt(phases.value, elapsed.value))
export const isRunning = computed(() => run.value?.startedAt !== undefined && !moment.value.done)
/** Not one that was forgotten. */
export const isTiming = computed(() => isRunning.value && elapsed.value < SCREEN_ON_MS)
/** Rounds are counted by hand where the clock cannot know them. */
export const countsRounds = computed(() => settings.value.mode === 'stopwatch' || settings.value.mode === 'amrap')
/** What the clock says. */
export const shown = computed(() => {
  const { phase, passed, left } = moment.value
  // Up to the next second when counting down, so it starts at the full time and ends at 0:00.
  if (phase.kind === 'ready') return String(Math.ceil(left))
  return formatClock(settings.value.mode === 'stopwatch' ? passed : Math.ceil(left))
})
const leadIn = computed(() => (phases.value[0]!.kind === 'ready' ? phases.value[0]!.seconds * 1000 : 0))
/** The seconds each finished round took. */
export const splits = computed(() => {
  const marks = [leadIn.value, ...(run.value?.marks ?? [])]
  return marks.slice(1).map((mark, index) => (mark - marks[index]!) / 1000)
})

function store() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ leadIn: LEAD_IN, settings: settings.value, run: run.value, last: last.value }))
  } catch {
    // It keeps going, and is only forgotten if the app closes.
  }
}

export function change(next: Partial<ClockSettings>) {
  settings.value = { ...settings.value, ...next }
  store()
}

export function start() {
  allowSound()
  now.value = Date.now()
  const first = !run.value
  run.value = { counted: 0, marks: [], ...run.value, startedAt: now.value }
  // The beep of the very first moment, which no tick of the timer comes early enough for.
  if (first && settings.value.sound) play(phases.value[0]!.kind === 'ready' ? 'tick' : 'go')
  store()
}

export function pause() {
  tick()
  run.value = { counted: elapsed.value, marks: run.value?.marks ?? [] }
  store()
}

export function mark() {
  // Also brings the sound back after the app was closed halfway.
  allowSound()
  tick()
  // The last round of an AMRAP may end right on time, and is then added afterwards.
  const isLate = moment.value.done && settings.value.mode === 'amrap'
  if (!run.value || !countsRounds.value || moment.value.phase.kind !== 'work' || !(isRunning.value || isLate)) return
  const at = isLate ? leadIn.value + settings.value.amrap * 1000 : elapsed.value
  if (at - (run.value.marks.at(-1) ?? leadIn.value) < SHORTEST_ROUND_MS) return
  run.value = { ...run.value, marks: [...run.value.marks, at] }
  store()
}

export function unmark() {
  if (!run.value) return
  run.value = { ...run.value, marks: run.value.marks.slice(0, -1) }
  store()
}

export function reset() {
  // One started by accident must not take the place of a real one.
  if (run.value && elapsed.value - leadIn.value > SHORTEST_KEPT_MS) last.value = { settings: settings.value, run: { counted: elapsed.value, marks: run.value.marks } }
  run.value = undefined
  store()
}

export function bringBack() {
  if (!last.value) return
  settings.value = last.value.settings
  run.value = last.value.run
  last.value = undefined
  store()
}

const Screen = registerPlugin<{ keepOn(options: { on: boolean }): Promise<void> }>('Screen')

function tick() {
  const before = elapsed.value
  now.value = Date.now()
  if (settings.value.sound) cuesBetween(phases.value, before, elapsed.value).forEach((cue) => play(cue))
}

let timer: ReturnType<typeof setInterval> | undefined
watch(
  isRunning,
  (running) => {
    clearInterval(timer)
    if (running) timer = setInterval(tick, TICK_MS)
  },
  { immediate: true, flush: 'sync' },
)
// The screen must not go dark in the middle of a workout.
watch(
  () => isRunning.value && elapsed.value < SCREEN_ON_MS,
  (on) => {
    if (Capacitor.isNativePlatform()) void Screen.keepOn({ on }).catch(() => undefined)
  },
  { immediate: true, flush: 'sync' },
)
// Android closed the app halfway. Its web view allows sound without a tap.
if (isRunning.value) allowSound()
