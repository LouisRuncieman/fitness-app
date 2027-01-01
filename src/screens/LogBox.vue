<script lang="ts">
/** Chosen with + Add and not finished with Done. Without any number, they go again then, also after another screen or day. */
const fresh = new Set<string>()
</script>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { describe } from '../describe'
import { successBuzz } from '../haptics'
import type { Editor } from '../log/draft'
import { EXERCISE_FIELDS, exerciseKey, formatExercise, isExact, LOAD_FIELDS, startFromPlan, type Exercise } from '../log/exercise'
import { exerciseOf, isSame, lastTimes, mostLogged, stillToDo } from '../log/history'
import { createEntry, editEntry, isExercise, isWhole, type LogEntry } from '../log/log'
import { log, logProblem, refreshLog } from '../log/current'
import { addChosen, addEntries, deleteEntry, saveEffort, saveOrder, saveSkipped, updateEntry } from '../log/storage'
import { bareExercise } from '../program/bare'
import { schedule } from '../program/current'
import { addDays, formatDate } from '../program/program'
import { rpeSoFar } from '../progress/days'
import settings from '../settings.json'
import { readMinimumMode, writeMinimumMode } from '../log/minimumMode'
import { minimumMoves } from '../watch/minimumWork'
import { isLoggedByWatch } from '../watch/activity'
import { dayProgress } from '../watch/workout'
import MinimumList from './MinimumList.vue'
import { asOne, byRound, heirOf, inPlaces, nextRpe, nextValue, roundsOf, setsShown, together, withRounds, typedRpe as typedRpeOf, type Lines, type Place, type RpeChange } from '../log/circuit'
import DayGoals from './DayGoals.vue'
import EntryEditor from './EntryEditor.vue'
import HeartRate from './HeartRate.vue'
import LoggedList from './LoggedList.vue'
import NameSearch from './NameSearch.vue'
import PlannedList from './PlannedList.vue'
import { words } from '../log/words'
import SpokenLog from './SpokenLog.vue'
import { curatedName, libraryNames } from '../log/library'
import { asStored } from '../log/units'
import { useAction } from './useAction'
import { useForms } from './useForms'
import WatchRow from './WatchRow.vue'
import WorkoutSummary from './WorkoutSummary.vue'

/** `date` is the day on screen. `away` is while another page is, as this one is never taken down. */
const props = defineProps<{ today: string; date: string; away?: boolean }>()

const { editor, loaded: formsLoaded, error: editorError, setEditor, load: loadForms, leftOver, clearLeftOver } = useForms()
const section = ref<HTMLElement>()
const entries = computed(() => log.value?.entries ?? [])
const unreadable = computed(() => log.value?.unreadable ?? 0)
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

const shown = computed(() => entries.value.filter((entry) => entry.date === props.date))
const summaries = computed(() => shown.value.filter(isWhole))
/** Shown in the log as well, where their notes are. */
const watched = computed(() => shown.value.filter(isLoggedByWatch))
const exercisesOn = (date: string) => together(entries.value.filter((entry) => entry.date === date && isExercise(entry)))
const exercises = computed(() => exercisesOn(props.date))
const remaining = computed(() => {
  const plans = schedule.value.find((day) => day.date === props.date)?.exercises ?? []
  // Before the log is read, everything would wrongly look undone. Without the program, it would look like a rest day.
  return log.value ? stillToDo(plans, shown.value, log.value.skipped.get(props.date) ?? []) : { todo: [], skipped: [] }
})
const planned = computed(() => remaining.value.todo)
/** Up to version 0.0.25 it was typed on the workout itself. */
const rpe = computed(() => log.value?.efforts.get(props.date) ?? typedRpe.value.whole)
const typedRpe = computed(() => rpeSoFar(shown.value))
/** Exercises still to be chosen, added with + Add. They are nowhere else until then. */
const blanks = ref<string[]>([])
// The library, and nothing else: what is not in it is asked about.
const names = computed(libraryNames)

const findLast = computed(() => lastTimes(entries.value))
const last = (name: string, before = props.date) => findLast.value(name, before)

