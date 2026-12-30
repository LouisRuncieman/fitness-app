<script setup lang="ts">
import { computed, onMounted, ref, toRaw, watch } from 'vue'
import { successBuzz } from '../haptics'
import { createDraft, draftEntry, dropSaved, editDraft, isBlank, type Draft } from '../log/draft'
import { formatExercise, formatFeel, isExact, startFromPlan, type Exercise } from '../log/exercise'
import { exerciseOf, lastTime, notDone } from '../log/history'
import { createEntry, editEntry, type LogEntry } from '../log/log'
import { addEntries, deleteEntry, readDraft, readLog, updateEntry, writeDraft } from '../log/storage'
import { program } from '../program/bundled'
import { formatDate } from '../program/program'
import settings from '../settings.json'
import ExerciseForm from './ExerciseForm.vue'

/** `date` is the day on screen. A change of `version` means that something else wrote to the log. */
const props = defineProps<{ date: string; version: number }>()
const emit = defineEmits<{ shown: [entries: LogEntry[]] }>()

/** The planned exercise or saved entry open for editing. The draft for a new one is separate. */
type Editor = { exercise: Exercise; date: string } & ({ plan: Exercise } | { entry: LogEntry })

const draft = ref(createDraft(props.date))
const editor = ref<Editor>()
const entries = ref<LogEntry[]>([])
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
const planned = computed(() => {
  const exercises = program.find((day) => day.date === props.date)?.exercises ?? []
  // Before the log is read, everything would wrongly look undone.
  return logLoaded.value ? notDone(exercises, shown.value) : []
})
const isOtherDay = computed(() => !isBlank(draft.value) && draft.value.date !== props.date)
const names = computed(() => {
  const known = [...program.flatMap((day) => day.exercises), ...entries.value.flatMap((entry) => entry.exercise ?? [])]
  return [...new Set(known.map(({ name }) => name).filter(Boolean))].sort()
})

