<script lang="ts">
/** Chosen with + Add and not finished with Done. Without any number, they go again then, also after another screen or day. */
const fresh = new Set<string>()
</script>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { describe } from '../describe'
import { successBuzz } from '../haptics'
import type { Editor } from '../log/draft'
import { EXERCISE_FIELDS, exerciseKey, formatExercise, isExact, startFromPlan, type Exercise, type PlannedExercise } from '../log/exercise'
import { exerciseOf, isSame, lastTimes, likeLastTime, mostLogged, stillToDo } from '../log/history'
import { createEntry, editEntry, isExercise, isWhole, type LogEntry } from '../log/log'
import { log, logProblem, refreshLog } from '../log/current'
import { addChosen, addEntries, deleteEntry, saveEffort, saveOrder, saveSkipped, updateEntry } from '../log/storage'
import { competitionOn, plannedOf } from '../profile/competitions'
import { profile } from '../profile/profile'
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
import { asOne, byRound, heirOf, inPlaces, oneMore, roundsOf, together, withRounds, withRpe, withStep, type Lines, type Place, type RpeChange } from '../log/circuit'
import DayGoals from './DayGoals.vue'
import EntryEditor from './EntryEditor.vue'
import HeartRate from './HeartRate.vue'
import LoggedList from './LoggedList.vue'
import NameSearch from './NameSearch.vue'
import PlannedList from './PlannedList.vue'
import { words } from '../log/words'
import SpokenLog from './SpokenLog.vue'
import { curatedName, libraryNames } from '../log/library'
import { useLogEdits } from './useLogEdits'
import { useForms } from './useForms'
import UndoBar from './UndoBar.vue'
import WatchRow from './WatchRow.vue'
import WorkoutSummary from './WorkoutSummary.vue'

/** `date` is the day on screen. `away` is while another page is, as this one is never taken down. */
const props = defineProps<{ today: string; date: string; away?: boolean }>()