/** The form of a whole workout: under an entry, "new", or "apart" if its day is not on screen, so it can always be closed. */
const editorPlace = computed(() => {
  const open = editor.value
  if (!open) return undefined
  if (open.date !== props.date) return 'apart'
  if (open.isNew) return !!log.value && summaries.value.length === 0 ? 'new' : 'apart'
  return summaries.value.some(({ id }) => id === open.id) ? open.id : 'apart'
})
const editorProps = computed(
  () =>
    editor.value && {
      editor: editor.value,
      disabled: busy.value,
      error: editorError.value,
    },
)
const editorEvents = {
  change: (exercise: Exercise) => void setEditor({ ...editor.value!, exercise }),
  save: () => void saveEditor(editor.value!),
  cancel: () => void setEditor(undefined),
}

async function openEditor(next: Editor) {
  message.value = ''
  actionError.value = ''
  void setEditor(next)
  await nextTick()
  section.value?.querySelector('.editor')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

async function loadLog() {
  await refreshLog()
}

watch(
  () => props.date,
  () => {
    offerUndo(undefined)
    message.value = ''
    actionError.value = ''
    inMinimum.value = readMinimumMode(props.date)
  },
)

const load = () =>
  run(async () => {
    try {
      await loadForms()
    } finally {
      await loadLog()
    }
    // Typed in the forms of an older version, and never saved. Now everything is, as it is typed.
    if (!log.value || logProblem.value) return
    const old = leftOver(log.value)
    if (old.length > 0) {
      await addEntries(old)
      await loadLog()
      message.value = `Saved what was still in the form for ${formatDate(old[0]!.date)}.`
    }
    await clearLeftOver()
  }, 'Unsaved text could not be restored.')

const newId = () => crypto.randomUUID()

// When a planned exercise is done, the next one moves up under the finger, so a double tap would log both.
const DOUBLE_TAP_MS = 600
let lastDone = -Infinity

const lastDid = ({ name }: Exercise) => last(name)?.exercises[0]
const fromPlan = (plan: Exercise): LogEntry => ({ ...createEntry(newId(), props.date, new Date(), startFromPlan(plan, lastDid(plan))), planned: formatExercise(plan) })
const canTick = (plan: Exercise) => isExact(plan, lastDid(plan))

/** Into the log at once. What the plan leaves open, or is to be changed, is filled in there. */
const didPlanned = (plan: Exercise, isChanged: boolean) => {
  if (performance.now() - lastDone < DOUBLE_TAP_MS) return
  return run(async () => {
    const entry = fromPlan(plan)
    await addEntries([entry])
    lastDone = performance.now()
    successBuzz()
    if (!canTick(plan) || isChanged) isEditing.value = true
    await loadLog()
    if (isEditing.value) await show(entry.id)
  }, 'Not saved.')
}
async function show(id: string) {
  await nextTick()
  section.value?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

const entryOf = ({ id, date, exercise, summary }: Editor): LogEntry => ({ ...createEntry(id, date, new Date(), exercise), ...(summary && { summary }) })

/** Everything that needs no numbers, just as planned. */
const didAll = () => {
  // It moves up under the finger when the last one above it is done.
  if (performance.now() - lastDone < DOUBLE_TAP_MS) return
  const done = planned.value.filter(canTick).map(fromPlan)
  return run(async () => {
    await addEntries(done)
    lastDone = performance.now()
    successBuzz()
    await loadLog()
  }, 'Not saved.')
}

const writeSkipped = (texts: string[]) => {
  const { date } = props
  return run(async () => {
    await saveSkipped(date, texts)
    lastDone = performance.now()
    await loadLog()
  }, 'Not saved.')
}
const skippedTexts = () => log.value?.skipped.get(props.date) ?? []
const skip = (plan: Exercise) => {
  // The next one moves up under the finger, as after a tick.
  if (performance.now() - lastDone < DOUBLE_TAP_MS) return
  return writeSkipped([...skippedTexts(), formatExercise(plan)])
}
const unskip = (plan: Exercise) => {
  const texts = [...skippedTexts()]
  const index = texts.findIndex((text) => isSame(plan, text))
  if (index !== -1) texts.splice(index, 1)
  return writeSkipped(texts)
}

const saveSpoken = (list: LogEntry[]) =>
  run(async () => {
    const { date } = list[0]!
    await addEntries(list)
    successBuzz()
    if (date !== props.date) message.value = `Saved for ${formatDate(date)}.`
    await loadLog()
  }, 'Not saved. Your words are still here.')

/** What is done often and not logged yet today, by its name in the curated list: old free text is no exercise. One tap fills in the numbers of last time. */
const quick = computed(() => {
  if (!log.value) return []
  const today = new Set([...exercises.value.map((entry) => exerciseOf(entry)?.name ?? ''), ...[...planned.value, ...remaining.value.skipped].map(({ name }) => name)].map(exerciseKey))
  return mostLogged(entries.value, addDays(props.date, -settings.logging.quickDays)).flatMap((name) => curatedName(name) ?? []).filter((name) => !today.has(exerciseKey(name))).slice(0, settings.logging.quickExercises)
})
const addBlank = () => {
  isEditing.value = true
  blanks.value = [...blanks.value, newId()]
}
const dropBlank = (id: string) => (blanks.value = blanks.value.filter((other) => other !== id))
/** Sets or reps that were typed in this round of editing. */
const typedIn = new Set<string>()
/** An exercise is in the log as soon as it is chosen, with the numbers of last time to start from. */
const choose = (id: string, name: string) =>
  run(async () => {
    const typed = asStored({ name })
    const before = typed.distance ? undefined : last(typed.name)?.exercises[0]
    const numbers = Object.fromEntries(LOAD_FIELDS.flatMap((key) => (before?.[key] ? [[key, before[key]]] : [])))
    await addEntries([createEntry(id, props.date, new Date(), { ...numbers, ...typed })])
    fresh.add(id)
    dropBlank(id)
    await loadLog()
    await show(id)
  }, 'Not saved.')

const addSummary = () =>
  openEditor({ id: newId(), date: props.date, exercise: { name: 'Workout' }, summary: true, isNew: true })

/** Of a whole workout. */
const edit = (entry: LogEntry) =>
  openEditor({
    id: entry.id,
    date: entry.date,
    exercise: exerciseOf(entry) ?? entry.exercise ?? { name: '' },
    ...(entry.summary && { summary: true }),
    ...(entry.watch && { watchText: entry.raw_text }),
  })

const saveEditor = (entry: Editor) => {
  const { id, date, exercise, isNew } = entry
  return run(async () => {
    if (isNew) {
      await addEntries([entryOf(entry)])
    } else if ((await updateEntry(id, (old) => editEntry(old, exercise))) === 0) throw new Error('It is no longer in the log.')
    lastDone = performance.now()
    successBuzz()
    if (editor.value) await setEditor(undefined)
    if (date !== props.date) message.value = `Saved for ${formatDate(date)}.`
    await loadLog()
  }, 'Not saved.')
}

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
  if (date === props.date) offerUndo({ text: text(lines), date, entries: stored, order: before.map(({ id }) => id) })
  await loadLog()
}
const removeLines = (lines: Lines) =>
  run(() => take((now) => now.filter(({ id }) => lines.some((entry) => entry.id === id)), props.date, ([first]) => `${exerciseOf(first!)?.name ?? first!.raw_text} deleted`), 'Not deleted.')
/** Nothing was filled in, or it was set to none. */
const isEmpty = (entry: LogEntry) => {
  const exercise = exerciseOf(entry)
  if (!exercise) return false
  const isNone = (key: 'sets' | 'reps') => typedIn.has(`${key} ${entry.id}`) && Number(exercise[key] ?? 1) === 0
  // No reps with a weight is a lift that failed, which stays.
  return isNone('sets') || (isNone('reps') && !exercise.weight && !exercise.time && !exercise.distance) || (fresh.has(entry.id) && EXERCISE_FIELDS.every((field) => field === 'name' || !exercise[field]))
}
/** Rows still to be chosen go with the editing. */
const stopEditing = () => {
  isEditing.value = false
  blanks.value = []
}
/** Done, or off to another day or page: exercises that were added and left empty go too. Done can bring them back. */
const finish = async (date = props.date) => {
  stopEditing()
  // A box that was open saves itself when it goes.
  await nextTick()
  // What was typed last is saved before.
  await refreshLog()
  const all = exercisesOn(date)
  if (all.some(isEmpty)) await run(() => take((now) => now.filter(isEmpty), date, () => 'Empty rows removed'), 'Not tidied up.')
  for (const { id } of all) {
    fresh.delete(id)
    typedIn.delete(`sets ${id}`)
    typedIn.delete(`reps ${id}`)
  }
}
/** A whole workout is asked about. */
const remove = (entry: LogEntry) =>
  run(async () => {
    if (!confirm(`Delete "${entry.raw_text}"?`)) return
    await deleteEntry(entry.id)
    await loadLog()
  }, 'Not deleted.')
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

// The log is only read until asked.
const isEditing = ref(false)
// Leaving is the same as Done. Today is ready to be filled in for as long as nothing is.
watch(
  () => (log.value && !props.away ? props.date : undefined),
  (now, before) => {
    if (before && isEditing.value) void finish(before)
    if (now) isEditing.value = now === props.today && exercises.value.length + watched.value.length === 0
  },
  { immediate: true },
)
/** An empty card is there to add to. */
const canAdd = computed(() => isEditing.value || (exercises.value.length === 0 && planned.value.length === 0 && watched.value.length === 0))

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
  adjust([entry], (exercise) => {
    const next = nextValue(key, key === 'sets' ? setsShown(exercise) : exercise[key], by)
    return next === undefined ? undefined : { ...exercise, [key]: next }
  })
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
    const { rpe: _, notes: __, ...numbers } = exerciseOf(now!)!
    const line = { ...createEntry(newId(), now!.date, new Date(), { ...numbers, ...(numbers.sets && { sets: '1' }) }), extra: true as const }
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
  const { date } = props
  return run(async () => {
    await refreshLog()
    const now = new Map(exercisesOn(date).map((entry) => [entry.id, entry]))
    const next = inPlaces(places.map(({ lines, circuit }) => ({ lines: lines.flatMap(({ id }) => now.get(id) ?? []), ...(circuit && { circuit }) })))
    if (next.length === 0) return
    const changed = next.filter((entry) => now.get(entry.id) !== entry)
    if (changed.length > 0) await addEntries(changed)
    await saveOrder(date, next.map(({ id }) => id))
    await loadLog()
  }, 'The new order was not saved.')
}

