<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { successBuzz } from '../haptics'
import { createDraft, draftEntry, dropSaved, editDraft, isBlank, type Draft, type Editor } from '../log/draft'
import { formatExercise, isExact, startFromPlan, type Exercise } from '../log/exercise'
import { exerciseOf, lastTimes, notDone } from '../log/history'
import { createEntry, editEntry, type LogEntry } from '../log/log'
import { addEntries, deleteEntry, keepPlans, readDraft, readEditor, readLog, saveEffort, saveOrder, updateEntry, writeDraft, writeEditor } from '../log/storage'
import { dayPlans, loadProgram, plansLoaded, program, programError, schedule } from '../program/current'
import { formatDate, localDate } from '../program/program'
import { rpeSoFar } from '../progress/days'
import settings from '../settings.json'
import { moved, useReorder } from '../reorder'
import { updateWidget, widgetData } from '../widget/widget'
import EntryEditor from './EntryEditor.vue'
import ExerciseForm from './ExerciseForm.vue'
import HeartRate from './HeartRate.vue'
import SessionEffort from './SessionEffort.vue'
import WorkoutSummary from './WorkoutSummary.vue'

/** `date` is the day on screen. A change of `version` means that something else wrote to the log. */
const props = defineProps<{ today: string; date: string; version: number }>()
const emit = defineEmits<{ shown: [entries: LogEntry[]]; earliest: [date: string | undefined] }>()

const draft = ref(createDraft(props.date))
/** While this is open, it is the only form on screen, whichever day is shown. */
const editor = ref<Editor>()
const section = ref<HTMLElement>()
const entries = ref<LogEntry[]>([])
const efforts = ref<ReadonlyMap<string, number>>(new Map())
const logLoaded = ref(false)
const unreadable = ref(0)
const busy = ref(false)
// Until the stored draft has been read, typing would overwrite it.
const draftLoaded = ref(false)
const message = ref('')
const actionError = ref('')
const loadError = ref('')
const draftError = ref('')

const shown = computed(() => entries.value.filter((entry) => entry.date === props.date))
const summaries = computed(() => shown.value.filter(({ watch, summary }) => watch || summary))
const exercises = computed(() => shown.value.filter(({ watch, summary, minimum, program }) => !watch && !summary && !minimum && !program))
const planned = computed(() => {
  const plans = schedule.value.find((day) => day.date === props.date)?.exercises ?? []
  // Before the log is read, everything would wrongly look undone. Without the program, it would look like a rest day.
  return logLoaded.value ? notDone(plans, shown.value) : []
})
/** Up to version 0.0.25 it was typed on the workout itself. */
const rpe = computed(() => efforts.value.get(props.date) ?? typedRpe.value.whole)
const typedRpe = computed(() => rpeSoFar(shown.value))
const isOtherDay = computed(() => !isBlank(draft.value) && draft.value.date !== props.date)
/** Once the workout is in, there is mostly nothing left to type. */
const adding = ref(false)
const formOpen = computed(() => summaries.value.length === 0 || adding.value || !isBlank(draft.value) || draftError.value !== '')
const names = computed(() => {
  const known = [...schedule.value.flatMap((day) => day.exercises), ...entries.value.flatMap((entry) => entry.exercise ?? [])]
  return [...new Set(known.map(({ name }) => name).filter(Boolean))].sort()
})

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
  if (open.isNew) return logLoaded.value && summaries.value.length === 0 ? 'new' : 'apart'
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

const describe = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause))

/** Android may close the app at any moment, so every edit is stored. */
async function setDraft(next: Draft) {
  draft.value = next
  try {
    await writeDraft(next)
    draftError.value = ''
  } catch (cause) {
    draftError.value = `Unsaved text will be lost if the app closes. ${describe(cause)}`
  }
}

async function setEditor(next: Editor | undefined) {
  editor.value = next
  try {
    await writeEditor(next)
    draftError.value = ''
  } catch (cause) {
    draftError.value = `Unsaved changes will be lost if the app closes. ${describe(cause)}`
  }
}