const last = (name: string, before = props.date) => lastTime(entries.value, name, before)
const isEditing = (item: Exercise | LogEntry) => {
  const open = editor.value
  if (open?.date !== props.date) return false
  return 'plan' in open ? toRaw(open.plan) === item : 'id' in item && open.entry.id === item.id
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

const onDraftChange = (exercise: Exercise) => {
  message.value = ''
  void setDraft(editDraft(draft.value, exercise, props.date))
}

async function loadLog() {
  try {
    const contents = await readLog()
    entries.value = contents.entries
    unreadable.value = contents.unreadable
    logLoaded.value = true
    loadError.value = ''
    const unsaved = dropSaved(draft.value, contents.seenIds)
    if (unsaved !== draft.value) await setDraft(unsaved)
  } catch (cause) {
    loadError.value = `The saved log could not be read. ${describe(cause)}`
  }
}

watch(shown, (list) => emit('shown', list))
watch(() => props.version, loadLog)
watch(
  () => props.date,
  () => {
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
      if (!draftLoaded.value) draft.value = (await readDraft()) ?? draft.value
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

const didPlanned = (plan: Exercise) => {
  if (!isExact(plan)) {
    editor.value = { plan, exercise: startFromPlan(plan), date: props.date }
    return
  }
  const { date } = props
  void run(async () => {
    await addEntries([{ ...createEntry(newId(), date, new Date(), startFromPlan(plan)), planned: plan.name }])
    successBuzz()
    await loadLog()
  }, 'Not saved.')
}

const edit = (entry: LogEntry) => {
  editor.value = { entry, exercise: exerciseOf(entry) ?? entry.exercise ?? { name: '' }, date: props.date }
}

const saveEditor = (open: Editor) =>
  run(async () => {
    if ('entry' in open) {
      const updated = await updateEntry(open.entry.id, (entry) => editEntry(entry, open.exercise))
      if (updated === 0) throw new Error('It is no longer in the log.')
    } else {
      await addEntries([{ ...createEntry(newId(), open.date, new Date(), open.exercise), planned: open.plan.name }])
    }
    successBuzz()
    editor.value = undefined
    await loadLog()
  }, 'Not saved.')

const canSaveEditor = ({ exercise, ...open }: Editor) => ('entry' in open && open.entry.watch) || exercise.name.trim() !== ''

const remove = (entry: LogEntry) =>
  run(async () => {
    if (!confirm(`Delete "${entry.raw_text}"?`)) return
    await deleteEntry(entry.id)
    await loadLog()
  }, 'Not deleted.')

/** Ticks off the daily minimum without saying what was done. */
const tick = () => {
  const { date } = props
  return run(async () => {
    const raw_text = `${settings.minimumMinutes}-minute minimum done`
    // One id a day, so it cannot be ticked twice.
    await addEntries([{ id: `minimum-${date}`, date, logged_at: new Date().toISOString(), raw_text, minimum: true }])
    successBuzz()
    await loadLog()
  }, 'Not ticked off.')
}
defineExpose({ tick })

onMounted(load)
</script>

<template>
  <section class="mt-3 space-y-3">
    <p v-if="actionError" class="panel" role="alert">{{ actionError }}</p>

    <div v-if="planned.length > 0" class="panel">
      <h2 class="font-display text-xl">Not done yet</h2>
      <ul class="divide-y divide-line" aria-label="Planned, not done yet">
        <li v-for="(plan, index) in planned" :key="index" class="py-3 last:pb-0">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex-[1_1_9rem] text-muted">
              <p class="log-text">{{ formatExercise(plan) }}</p>
              <p v-if="last(plan.name) && !isEditing(plan)" class="text-sm">
                Last time: {{ last(plan.name)!.exercises.map((done) => formatExercise({ ...done, name: '' })).filter(Boolean).join(', ') || 'no numbers' }}
              </p>
            </div>
            <button v-if="!isEditing(plan)" class="button-quiet shrink-0" :disabled="busy || !!editor" :aria-label="`Did it: ${plan.name}`" @click="didPlanned(plan)">Did it</button>
          </div>
          <div v-if="editor && isEditing(plan)" class="mt-3 space-y-3">
            <ExerciseForm :exercise="editor.exercise" :disabled="busy" :plan="plan" :names="names" :last="last(editor.exercise.name)" @change="editor.exercise = $event" />
            <div class="flex flex-wrap gap-3">
              <button class="button flex-[1_1_6rem]" :disabled="busy || !canSaveEditor(editor)" @click="saveEditor(editor)">Save</button>
              <button class="button-quiet" :disabled="busy" @click="editor = undefined">Cancel</button>
            </div>
          </div>
        </li>
      </ul>
    </div>

    <div v-if="shown.length > 0" class="panel">
      <h2 class="font-display text-xl">Done</h2>
      <ul aria-label="Logged" class="divide-y divide-line">
        <li v-for="entry in shown" :key="entry.id" class="py-3 last:pb-0">
          <template v-if="editor && isEditing(entry)">
            <p v-if="entry.watch" class="log-text mb-3">{{ entry.raw_text }}</p>
            <ExerciseForm :exercise="editor.exercise" :disabled="busy" :names="names" :last="last(editor.exercise.name)" :feel-only="!!entry.watch" @change="editor.exercise = $event" />
            <div class="mt-3 flex flex-wrap gap-3">
              <button class="button flex-[1_1_6rem]" :disabled="busy || !canSaveEditor(editor)" @click="saveEditor(editor)">Save</button>
              <button class="button-quiet" :disabled="busy" @click="editor = undefined">Cancel</button>
            </div>
          </template>
          <template v-else>
            <span class="log-text">{{ entry.raw_text }}</span>
            <p v-if="entry.watch && entry.exercise" class="log-text">{{ formatFeel(entry.exercise) }}</p>
            <div class="flex flex-wrap items-center gap-x-4 text-sm text-muted">
              <span v-if="entry.watch" class="mr-auto">From {{ settings.watch.name }}</span>
              <button v-if="!entry.minimum" class="press min-h-12 pr-2 font-semibold" :disabled="busy || !!editor" :aria-label="`Edit ${entry.raw_text}`" @click="edit(entry)">Edit</button>
              <button class="press min-h-12 pr-2" :disabled="busy || !!editor" :aria-label="`Delete ${entry.raw_text}`" @click="remove(entry)">Delete</button>
            </div>
          </template>
        </li>
      </ul>
    </div>

    <form class="panel space-y-3" @submit.prevent="save">
      <h2 class="font-display text-xl">Log an exercise</h2>
      <ExerciseForm :exercise="draft.exercise" :disabled="busy || !draftLoaded" :names="names" :last="last(draft.exercise.name, isOtherDay ? draft.date : date)" @change="onDraftChange" />
      <template v-if="isOtherDay">
        <p>This will be logged for {{ formatDate(draft.date) }}, the day you started it on.</p>
        <button type="button" class="button-quiet" :disabled="busy" @click="setDraft(createDraft(date, draft.exercise))">Log it for {{ formatDate(date) }} instead</button>
      </template>
      <button class="button" :disabled="busy || draft.exercise.name.trim() === ''">Save</button>
      <p v-if="message" role="status">{{ message }}</p>
      <p v-if="draftError" role="alert">{{ draftError }}</p>
      <p v-if="unreadable > 0">{{ unreadable }} damaged log lines could not be read. They are still in the file.</p>
      <p v-if="loadError" role="alert">{{ loadError }}</p>
      <button v-if="loadError || (!draftLoaded && !busy)" type="button" class="button-quiet" :disabled="busy" @click="load">Try again</button>
    </form>
  </section>
</template>