/** One tap on the RPE of a row, or another typed in its place. */
const changeRpe = (entry: LogEntry, change: RpeChange) => {
  if ('by' in change) offerUndo(undefined)
  return adjust([entry], (exercise) => {
    const before = parseFloat(exercise.rpe?.replace(',', '.') ?? '')
    const next = 'by' in change ? nextRpe(Number.isNaN(before) ? undefined : before, change.by) : typedRpeOf(change.to)
    return next === null ? undefined : { ...exercise, rpe: next === undefined ? '' : String(next) }
  })
}

/** Goes up to draw the choice afresh when it was not stored. */
const ratings = ref(0)

const rate = (rpe: number | undefined) => {
  const { date } = props
  return run(async () => {
    try {
      await saveEffort(date, rpe)
    } catch (cause) {
      ratings.value++
      throw cause
    }
    if (rpe !== undefined) successBuzz()
    await loadLog()
  }, 'Not saved.')
}

// Undo tick appears where Tick it off was, so a double tap would do both.
let lastTick = -Infinity
const isDoubleTap = () => performance.now() - lastTick < DOUBLE_TAP_MS

/** Ticks off the daily minimum, or the whole program, without saying what was done. */
const tick = (kind: 'minimum' | 'program') => {
  if (isDoubleTap()) return
  const { date } = props
  return run(async () => {
    const raw_text = kind === 'minimum' ? `${settings.minimumMinutes}-minute minimum done` : 'Whole program done'
    // One id a day, so it cannot be ticked twice.
    await addEntries([{ id: `${kind}-${date}`, date, logged_at: new Date().toISOString(), raw_text, [kind]: true }])
    successBuzz()
    await loadLog()
    lastTick = performance.now()
  }, 'Not ticked off.')
}