async function openEditor(next: Editor) {
  message.value = ''
  actionError.value = ''
  void setEditor(next)
  await nextTick()
  section.value?.querySelector('.editor')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

const onDraftChange = (exercise: Exercise) => {
  // Or it would close when the last letter is taken away.
  adding.value = true
  message.value = ''
  void setDraft(editDraft(draft.value, exercise, props.date))
}

async function readWithPlans() {
  try {
    await loadProgram()
    return await keepPlans(program.value, localDate(new Date()))
  } catch {
    // The copies can wait for the next time, but the log itself should show.
    return readLog()
  }
}

async function loadLog() {
  try {
    const contents = await readWithPlans()
    dayPlans.value = contents.plans
    plansLoaded.value = true
    entries.value = contents.entries
    efforts.value = contents.efforts
    unreadable.value = contents.unreadable
    logLoaded.value = true
    emit('earliest', contents.entries.map(({ date }) => date).sort()[0])
    loadError.value = ''
    const unsaved = dropSaved(draft.value, contents.seenIds)
    if (unsaved !== draft.value) await setDraft(unsaved)
    // It was saved just before the app closed.
    if (editor.value?.isNew && contents.seenIds.has(editor.value.id)) await setEditor(undefined)
  } catch (cause) {
    loadError.value = `The saved log could not be read. ${describe(cause)}`
  }
}

watch(shown, (list) => emit('shown', list))
// Also on every start and every new day, which keeps the widget's plan up to date.
watch([entries, schedule, () => props.today], () => {
  // Before the log is read, a finished day would look undone. Without the program, it would look like a rest day.
  if (logLoaded.value && !programError.value) void updateWidget(widgetData(schedule.value, entries.value, localDate(new Date())))
})
watch(() => props.version, loadLog)
watch(
  () => props.date,
  () => {
    adding.value = false
    message.value = ''
    actionError.value = ''
  },
)

async function run(action: () => Promise<void>, failure: string) {
  if (busy.value) return
  busy.value = true
  message.value = ''
  actionError.value = ''
  try {
    await action()
  } catch (cause) {
    actionError.value = `${failure} ${describe(cause)}`
  } finally {
    busy.value = false
  }
}

const load = () =>
  run(async () => {
    try {
      if (!draftLoaded.value) {
        draft.value = (await readDraft()) ?? draft.value
        editor.value = await readEditor()
      }
      draftLoaded.value = true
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
    await loadLog()
  }, 'Not saved. It is still in the form.')

const newId = () => crypto.randomUUID()

// When a planned exercise is done, the next one moves up under the finger, so a double tap would log both.
const DOUBLE_TAP_MS = 600
let lastDone = -Infinity

const didPlanned = (plan: Exercise) => {
  if (performance.now() - lastDone < DOUBLE_TAP_MS) return
  const next: Editor = { id: newId(), date: props.date, exercise: startFromPlan(plan), plan, isNew: true }
  if (isExact(plan)) void saveEditor(next)
  else void openEditor(next)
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

const saveEditor = ({ id, date, exercise, plan, summary, isNew }: Editor) =>
  run(async () => {
    if (isNew) {
      const entry = createEntry(id, date, new Date(), exercise)
      await addEntries([{ ...entry, ...(plan && { planned: formatExercise(plan) }), ...(summary && { summary }) }])
    } else if ((await updateEntry(id, (entry) => editEntry(entry, exercise))) === 0) throw new Error('It is no longer in the log.')
    lastDone = performance.now()
    successBuzz()
    if (editor.value) await setEditor(undefined)
    if (date !== props.date) message.value = `Saved for ${formatDate(date)}.`
    await loadLog()
  }, 'Not saved.')

const remove = (entry: LogEntry) =>
  run(async () => {
    if (!confirm(`Delete "${entry.raw_text}"?`)) return
    await deleteEntry(entry.id)
    await loadLog()
  }, 'Not deleted.')

const list = ref<HTMLElement>()
const reorder = (from: number, to: number) => {
  const { date } = props
  const ids = moved(exercises.value, from, to).map(({ id }) => id)
  return run(async () => {
    await saveOrder(date, ids)
    await loadLog()
  }, 'The new order was not saved.')
}
const { start: startDrag, cancel: cancelDrag, onKey: onDragKey, dragged, styleOf } = useReorder(list, reorder)

watch(() => [props.date, ...exercises.value.map(({ id }) => id)].join(), cancelDrag)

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
defineExpose({ tick, untick })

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

    <WorkoutSummary
      v-if="logLoaded"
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

    <SessionEffort
      v-if="logLoaded && shown.length > 0"
      :key="`${date} ${ratings}`"
      :rpe="rpe"
      :can-clear="efforts.has(date)"
      :fallback="typedRpe.exercises"
      :disabled="busy"
      @rate="rate"
    />

    <div v-if="planned.length > 0" class="panel">
      <h2 class="font-display text-xl">{{ shown.some(({ program }) => program) ? 'Not logged yet' : 'Not done yet' }}</h2>
      <ul class="divide-y divide-line" aria-label="Planned, not done yet">
        <li v-for="(plan, index) in planned" :key="index" class="flex flex-wrap items-center justify-between gap-3 py-3 last:pb-0">
          <div class="flex-[1_1_9rem] text-muted">
            <p class="log-text">{{ formatExercise(plan) }}</p>
            <p v-if="last(plan.name)" class="text-sm">
              Last time: {{ last(plan.name)!.exercises.map((done) => formatExercise({ ...done, name: '' })).filter(Boolean).join(', ') || 'no numbers' }}
            </p>
          </div>
          <button v-if="!editor" class="button-quiet shrink-0" :disabled="busy" :aria-label="`Did it: ${plan.name}`" @click="didPlanned(plan)">Did it</button>
          <EntryEditor v-if="editorProps && editorPlace === plan" class="w-full" v-bind="editorProps" v-on="editorEvents" />
        </li>
      </ul>
    </div>

    <p v-if="message" class="panel" role="status">{{ message }}</p>

    <div v-if="exercises.length > 0 || !editor" class="panel">
      <h2 class="font-display text-xl">Log</h2>
      <ul v-if="exercises.length > 0" ref="list" aria-label="Logged" class="divide-y divide-line">
        <li
          v-for="(entry, index) in exercises"
          :key="entry.id"
          class="relative bg-card py-3"
          :class="{ 'is-dragged': dragged === index, 'transition-transform duration-150': dragged !== undefined && dragged !== index }"
          :style="styleOf(index)"
        >
          <div class="flex items-start justify-between gap-2">
            <span class="log-text">{{ entry.raw_text }}</span>
            <button
              v-if="!editor && exercises.length > 1"
              type="button"
              class="-my-2 -mr-2 grid size-12 shrink-0 cursor-grab touch-none place-items-center text-muted"
              :disabled="busy"
              :aria-label="`Move ${entry.raw_text}: drag, or use the arrow keys`"
              @pointerdown="startDrag($event, index)"
              @keydown="onDragKey($event, index, exercises.length)"
              @contextmenu.prevent
            >
              <svg class="size-6 stroke-current stroke-[2.6]" stroke-linecap="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14M5 15h14" /></svg>
            </button>
          </div>
          <EntryEditor v-if="editorProps && editorPlace === entry.id" v-bind="editorProps" v-on="editorEvents" />
          <div v-if="!editor" class="flex flex-wrap items-center gap-x-4 text-sm text-muted">
            <button class="press min-h-12 pr-2 font-semibold" :disabled="busy" :aria-label="`Edit ${entry.raw_text}`" @click="edit(entry)">Edit</button>
            <button class="press min-h-12 pr-2" :disabled="busy" :aria-label="`Delete ${entry.raw_text}`" @click="remove(entry)">Delete</button>
          </div>
        </li>
      </ul>

      <button v-if="!editor && !formOpen" class="button-quiet mt-3 w-full" @click="adding = true">Log an exercise</button>
      <form v-else-if="!editor" class="space-y-3" :class="exercises.length > 0 ? 'border-t border-line pt-4' : 'mt-1'" @submit.prevent="save">
        <h3 class="font-semibold">Log an exercise</h3>
        <ExerciseForm :exercise="draft.exercise" :disabled="busy || !draftLoaded" :names="names" :last="last(draft.exercise.name, isOtherDay ? draft.date : date)" @change="onDraftChange" />
        <template v-if="isOtherDay">
          <p>This will be logged for {{ formatDate(draft.date) }}, the day you started it on.</p>
          <button type="button" class="button-quiet" :disabled="busy" @click="setDraft(createDraft(date, draft.exercise))">Log it for {{ formatDate(date) }} instead</button>
        </template>
        <p v-if="!isBlank(draft) && draft.exercise.name.trim() === ''">Add the exercise name to save it.</p>
        <button class="button" :disabled="busy || draft.exercise.name.trim() === ''">Save</button>
        <button v-if="adding && summaries.length > 0 && isBlank(draft)" type="button" class="button-quiet w-full" @click="adding = false">Close</button>
        <p v-if="draftError" role="alert">{{ draftError }}</p>
      </form>
    </div>

    <HeartRate v-for="entry in summaries.filter(({ watch }) => watch?.curve)" :key="entry.id" :entry="entry" :entries="entries" />

    <div v-if="unreadable > 0 || loadError || (!draftLoaded && !busy)" class="panel space-y-3">
      <p v-if="unreadable > 0">{{ unreadable }} damaged log lines could not be read. They are still in the file.</p>
      <p v-if="loadError" role="alert">{{ loadError }}</p>
      <button v-if="loadError || (!draftLoaded && !busy)" class="button-quiet" :disabled="busy" @click="load">Try again</button>
    </div>
  </section>
</template>
