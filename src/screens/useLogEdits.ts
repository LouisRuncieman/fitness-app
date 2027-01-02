import { computed, onUnmounted, ref } from 'vue'
import { describe } from '../describe'
import { asOne, byRound, heirOf, inPlaces, oneMore, roundsOf, together, withRounds, withRpe, withStep, type Lines, type Place, type RpeChange } from '../log/circuit'
import { log, refreshLog } from '../log/current'
import type { Exercise } from '../log/exercise'
import { exerciseOf } from '../log/history'
import { createEntry, editEntry, isExercise, type LogEntry } from '../log/log'
import { addChosen, addEntries, deleteEntry, saveOrder } from '../log/storage'
import { useAction } from './useAction'

/**
 * What changes the exercises logged on the day shown: typing and stepping, circuits, order, deleting, and
 * bringing back what was deleted. Everything is saved at once.
 */
export function useLogEdits(shownDate: () => string, newId: () => string) {
  const entries = computed(() => log.value?.entries ?? [])
  const loadLog = () => refreshLog()
  /** Sets or reps that were typed in this round of editing. */
  const typedIn = new Set<string>()

  const { busy, message, error: actionError, run: act } = useAction()
  /** What was just deleted, to bring back. Only until something else is changed. */
  const undo = ref<{ text: string; date: string; entries: LogEntry[]; order: string[] }>()
  const UNDO_MS = 10_000
  let forget: ReturnType<typeof setTimeout> | undefined
  function offerUndo(offer: typeof undo.value) {
    clearTimeout(forget)
    undo.value = offer
    if (offer) forget = setTimeout(() => (undo.value = undefined), UNDO_MS)
  }
  onUnmounted(() => clearTimeout(forget))
  const run: typeof act = (action, failure) => {
    if (!busy.value) offerUndo(undefined)
    return act(action, failure)
  }

  const exercisesOn = (date: string) => together(entries.value.filter((entry) => entry.date === date && isExercise(entry)))
  const exercises = computed(() => exercisesOn(shownDate()))
  /** Some lines go, and can be brought back. The next round stands for the plan when the line that did is gone. */
  async function take(gone: (now: LogEntry[]) => LogEntry[], date: string, text: (gone: LogEntry[]) => string) {
    // A tap on a plus may still have been on its way, and has to come back too.
    await refreshLog()
    const before = exercisesOn(date)
    const lines = gone(before)
    if (lines.length === 0) return
    const touched = new Set(lines.map(({ id }) => id))
    const heirs = lines.flatMap((entry) => heirOf(entry, before.filter((other) => other === entry || !touched.has(other.id))) ?? [])
    if (heirs.length > 0) await addEntries(heirs)
    for (const { id } of lines) await deleteEntry(id)
    const stored = entries.value.filter(({ id }) => touched.has(id) || heirs.some((heir) => heir.id === id))
    if (date === shownDate()) offerUndo({ text: text(lines), date, entries: stored, order: before.map(({ id }) => id) })
    await loadLog()
  }
  const removeLines = (lines: Lines) =>
    run(() => take((now) => now.filter(({ id }) => lines.some((entry) => entry.id === id)), shownDate(), ([first]) => `${exerciseOf(first!)?.name ?? first!.raw_text} deleted`), 'Not deleted.')
  const bringBack = () => {
    const offer = undo.value
    if (!offer) return
    return run(async () => {
      try {
        await addEntries(offer.entries)
        await saveOrder(offer.date, offer.order)
      } catch (cause) {
        offerUndo(offer)
        throw cause
      }
      await loadLog()
    }, 'Not brought back.')
  }

  /** Changes lines as they are in the log by then. Taps are written in turn, so none is lost to another. */
  async function adjust(lines: LogEntry[], become: (exercise: Exercise) => Exercise | undefined, finish = (entry: LogEntry, _before: LogEntry) => entry) {
    actionError.value = ''
    // Something else can still be brought back, also by the tap that ends the typing.
    if (undo.value?.entries.some(({ id }) => lines.some((entry) => entry.id === id))) offerUndo(undefined)
    try {
      await addChosen(({ entries: all }) =>
        all.flatMap((entry) => {
          const exercise = lines.some(({ id }) => id === entry.id) && exerciseOf(entry)
          const next = exercise && become(exercise)
          return next ? [finish(editEntry(entry, next), entry)] : []
        }),
      )
      await loadLog()
    } catch (cause) {
      actionError.value = `Not saved. ${describe(cause)}`
    }
  }
  const step = (entry: LogEntry, key: 'sets' | 'reps' | 'weight', by: number) =>
    adjust([entry], (exercise) => withStep(exercise, key, by))
  const set = (entry: LogEntry, key: keyof Exercise, value: string) => {
    if (key === 'sets' || key === 'reps') typedIn.add(`${key} ${entry.id}`)
    return adjust([entry], (exercise) => ({ ...exercise, [key]: value }))
  }
  /** All that can be changed of a workout from the watch. */
  async function noteWatched({ id }: LogEntry, notes: string) {
    actionError.value = ''
    // What was just deleted can still be brought back, also by the tap that ends the typing.
    try {
      await addChosen(({ entries: all }) => all.filter((entry) => entry.id === id).map((entry) => editEntry(entry, { name: '', ...entry.exercise, notes })))
      await loadLog()
    } catch (cause) {
      actionError.value = `Not saved. ${describe(cause)}`
    }
  }
  /** All its lines at once, so more sets of it stay more sets of it, and do not stand for another planned exercise. */
  const rename = (lines: Lines, name: string) =>
    adjust(
      lines,
      (exercise) => ({ ...exercise, name }),
      (entry, before) => (before.extra && before.id !== lines[0]!.id ? { ...entry, extra: true } : entry),
    )

  /** The day's exercises with some of them replaced by others. */
  const replaced = (old: LogEntry[], lines: LogEntry[]) => exercises.value.flatMap((entry) => (entry.id === old[0]!.id ? lines : old.some(({ id }) => id === entry.id) ? [] : entry))
  /**
   * Writes what becomes of some lines, and then where the new ones stand. A tap on a plus may still have been
   * on its way, so they are read again first.
   */
  const change = (tapped: LogEntry[], become: (lines: LogEntry[]) => { lines: LogEntry[]; order?: LogEntry[]; gone?: LogEntry[]; undo?: string } | undefined) =>
    run(async () => {
      await refreshLog()
      const now = exercises.value.filter(({ id }) => tapped.some((entry) => entry.id === id))
      const next = now.length > 0 ? become(now) : undefined
      if (!next) return
      await addEntries(next.lines)
      if (next.order) await saveOrder(now[0]!.date, next.order.map(({ id }) => id))
      const order = exercises.value.map(({ id }) => id)
      for (const { id } of next.gone ?? []) await deleteEntry(id)
      if (next.undo) offerUndo({ text: next.undo, date: now[0]!.date, entries: now, order })
      await loadLog()
    }, 'Not saved.')
  const inCircuit = (circuit: string) => exercises.value.filter((entry) => entry.circuit === circuit)

  /** Another line of the same exercise, for a set with other numbers. It starts as a copy. */
  const more = (entry: LogEntry) =>
    change([entry], ([now]) => {
      const line = { ...createEntry(newId(), now!.date, new Date(), oneMore(exerciseOf(now!)!)), extra: true as const }
      return { lines: [line], order: replaced([now!], [now!, line]) }
    })
  const split = (entry: LogEntry) =>
    change([entry], ([now]) => {
      const lines = byRound(now!, roundsOf(inCircuit(now!.circuit!)), newId)
      return { lines, order: replaced([now!], lines) }
    })
  const changeRounds = (circuit: string, by: number) =>
    change(inCircuit(circuit), (before) => {
      const lines = withRounds(before, roundsOf(before) + by, newId)
      const gone = before.filter(({ id }) => !lines.some((entry) => entry.id === id))
      return { lines, order: replaced(before, lines), gone, ...(gone.length > 0 && { undo: 'Last round deleted' }) }
    })
  const merge = (lines: Lines) =>
    change(lines, (now) => {
      const line = asOne(now)
      return line && { lines: [line], gone: now.slice(1) }
    })

  /** Where exercises were dragged to, and the circuits that makes. */
  const place = (places: Place[]) => {
    // The day on screen can change while it is being saved.
    const day = shownDate()
    return run(async () => {
      await refreshLog()
      const now = new Map(exercisesOn(day).map((entry) => [entry.id, entry]))
      const next = inPlaces(places.map(({ lines, circuit }) => ({ lines: lines.flatMap(({ id }) => now.get(id) ?? []), ...(circuit && { circuit }) })))
      if (next.length === 0) return
      const changed = next.filter((entry) => now.get(entry.id) !== entry)
      if (changed.length > 0) await addEntries(changed)
      await saveOrder(day, next.map(({ id }) => id))
      await loadLog()
    }, 'The new order was not saved.')
  }

  /** One tap on the RPE of a row, or another typed in its place. */
  const changeRpe = (entry: LogEntry, change: RpeChange) => {
    if ('by' in change) offerUndo(undefined)
    return adjust([entry], (exercise) => withRpe(exercise, change))
  }

  return { busy, message, actionError, run, undo, bringBack, forgetUndo: () => offerUndo(undefined), exercisesOn, exercises, take, removeLines, noteWatched, typedIn, set, step, rename, more, split, changeRounds, merge, place, changeRpe }
}