/** Takes the tick away again. What the watch or the user logged stays. */
const untick = (kind: 'minimum' | 'program') => {
  if (isDoubleTap()) return
  const ticks = shown.value.filter((entry) => entry[kind])
  return run(async () => {
    for (const { id } of ticks) await deleteEntry(id)
    await loadLog()
    lastTick = performance.now()
  }, 'The tick was not undone.')
}
const plan = computed(() => schedule.value.find((day) => day.date === props.date))
const inMinimum = ref(readMinimumMode(props.date))
/** What the goals are about. Days gone by show both, as they were. */
const focus = computed((): 'program' | 'minimum' | undefined => {
  if (props.date !== props.today || !plan.value || !log.value) return undefined
  // Once it is done, the whole session is back in view.
  return inMinimum.value && dayProgress(shown.value, settings.minimumMinutes).done < 1 ? 'minimum' : 'program'
})
const setMinimum = (isOn: boolean) => {
  inMinimum.value = isOn
  writeMinimumMode(isOn ? props.date : undefined)
}
/** Those with nothing logged yet, with the numbers one tap will log, shown as they are. */
const moves = computed(() => {
  const done = exercises.value.map((entry) => exerciseKey(exerciseOf(entry)?.name ?? ''))
  const left = plan.value ? minimumMoves(plan.value).filter(({ name }) => !done.includes(exerciseKey(name))) : []
  return left.map((move) => {
    // "1 sets" on its own says nothing.
    const { rpe: _, notes: __, sets: _sets, ...numbers } = startFromPlan(move, lastDid(move))
    return { ...numbers, ...(numbers.reps && { sets: '1' }) }
  })
})
/** One set, beside the plan and not in place of it, which is still there to do. */
const didMove = (move: Exercise) => {
  if (performance.now() - lastDone < DOUBLE_TAP_MS) return
  const { date } = props
  return run(async () => {
    await addEntries([{ ...createEntry(newId(), date, new Date(), move), extra: true as const }])
    lastDone = performance.now()
    successBuzz()
    await loadLog()
  }, 'Not saved.')
}