const { editor, loaded: formsLoaded, error: editorError, setEditor, load: loadForms, leftOver, clearLeftOver } = useForms()
const section = ref<HTMLElement>()
const entries = computed(() => log.value?.entries ?? [])
const unreadable = computed(() => log.value?.unreadable ?? 0)
const newId = () => crypto.randomUUID()
const { busy, message, actionError, run, undo, bringBack, forgetUndo, exercisesOn, exercises, take, removeLines, noteWatched, typedIn, set, step, rename, more, split, changeRounds, merge, place, changeRpe } = useLogEdits(() => props.date, newId)
const shown = computed(() => entries.value.filter((entry) => entry.date === props.date))
const summaries = computed(() => shown.value.filter(isWhole))
/** Shown in the log as well, where their notes are. */
const watched = computed(() => shown.value.filter(isLoggedByWatch))
/** On a competition day, its events are what there is to log. */
const competition = computed(() => {
  const found = competitionOn(profile.value.targets ?? [], schedule.value.find((day) => day.date === props.date), props.date)
  return found?.id ? found : undefined
})
const remaining = computed(() => {
  const events = competition.value ? plannedOf(competition.value) : []
  const plans = events.length > 0 ? events : (schedule.value.find((day) => day.date === props.date)?.exercises ?? [])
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
    forgetUndo()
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

// When a planned exercise is done, the next one moves up under the finger, so a double tap would log both.
const DOUBLE_TAP_MS = 600
let lastDone = -Infinity

const lastDid = ({ name }: Exercise) => last(name)?.exercises[0]
/** What is planned in a circuit is logged into the same one. */
const circuitOf = ({ circuit }: PlannedExercise, from = 'plan') => circuit && { circuit: `${from}-${props.date}-${circuit}` }
const fromPlan = (plan: PlannedExercise): LogEntry => ({ ...createEntry(newId(), props.date, new Date(), startFromPlan(plan, lastDid(plan))), planned: formatExercise(plan), ...circuitOf(plan) })
const canTick = (plan: Exercise) => !competition.value && isExact(plan, lastDid(plan))

/** Into the log at once. What the plan leaves open, or is to be changed, is filled in there. A circuit goes in whole. */
const didPlanned = (plan: PlannedExercise, isChanged: boolean) => {
  if (performance.now() - lastDone < DOUBLE_TAP_MS) return
  const done = plan.circuit ? planned.value.filter(({ circuit }) => circuit === plan.circuit) : [plan]
  return run(async () => {
    const list = done.map(fromPlan)
    await addEntries(list)
    lastDone = performance.now()
    successBuzz()
    if (!done.every(canTick) || isChanged) isEditing.value = true
    await loadLog()
    if (isEditing.value) await show(list[0]!.id)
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
/** An exercise is in the log as soon as it is chosen, with the numbers of last time to start from. */
const choose = (id: string, name: string) =>
  run(async () => {
    await addEntries([createEntry(id, props.date, new Date(), likeLastTime(name, last))])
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

/** Nothing was filled in, or it was set to none. */
const isEmpty = (entry: LogEntry) => {
  const exercise = exerciseOf(entry)
  if (!exercise) return false
  const isNone = (key: 'sets' | 'reps') => typedIn.has(`${key} ${entry.id}`) && Number(exercise[key] ?? 1) === 0
  // No reps with a weight is a lift that failed, which stays.
  return isNone('sets') || (isNone('reps') && !exercise.weight && !exercise.time && !exercise.distance && !exercise.calories) || (fresh.has(entry.id) && EXERCISE_FIELDS.every((field) => field === 'name' || !exercise[field]))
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
  // Something added a moment ago may still be on its way.
  if (busy.value)
    await new Promise<void>((done) => {
      const stop = watch(busy, () => {
        stop()
        done()
      })
    })
  // What was typed last is saved before.
  await refreshLog()
  const all = exercisesOn(date)
  if (all.some(isEmpty)) await run(() => take((now) => now.filter(isEmpty), date, () => 'Empty rows removed'), 'Not tidied up.')
  const left = exercisesOn(date).filter(isEmpty)
  for (const { id } of all) {
    // Not tidied up this time, so it is for the next.
    if (left.some((entry) => entry.id === id)) continue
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
// The log is only read until asked.
const isEditing = ref(false)
// Leaving is the same as Done. Today is ready to be filled in for as long as nothing is. A gym workout from the watch still needs its exercises, and a tick does not.
watch(
  () => (log.value && !props.away ? props.date : undefined),
  (now, before) => {
    if (before && isEditing.value) void finish(before)
    if (now) isEditing.value = now === props.today && watched.value.length === 0 && shown.value.every(({ watch }) => watch)
  },
  { immediate: true },
)
/** An empty card is there to add to. */
const canAdd = computed(() => isEditing.value || (exercises.value.length === 0 && planned.value.length === 0 && watched.value.length === 0))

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
    return { ...numbers, ...(numbers.reps && { sets: '1' }), ...(move.circuit && { circuit: move.circuit }) }
  })
})
/** One set, beside the plan and not in place of it, which is still there to do. Of a circuit, one round. */
const didMove = (tapped: PlannedExercise) => {
  if (performance.now() - lastDone < DOUBLE_TAP_MS) return
  const { date } = props
  const done = tapped.circuit ? moves.value.filter(({ circuit }) => circuit === tapped.circuit) : [tapped]
  return run(async () => {
    await addEntries(done.map(({ circuit, ...move }) => ({ ...createEntry(newId(), date, new Date(), move), extra: true as const, ...circuitOf({ ...move, ...(circuit && { circuit }) }, 'minimum') })))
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

    <DayGoals v-bind="goalProps" :hold-open="!!editorPlace && editorPlace !== 'apart'" v-on="goalEvents">
      <template #workout>
        <WorkoutSummary v-if="log" :entries="summaries" :disabled="busy" :editing="!!editor" :editor-for="editorPlace" @add="addSummary" @edit="edit" @remove="remove">
          <template #editor><EntryEditor v-if="editorProps" v-bind="editorProps" v-on="editorEvents" /></template>
        </WorkoutSummary>
      </template>
    </DayGoals>

    <p v-if="message" class="panel" role="status">{{ message }}</p>

    <!-- One card: what was done, what the plan still has ready to log, and the ways to add more. -->
    <div class="panel">
      <div class="flex items-center justify-between gap-3">
        <h2 class="font-display text-xl">{{ competition ? 'Results' : 'Log' }}</h2>
        <button v-if="watched.length + exercises.length + planned.length + blanks.length > 0" type="button" class="tap press -my-2 min-h-12 px-2 text-sm font-semibold underline" :aria-label="isEditing ? 'Finish editing the log' : 'Edit the log'" @click="isEditing ? finish() : (isEditing = true)">{{ isEditing ? 'Done' : 'Edit' }}</button>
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
        :editing="isEditing"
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

    <UndoBar v-if="undo" :text="undo.text" :disabled="busy" @undo="bringBack" />

    <HeartRate v-for="entry in summaries.filter(({ watch }) => watch?.curve)" :key="entry.id" :entry="entry" :entries="entries" />

    <div v-if="unreadable > 0 || logProblem || (!formsLoaded && !busy)" class="panel space-y-3">
      <p v-if="unreadable > 0">{{ unreadable }} damaged log lines could not be read. They are still in the file.</p>
      <p v-if="logProblem" role="alert">{{ logProblem }}</p>
      <button v-if="logProblem || (!formsLoaded && !busy)" class="button-quiet" :disabled="busy" @click="load">Try again</button>
    </div>
  </section>
</template>
