<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { describe } from '../describe'
import { successBuzz } from '../haptics'
import { createDraft, draftEntry, editDraft, isBlank, type Editor } from '../log/draft'
import { exerciseKey, formatExercise, isExact, startFromPlan, stepped, type Exercise } from '../log/exercise'
import { exerciseOf, isSame, lastTimes, mostLogged, programProgress, stillToDo } from '../log/history'
import { createEntry, editEntry, isExercise, isWhole, type LogEntry } from '../log/log'
import { log, logProblem, refreshLog } from '../log/current'
import { addChosen, addEntries, deleteEntry, saveEffort, saveOrder, saveSkipped, updateEntry } from '../log/storage'
import { bareExercise } from '../program/bare'
import { schedule } from '../program/current'
import { addDays, formatDate } from '../program/program'
import { rpeSoFar } from '../progress/days'
import settings from '../settings.json'
import { moved } from '../reorder'
import { readMinimumMode, writeMinimumMode } from '../log/minimumMode'
import { minimumMoves } from '../watch/minimumWork'
import { dayProgress } from '../watch/workout'
import MinimumList from './MinimumList.vue'
import { readCircuit, writeCircuit, type EmptyCircuit } from '../log/circuit'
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
const { busy, message, error: actionError, run } = useAction()

const shown = computed(() => entries.value.filter((entry) => entry.date === props.date))
const summaries = computed(() => shown.value.filter(isWhole))
const exercises = computed(() => shown.value.filter(isExercise))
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
async function type(circuit?: string) {
  adding.value = true
  if (draft.value.circuit !== circuit) {
    const { batch, date, exercise } = draft.value
    // What was typed goes along to where it is now being added.
    void setDraft({ batch, date: isBlank(draft.value) ? props.date : date, exercise, ...(circuit && { circuit }) })
  }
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
}

