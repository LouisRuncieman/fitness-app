import { Capacitor, registerPlugin } from '@capacitor/core'
import { computed, ref, watch } from 'vue'
import { cuesBetween, DEFAULTS, MODES, momentAt, phasesOf, type ClockSettings } from './clock'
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

const isAmount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0

function read(): { settings: ClockSettings; run?: Run } {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { settings?: Partial<ClockSettings>; run?: Run }
    const settings: ClockSettings = { ...DEFAULTS, ...stored.settings }
    const amounts = [settings.cap, settings.rest, settings.amrap, settings.every, settings.everyRounds, settings.work, settings.rounds]
    if (!MODES.includes(settings.mode) || !amounts.every(isAmount)) return { settings: DEFAULTS }
    const { run } = stored
    const isRun = run && isAmount(run.counted) && Array.isArray(run.marks) && run.marks.every(isAmount) && (run.startedAt === undefined || isAmount(run.startedAt))
    return { settings, ...(isRun && { run }) }
  } catch {
    return { settings: DEFAULTS }
  }
}

const stored = read()
export const settings = ref(stored.settings)
export const run = ref<Run | undefined>(stored.run)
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
/** Rounds are counted by hand where the clock cannot know them. */
export const countsRounds = computed(() => settings.value.mode === 'stopwatch' || settings.value.mode === 'amrap')
const leadIn = computed(() => (phases.value[0]!.kind === 'ready' ? phases.value[0]!.seconds * 1000 : 0))
/** The seconds each finished round took. */
export const splits = computed(() => {
  const marks = [leadIn.value, ...(run.value?.marks ?? [])]
  return marks.slice(1).map((mark, index) => (mark - marks[index]!) / 1000)
})

function store() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ settings: settings.value, run: run.value }))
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
  if (first && phases.value[0]!.kind === 'work' && settings.value.sound) play('go')
  store()
}

export function pause() {
  now.value = Date.now()
  run.value = { counted: elapsed.value, marks: run.value?.marks ?? [] }
  store()
}

export function mark() {
  now.value = Date.now()
  if (!isRunning.value || !countsRounds.value || moment.value.phase.kind !== 'work') return
  // Also brings the sound back after the app was closed halfway.
  allowSound()
  run.value = { ...run.value!, marks: [...run.value!.marks, elapsed.value] }
  store()
}

export function unmark() {
  if (!run.value) return
  run.value = { ...run.value, marks: run.value.marks.slice(0, -1) }
  store()
}

export function reset() {
  run.value = undefined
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
    // The screen must not go dark in the middle of a workout.
    if (Capacitor.isNativePlatform()) void Screen.keepOn({ on: running }).catch(() => undefined)
  },
  { immediate: true, flush: 'sync' },
)