const goalProps = computed(() => ({
  ...(focus.value && { show: focus.value }),
  key: `${props.date} ${ratings.value}`,
  date: props.date,
  today: props.today,
  entries: shown.value,
  ...(rpe.value !== undefined && { rpe: rpe.value }),
  canClear: log.value?.efforts.has(props.date) ?? false,
  ...(typedRpe.value.exercises !== undefined && { fallback: typedRpe.value.exercises }),
  disabled: busy.value,
}))
const goalEvents = { tick, untick, rate, mode: setMinimum }

onMounted(load)
</script>

<template>
  <section ref="section" class="mt-3 space-y-3">
    <p v-if="actionError" class="panel" role="alert">{{ actionError }}</p>

    <!-- An unfinished edit whose own box is not on screen. -->
    <div v-if="editor && editorProps && editorPlace === 'apart'" class="panel">
      <h2 class="font-display text-xl">Not finished</h2>
      <p class="text-muted">
        {{ formatDate(editor.date) }}
      </p>
      <p v-if="editor.watchText" class="log-text">{{ editor.watchText }}</p>
      <EntryEditor v-bind="editorProps" v-on="editorEvents" />
    </div>

    <!-- What was done comes right after the plan, but an empty box does not. -->
    <DayGoals v-if="summaries.length === 0" v-bind="goalProps" v-on="goalEvents" />

    <WorkoutSummary
      v-if="log"
      :entries="summaries"
      :disabled="busy"
      :editing="!!editor"
      :editor-for="editorPlace"
      @add="addSummary"
      @edit="edit"
      @remove="remove"
    >
      <template #editor><EntryEditor v-if="editorProps" v-bind="editorProps" v-on="editorEvents" /></template>
    </WorkoutSummary>

    <DayGoals v-if="summaries.length > 0" v-bind="goalProps" v-on="goalEvents" />

    <p v-if="message" class="panel" role="status">{{ message }}</p>

    <!-- One card: what was done, what the plan still has ready to log, and the ways to add more. -->
    <div class="panel">
      <div class="flex items-center justify-between gap-3">
        <h2 class="font-display text-xl">Log</h2>
        <button v-if="watched.length + exercises.length + planned.length + blanks.length > 0" type="button" class="press -my-2 min-h-12 px-2 text-sm font-semibold underline" :aria-label="isEditing ? 'Finish editing the log' : 'Edit the log'" @click="isEditing ? finish() : (isEditing = true)">{{ isEditing ? 'Done' : 'Edit' }}</button>
      </div>
      <ul v-if="watched.length > 0" aria-label="From the watch">
        <WatchRow v-for="entry in watched" :key="entry.id" :entry="entry" :locked="!isEditing" :disabled="busy || editor?.id === entry.id" @note="noteWatched(entry, $event)" />
      </ul>
      <LoggedList
        v-if="exercises.length > 0"
        :class="{ 'mt-4': watched.length > 0 }"
        :entries="exercises"
        :disabled="busy"
        :place="place"
        :locked="!isEditing"
        :names="names"
        :last="last"
        @set="set"
        @step="step"
        @note="(entry, text) => set(entry, 'notes', text)"
        @rename="rename"
        @remove="removeLines"
        @more="more"
        @split="split"
        @merge="merge"
        @rounds="changeRounds"
        @rpe="changeRpe"
      />

      <MinimumList v-if="focus === 'minimum'" :moves="moves" :any-one="/^(light|metcon)/i.test(bareExercise(plan) ?? '')" :disabled="busy" @did="didMove" />
      <PlannedList
        v-else-if="planned.length > 0 || remaining.skipped.length > 0"
        :class="exercises.length + watched.length > 0 ? 'mt-5 border-t border-line pt-3' : 'mt-3'"
        :title="shown.some(({ program }) => program) ? 'Not logged yet' : 'Not done yet'"
        :plans="planned"
        :skipped="remaining.skipped"
        :last="last"
        :disabled="busy"
        :can-tick="canTick"
        @did="didPlanned"
        @did-all="didAll"
        @skip="skip"
        @unskip="unskip"
      />

      <!-- As many as wanted, each to be chosen in its own time. -->
      <NameSearch v-for="(id, index) in blanks" :key="id" class="mt-3" :names="names" :quick="index === 0 ? quick : []" :disabled="busy" @pick="choose(id, $event)" @cancel="dropBlank(id)" />
      <button v-if="canAdd && (!settings.ai || !words)" type="button" class="button-quiet mt-3 min-h-11 w-full py-1" aria-label="Add an exercise" @click="addBlank">+ Add</button>
      <!-- Words that were not logged yet stay in sight. With AI off, they wait. -->
      <SpokenLog v-if="settings.ai && log && (words || canAdd)" class="mt-3" :date="date" :names="names" :disabled="busy" :seen-ids="log.seenIds" @save="saveSpoken" />
    </div>

    <div v-if="undo" class="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex min-h-12 items-center justify-between gap-3 rounded-full bg-ink pr-2 pl-5 text-sm text-page" role="status">
      <span class="truncate">{{ undo.text }}</span>
      <button type="button" class="press min-h-12 shrink-0 px-4 font-semibold underline" :disabled="busy" @click="bringBack">Undo</button>
    </div>

    <HeartRate v-for="entry in summaries.filter(({ watch }) => watch?.curve)" :key="entry.id" :entry="entry" :entries="entries" />

    <div v-if="unreadable > 0 || logProblem || (!formsLoaded && !busy)" class="panel space-y-3">
      <p v-if="unreadable > 0">{{ unreadable }} damaged log lines could not be read. They are still in the file.</p>
      <p v-if="logProblem" role="alert">{{ logProblem }}</p>
      <button v-if="logProblem || (!formsLoaded && !busy)" class="button-quiet" :disabled="busy" @click="load">Try again</button>
    </div>
  </section>
</template>
