<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { createDraft, draftEntries, dropSaved, editDraft, type Draft } from '../log/draft'
import type { LogEntry } from '../log/log'
import { successBuzz } from '../haptics'
import { addEntries, deleteEntry, readDraft, readLog, writeDraft } from '../log/storage'
import { formatDate } from '../program/program'
import settings from '../settings.json'

/** `date` is the day on screen. A change of `version` means that something else wrote to the log. */
const props = defineProps<{ date: string; version: number }>()
const emit = defineEmits<{ shown: [entries: LogEntry[]] }>()

const draft = ref(createDraft(props.date))
const entries = ref<LogEntry[]>([])
const unreadable = ref(0)
const busy = ref(false)
// Until the stored draft has been read, typing would overwrite it.
const draftLoaded = ref(false)
const message = ref('')
const actionError = ref('')
const loadError = ref('')
const draftError = ref('')

const shown = computed(() => entries.value.filter((entry) => entry.date === props.date))
const isBlank = computed(() => draft.value.text.trim() === '')
const isOtherDay = computed(() => !isBlank.value && draft.value.date !== props.date)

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

// Not v-model, which ignores the word still being typed on Android keyboards.
const onInput = (event: Event) => {
  message.value = ''
  void setDraft(editDraft(draft.value, (event.target as HTMLTextAreaElement).value, props.date))
}

async function loadLog() {
  try {
    const contents = await readLog()
    entries.value = contents.entries
    unreadable.value = contents.unreadable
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
    try {
      await addEntries(draftEntries(draft.value, new Date()))
    } catch (cause) {
      // Some lines may have been written, so show what was and keep only the rest in the box.
      await loadLog()
      throw cause
    }
    successBuzz()
    if (date !== props.date) message.value = `Saved for ${formatDate(date)}.`
    await setDraft(createDraft(props.date))
    await loadLog()
  }, 'Not everything was saved. The rest is still in the box.')

const remove = (entry: LogEntry) =>
  run(async () => {
    if (!confirm(`Delete "${entry.raw_text}"?`)) return
    await deleteEntry(entry.id)
    await loadLog()
  }, 'Not deleted.')

onMounted(load)
</script>

<template>
  <section class="panel mt-3 space-y-3">
    <h2 class="font-display text-xl"><label for="log">What did you do?</label></h2>
    <textarea
      id="log"
      class="block w-full resize-none rounded-2xl bg-page p-4 placeholder:text-muted"
      :value="draft.text"
      rows="4"
      :readonly="busy || !draftLoaded"
      placeholder="One exercise per line"
      @input="onInput"
    />
    <template v-if="isOtherDay">
      <p>This will be logged for {{ formatDate(draft.date) }}, when you started writing it.</p>
      <button class="button-quiet" :disabled="busy" @click="setDraft(createDraft(date, draft.text))">Log it for {{ formatDate(date) }} instead</button>
    </template>
    <button class="button" :disabled="busy || isBlank" @click="save">Save</button>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="actionError" role="alert">{{ actionError }}</p>
    <p v-if="draftError" role="alert">{{ draftError }}</p>

    <ul v-if="shown.length > 0" aria-label="Logged" class="divide-y divide-line">
      <li v-for="entry in shown" :key="entry.id" class="flex items-center justify-between gap-3">
        <div>
          <span class="log-text">{{ entry.raw_text }}</span>
          <p v-if="entry.watch" class="text-sm text-muted">From {{ settings.watch.name }}</p>
        </div>
        <button class="press min-h-12 shrink-0 px-2 text-sm text-muted" :disabled="busy" :aria-label="`Delete ${entry.raw_text}`" @click="remove(entry)">Delete</button>
      </li>
    </ul>
    <p v-if="unreadable > 0">{{ unreadable }} damaged log lines could not be read. They are still in the file.</p>
    <p v-if="loadError" role="alert">{{ loadError }}</p>
    <button class="button-quiet" v-if="loadError || (!draftLoaded && !busy)" :disabled="busy" @click="load">Try again</button>
  </section>
</template>
