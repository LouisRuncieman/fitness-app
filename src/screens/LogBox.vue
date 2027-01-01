<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { describe } from '../describe'
import { successBuzz } from '../haptics'
import { createDraft, draftEntry, editDraft, isBlank, type Editor } from '../log/draft'
import { exerciseKey, formatExercise, isExact, startFromPlan, type Exercise } from '../log/exercise'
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
import { dayProgress } from '../watch/workout'
import MinimumList from './MinimumList.vue'
import { asOne, byRound, heirOf, inPlaces, nextValue, roundsOf, setsShown, together, withRounds, withRpe, type Lines, type Place } from '../log/circuit'
import DayGoals from './DayGoals.vue'
import EntryEditor from './EntryEditor.vue'
import HeartRate from './HeartRate.vue'
import LoggedList from './LoggedList.vue'
import NewExercise from './NewExercise.vue'
import PlannedList from './PlannedList.vue'
import { words } from '../log/words'
import SpokenLog from './SpokenLog.vue'
import { libraryNames } from '../log/library'
import { useAction } from './useAction'
import { useForms } from './useForms'
import WorkoutSummary from './WorkoutSummary.vue'

/** `date` is the day on screen. */
const props = defineProps<{ today: string; date: string }>()

const { draft, editor, loaded: draftLoaded, error: draftError, setDraft, setEditor, load: loadForms, clearSaved } = useForms(props.date)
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
const isOtherDay = computed(() => !isBlank(draft.value) && draft.value.date !== props.date)
/** Once the workout is in, there is mostly nothing left to type. */
const adding = ref(false)
const form = ref<InstanceType<typeof NewExercise>>()
async function type() {
  adding.value = true
  // More is likely to follow.
  isEditing.value = true
  // The button is gone, so a screen reader would lose its place.
  await nextTick()
  form.value?.focus()
}
const formOpen = computed(() => adding.value || !isBlank(draft.value) || draftError.value !== '')
// The library, and nothing else: what is not in it is asked about.
const names = computed(libraryNames)

const findLast = computed(() => lastTimes(entries.value))
const last = (name: string, before = props.date) => findLast.value(name, before)

/**
 * The box the editor opens in: an entry's id, "new" for a workout, or a planned exercise. It is
 * "apart" if that box is not on screen, on another day for instance, so it can always be closed.
 */
const editorPlace = computed(() => {
  const open = editor.value
  if (!open) return undefined
  if (open.date !== props.date) return 'apart'
  const { plan } = open
  if (plan) return planned.value.find((item) => formatExercise(item) === formatExercise(plan)) ?? 'apart'
  if (open.isNew) return !!log.value && summaries.value.length === 0 ? 'new' : 'apart'
  return shown.value.some(({ id }) => id === open.id) ? open.id : 'apart'
})
const editorProps = computed(
  () =>
    editor.value && {
      editor: editor.value,
      disabled: busy.value,
      names: names.value,
      last: last(editor.value.exercise.name, editor.value.date),
      error: draftError.value,
    },
)
const editorEvents = {
  change: (exercise: Exercise) => void setEditor({ ...editor.value!, exercise }),
  save: () => void saveEditor(editor.value!),
  cancel: () => void setEditor(undefined),
  remove: () => {
    const entry = entries.value.find(({ id }) => id === editor.value!.id)
    if (entry) void remove(entry)
  },
}