async function openEditor(next: Editor) {
  message.value = ''
  actionError.value = ''
  void setEditor(next)
  await nextTick()
  section.value?.querySelector('.editor')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

const emptyBox = ref(readCircuit())
function setEmptyBox(next: EmptyCircuit | undefined) {
  emptyBox.value = next
  writeCircuit(next)
}
/** A circuit with nothing in it yet, on the day on screen. */
const box = computed(() => (emptyBox.value?.date === props.date && !exercises.value.some(({ circuit }) => circuit === emptyBox.value!.id) ? emptyBox.value.id : undefined))
/** The circuit the form stands in, if that one is on screen. */
const addingTo = computed(() => {
  const { circuit } = draft.value
  return circuit && (circuit === box.value || exercises.value.some((entry) => entry.circuit === circuit)) ? circuit : undefined
})
function removeBox() {
  // What is being typed elsewhere stays.
  if (draft.value.circuit === box.value) cancelNew()
  setEmptyBox(undefined)
}

/** Puts the form away, and what was in it. */
function cancelNew() {
  adding.value = false
  if (!isBlank(draft.value) || draft.value.circuit) void setDraft(createDraft(props.date, { name: '' }))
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
    const { date, circuit } = draft.value
    const entry = draftEntry(draft.value, new Date())
    const others = entries.value.filter((other) => other.date === date && isExercise(other))
    const last = circuit ? others.map((other) => other.circuit).lastIndexOf(circuit) : -1
    // Its rounds are the circuit's, unless others were typed.
    const rounds = others.find((other) => circuit && other.circuit === circuit)?.exercise?.sets
    await addEntries([rounds && !entry.exercise!.sets ? { ...createEntry(entry.id, date, new Date(), { ...entry.exercise!, sets: rounds }), circuit: circuit! } : entry])
    // In with the rest of its circuit, not at the end of the day.
    if (last !== -1) {
      const ids = others.map(({ id }) => id)
      ids.splice(last + 1, 0, entry.id)
      await saveOrder(date, ids)
    }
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
  // In a circuit the rounds are the circuit's, not those of last time.
  if (draft.value.circuit) delete numbers.sets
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

const remove = (entry: LogEntry) =>
  run(async () => {
    if (!confirm(`Delete "${entry.raw_text}"?`)) return
    await deleteEntry(entry.id)
    await loadLog()
  }, 'Not deleted.')

// A day that is over, or done as planned, is only read until asked.
const isEditing = ref(false)
const isDone = computed(() => programProgress(schedule.value.find((day) => day.date === props.date)?.exercises ?? [], shown.value).done)
const locked = computed(() => !isEditing.value && (props.date !== props.today || isDone.value))
const canLock = computed(() => props.date !== props.today || isDone.value)

/** One tap on a plus or minus. Taps are written in turn, so none is lost to another. */
async function step(entry: LogEntry, key: 'sets' | 'reps' | 'weight', by: number) {
  actionError.value = ''
  try {
    // Rounds belong to the whole circuit.
    const isRounds = key === 'sets' && !!entry.circuit && !entry.extra
    await addChosen(({ entries: all }) => {
      const tapped = all.find(({ id }) => id === entry.id)
      const before = tapped && exerciseOf(tapped)
      // A minus from the last step empties the box, which is the way back from a plus by mistake.
      const next = before && (stepped(before[key], undefined, by) ?? (by < 0 && stepped(before[key], undefined, 0) ? '' : undefined))
      if (next === undefined) return []
      const together = isRounds ? all.filter((other) => other.date === entry.date && other.circuit === entry.circuit && !other.extra) : [tapped!]
      return together.map((old) => editEntry(old, { ...exerciseOf(old)!, [key]: next }))
    })
    await loadLog()
  } catch (cause) {
    actionError.value = `Not saved. ${describe(cause)}`
  }
}

/** Another line of the same exercise, for sets with other numbers. It starts as a copy. */
const more = (entry: LogEntry) =>
  run(async () => {
    const { rpe: _, notes: __, ...numbers } = exerciseOf(entry)!
    const id = newId()
    const ids = exercises.value.map((other) => other.id)
    ids.splice(ids.indexOf(entry.id) + 1, 0, id)
    await addEntries([{ ...createEntry(id, entry.date, new Date(), numbers), extra: true as const, ...(entry.circuit && { circuit: entry.circuit }) }])
    await saveOrder(entry.date, ids)
    await loadLog()
  }, 'Not saved.')

const reorder = (from: number, to: number) => {
  const { date } = props
  const ids = moved(exercises.value, from, to).map(({ id }) => id)
  return run(async () => {
    await saveOrder(date, ids)
    await loadLog()
  }, 'The new order was not saved.')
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
        <button v-if="canLock && exercises.length > 0" type="button" class="press -my-2 min-h-12 px-2 text-sm font-semibold underline" :aria-label="isEditing ? 'Finish editing the log' : 'Edit the log'" @click="isEditing = !isEditing">{{ isEditing ? 'Done' : 'Edit' }}</button>
      </div>
      <LoggedList
        v-if="exercises.length > 0"
        :entries="exercises"
        :disabled="busy"
        :editing="!!editor"
        :editor-for="typeof editorPlace === 'string' ? editorPlace : undefined"
        :reorder="reorder"
        :locked="locked"
        :adding-to="addingTo"
        :adding="formOpen"
        @add="type"
        @step="step"
        @more="more"
        @edit="edit"
        @remove="remove"
      >
        <template #editor><EntryEditor v-if="editorProps" v-bind="editorProps" v-on="editorEvents" /></template>
        <template #form><NewExercise v-if="!editor && formOpen" ref="form" v-bind="formProps" v-on="formEvents" /></template>
      </LoggedList>

      <div v-if="box" class="mt-2 rounded-2xl border-2 border-line p-3" role="group" aria-label="New circuit">
        <p class="text-sm font-semibold text-muted">Circuit</p>
        <NewExercise v-if="!editor && formOpen && addingTo === box" ref="form" v-bind="formProps" v-on="formEvents" />
        <div v-else-if="!editor" class="mt-2 flex gap-2">
          <button type="button" class="button-quiet min-h-11 flex-1 py-1" aria-label="Add to the circuit" @click="type(box)">+ Add</button>
          <button type="button" class="press min-h-11 px-3 text-sm" aria-label="Remove the empty circuit" @click="removeBox">Remove</button>
        </div>
      </div>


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

      <!-- Words that were not logged yet stay in sight, also next to an unfinished form. -->
      <div v-if="!editor && (!formOpen || (settings.ai && words))" class="mt-3 grid grid-cols-2 gap-2">
        <!-- With AI off, words kept from before wait, and are in nobody's way. -->
        <template v-if="!formOpen && (!settings.ai || !words)">
          <button type="button" class="button-quiet min-h-11 py-1" aria-label="Add: log an exercise" @click="type()">+ Add</button>
          <button type="button" class="button-quiet min-h-11 py-1" aria-label="Add a circuit or superset" :disabled="!!box" @click="setEmptyBox({ id: newId(), date })">+ Circuit</button>
        </template>
        <SpokenLog v-if="settings.ai && log" class="col-span-full" :date="date" :names="names" :disabled="busy" :seen-ids="log.seenIds" @save="saveSpoken" />
      </div>
      <NewExercise v-if="!editor && formOpen && !addingTo" ref="form" v-bind="formProps" v-on="formEvents" />
    </div>

    <HeartRate v-for="entry in summaries.filter(({ watch }) => watch?.curve)" :key="entry.id" :entry="entry" :entries="entries" />

    <div v-if="unreadable > 0 || logProblem || (!draftLoaded && !busy)" class="panel space-y-3">
      <p v-if="unreadable > 0">{{ unreadable }} damaged log lines could not be read. They are still in the file.</p>
      <p v-if="logProblem" role="alert">{{ logProblem }}</p>
      <button v-if="logProblem || (!draftLoaded && !busy)" class="button-quiet" :disabled="busy" @click="load">Try again</button>
    </div>
  </section>
</template>