async function openEditor(next: Editor) {
  message.value = ''
  actionError.value = ''
  void setEditor(next)
  await nextTick()
  section.value?.querySelector('.editor')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

/** Puts the form away, and what was in it. */
function cancelNew() {
  adding.value = false
  if (!isBlank(draft.value)) void setDraft(createDraft(props.date, { name: '' }))
}

const onDraftChange = (exercise: Exercise) => {
  // Or it would close when the last letter is taken away.
  adding.value = true
  message.value = ''
  void setDraft(editDraft(draft.value, exercise, props.date))
}

async function loadLog() {
  if (await refreshLog()) await clearSaved(log.value!.seenIds)
}

watch(
  () => props.date,
  () => {
    adding.value = false
    isEditing.value = false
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
  }, 'Unsaved text could not be restored.')

const save = () =>
  run(async () => {
    const { date } = draft.value
    await addEntries([draftEntry(draft.value, new Date())])
    successBuzz()
    if (date !== props.date) message.value = `Saved for ${formatDate(date)}.`
    await setDraft(createDraft(props.date))
    adding.value = false
    await loadLog()
  }, 'Not saved. It is still in the form.')

const newId = () => crypto.randomUUID()

// When a planned exercise is done, the next one moves up under the finger, so a double tap would log both.
const DOUBLE_TAP_MS = 600
let lastDone = -Infinity

const lastDid = ({ name }: Exercise) => last(name)?.exercises[0]
const fromPlan = (plan: Exercise): Editor => ({ id: newId(), date: props.date, exercise: startFromPlan(plan, lastDid(plan)), plan, isNew: true })
const canTick = (plan: Exercise) => isExact(plan, lastDid(plan))

const didPlanned = (plan: Exercise, isChanged: boolean) => {
  if (performance.now() - lastDone < DOUBLE_TAP_MS) return
  if (canTick(plan) && !isChanged) void saveEditor(fromPlan(plan))
  else void openEditor(fromPlan(plan))
}

const entryOf = ({ id, date, exercise, plan, summary }: Editor): LogEntry => ({
  ...createEntry(id, date, new Date(), exercise),
  ...(plan && { planned: formatExercise(plan) }),
  ...(summary && { summary }),
})

/** Everything that needs no numbers, just as planned. */
const didAll = () => {
  // It moves up under the finger when the last one above it is done.
  if (performance.now() - lastDone < DOUBLE_TAP_MS) return
  const done = planned.value.filter(canTick).map((plan) => entryOf(fromPlan(plan)))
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

/** What is done often and not logged yet today. One tap fills in the numbers of last time. */
const quick = computed(() => {
  if (!log.value) return []
  const today = new Set([...exercises.value.map((entry) => exerciseOf(entry)?.name ?? ''), ...[...planned.value, ...remaining.value.skipped].map(({ name }) => name)].map(exerciseKey))
  return mostLogged(entries.value, addDays(props.date, -settings.logging.quickDays)).filter((name) => !today.has(exerciseKey(name))).slice(0, settings.logging.quickExercises)
})
const pickQuick = (name: string) => {
  const { rpe: _, notes: __, ...numbers } = last(name)?.exercises[0] ?? { name }
  onDraftChange({ ...numbers, name })
}

const formProps = computed(() => ({
  draft: draft.value,
  date: props.date,
  quick: quick.value,
  names: names.value,
  last: last(draft.value.exercise.name, isOtherDay.value ? draft.value.date : props.date),
  disabled: busy.value || !draftLoaded.value,
  error: draftError.value,
}))
const formEvents = {
  change: onDraftChange,
  quick: pickQuick,
  move: () => void setDraft(createDraft(props.date, draft.value.exercise)),
  save: () => void save(),
  cancel: cancelNew,
}

const addSummary = () =>
  openEditor({ id: newId(), date: props.date, exercise: { name: 'Workout' }, summary: true, isNew: true })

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

/** An exercise goes at once and can be brought back. A whole workout is asked about. */
const remove = (shownEntry: LogEntry) =>
  run(async () => {
    if (!isExercise(shownEntry) && !confirm(`Delete "${shownEntry.raw_text}"?`)) return
    // A tap on a plus may still have been on its way, and has to come back too.
    await refreshLog()
    const entry = entries.value.find(({ id }) => id === shownEntry.id) ?? shownEntry
    const before = exercisesOn(entry.date)
    const heir = heirOf(entry, before)
    if (heir) await addEntries([heir])
    await deleteEntry(entry.id)
    if (editor.value?.id === entry.id) await setEditor(undefined)
    if (isExercise(entry)) offerUndo({ text: `${exerciseOf(entry)?.name ?? entry.raw_text} deleted`, date: entry.date, entries: before.filter(({ id }) => id === entry.id || id === heir?.id), order: before.map(({ id }) => id) })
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
/** A new circuit. It is only in the log once an exercise is dragged into it. */
const started = ref<string>()
const isStarted = computed(() => !!started.value && !exercises.value.some(({ circuit }) => circuit === started.value))
watch(isEditing, (isOn) => {
  if (!isOn) started.value = undefined
})
/** An empty card is there to add to. */
const canAdd = computed(() => isEditing.value || (exercises.value.length === 0 && planned.value.length === 0))

/** One tap on a plus or minus. Taps are written in turn, so none is lost to another. */
async function step(entry: LogEntry, key: 'sets' | 'reps' | 'weight', by: number) {
  actionError.value = ''
  offerUndo(undefined)
  try {
    await addChosen(({ entries: all }) => {
      const tapped = all.find(({ id }) => id === entry.id)
      const before = tapped && exerciseOf(tapped)
      const next = before && nextValue(key === 'sets' ? setsShown(before) : before[key], by)
      // The last set goes with its line, by a tap that shows one set.
      return next === undefined || (key === 'sets' && next === '') ? [] : [editEntry(tapped!, { ...before!, [key]: next })]
    })
    await loadLog()
  } catch (cause) {
    actionError.value = `Not saved. ${describe(cause)}`
  }
}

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

/** One tap on an RPE, for all the lines it belongs to. By 0 starts it, where most work is. */
async function changeRpe(lines: LogEntry[], by: number | undefined) {
  actionError.value = ''
  offerUndo(undefined)
  try {
    await addChosen(({ entries: all }) => {
      const now = all.filter(({ id }) => lines.some((entry) => entry.id === id))
      const rated = now.flatMap((entry) => parseFloat(exerciseOf(entry)?.rpe?.replace(',', '.') ?? '') || [])
      const before = rated.reduce((sum, value) => sum + value, 0) / rated.length
      const next = by === undefined ? undefined : rated.length === 0 ? settings.logging.firstRpe : Math.min(10, Math.max(1, by < 0 ? Math.ceil(before) + by : Math.floor(before) + by))
      return now.map((entry) => withRpe(entry, next))
    })
    await loadLog()
  } catch (cause) {
    actionError.value = `Not saved. ${describe(cause)}`
  }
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
        {{ formatDate(editor.date) }}<template v-if="editor.plan"> · Planned: {{ formatExercise(editor.plan) }}</template>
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
      :editor-for="typeof editorPlace === 'string' ? editorPlace : undefined"
      @add="addSummary"
      @edit="edit"
      @remove="remove"
    >
      <template #editor><EntryEditor v-if="editorProps" v-bind="editorProps" v-on="editorEvents" /></template>
    </WorkoutSummary>

    <DayGoals v-if="summaries.length > 0" v-bind="goalProps" v-on="goalEvents" />

    <p v-if="message" class="panel" role="status">{{ message }}</p>

    <!-- One card: what was done, what the plan still has ready to log, and the ways to add more. -->
    <div v-if="exercises.length > 0 || planned.length > 0 || !editor" class="panel">
      <div class="flex items-center justify-between gap-3">
        <h2 class="font-display text-xl">Log</h2>
        <button v-if="exercises.length > 0 || planned.length > 0" type="button" class="press -my-2 min-h-12 px-2 text-sm font-semibold underline" :aria-label="isEditing ? 'Finish editing the log' : 'Edit the log'" @click="isEditing = !isEditing">{{ isEditing ? 'Done' : 'Edit' }}</button>
      </div>
      <LoggedList
        v-if="exercises.length > 0"
        :entries="exercises"
        :disabled="busy"
        :editing="!!editor"
        :editor-for="typeof editorPlace === 'string' ? editorPlace : undefined"
        :place="place"
        :locked="!isEditing"
        :started="started"
        @step="step"
        @more="more"
        @split="split"
        @merge="merge"
        @rounds="changeRounds"
        @rpe="changeRpe"
        @edit="edit"
        @remove="remove"
      >
        <template #editor><EntryEditor v-if="editorProps" v-bind="editorProps" v-on="editorEvents" /></template>
      </LoggedList>

      <!-- An editor open in a planned line stays in sight. -->
      <MinimumList v-if="focus === 'minimum' && typeof editorPlace !== 'object'" :moves="moves" :any-one="/^(light|metcon)/i.test(bareExercise(plan) ?? '')" :disabled="busy || !!editor" @did="didMove" />
      <PlannedList
        v-else-if="planned.length > 0 || remaining.skipped.length > 0"
        :class="exercises.length > 0 ? 'border-t border-line pt-3' : 'mt-3'"
        :title="shown.some(({ program }) => program) ? 'Not logged yet' : 'Not done yet'"
        :plans="planned"
        :skipped="remaining.skipped"
        :last="last"
        :disabled="busy"
        :editing="!!editor"
        :editor-for="typeof editorPlace === 'object' ? editorPlace : undefined"
        :can-tick="canTick"
        @did="didPlanned"
        @did-all="didAll"
        @skip="skip"
        @unskip="unskip"
      >
        <template #editor><EntryEditor v-if="editorProps" class="w-full" v-bind="editorProps" v-on="editorEvents" /></template>
      </PlannedList>

      <div v-if="!editor && canAdd && !formOpen && (!settings.ai || !words)" class="mt-3 flex gap-2">
        <button type="button" class="button-quiet min-h-11 flex-1 py-1" aria-label="Add: log an exercise" @click="type()">+ Add</button>
        <button v-if="isEditing && exercises.length > 0 && !isStarted" type="button" class="button-quiet min-h-11 flex-1 py-1" aria-label="Add a circuit" :disabled="busy" @click="started = newId()">+ Circuit</button>
      </div>
      <!-- Words that were not logged yet stay in sight, also next to an unfinished form. With AI off, they wait. -->
      <SpokenLog v-if="settings.ai && log && !editor && (words || (canAdd && !formOpen))" class="mt-3" :date="date" :names="names" :disabled="busy" :seen-ids="log.seenIds" @save="saveSpoken" />
      <NewExercise v-if="!editor && formOpen" ref="form" v-bind="formProps" v-on="formEvents" />
    </div>

    <div v-if="undo" class="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex min-h-12 items-center justify-between gap-3 rounded-full bg-ink pr-2 pl-5 text-sm text-page" role="status">
      <span class="truncate">{{ undo.text }}</span>
      <button type="button" class="press min-h-12 shrink-0 px-4 font-semibold underline" :disabled="busy" @click="bringBack">Undo</button>
    </div>

    <HeartRate v-for="entry in summaries.filter(({ watch }) => watch?.curve)" :key="entry.id" :entry="entry" :entries="entries" />

    <div v-if="unreadable > 0 || logProblem || (!draftLoaded && !busy)" class="panel space-y-3">
      <p v-if="unreadable > 0">{{ unreadable }} damaged log lines could not be read. They are still in the file.</p>
      <p v-if="logProblem" role="alert">{{ logProblem }}</p>
      <button v-if="logProblem || (!draftLoaded && !busy)" class="button-quiet" :disabled="busy" @click="load">Try again</button>
    </div>
  </section>
</template>
