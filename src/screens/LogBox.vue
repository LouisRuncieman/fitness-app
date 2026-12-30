<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { alreadySaved, draftEntries, editDraft, emptyDraft, type Draft } from '../log/draft'
import type { LogEntry } from '../log/log'
import { addEntries, deleteEntry, readDraft, readLog, writeDraft } from '../log/storage'
import { formatDate } from '../program/program'

const props = defineProps<{ date: string }>()

const draft = ref(emptyDraft(props.date))
const entries = ref<LogEntry[]>([])
const unreadable = ref(0)
const busy = ref(false)
const message = ref('')
const actionError = ref('')
const loadError = ref('')
const draftError = ref('')

const todays = computed(() => entries.value.filter((entry) => entry.date === props.date))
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
    return contents
  } catch (cause) {
    loadError.value = `The saved log could not be read. ${describe(cause)}`
    return undefined
  }
}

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
    const contents = await loadLog()
    const stored = await readDraft()
    if (!stored) return
    if (contents && alreadySaved(stored, contents.seenIds)) await setDraft(emptyDraft(props.date))
    else draft.value = stored
  }, 'Unsaved text could not be restored.')

const save = () =>
  run(async () => {
    const { date } = draft.value
    await addEntries(draftEntries(draft.value, new Date()))
    if (date !== props.date) message.value = `Saved for ${formatDate(date)}.`
    await setDraft(emptyDraft(props.date))
    await loadLog()
  }, 'Not saved. Your text is still in the box.')

const remove = (entry: LogEntry) =>
  run(async () => {
    if (!confirm(`Delete "${entry.raw_text}"?`)) return
    await deleteEntry(entry.id)
    await loadLog()
  }, 'Not deleted.')

onMounted(load)
</script>

<template>
  <section>
    <h2><label for="log">Log what you did</label></h2>
    <textarea
      id="log"
      :value="draft.text"
      rows="4"
      :readonly="busy"
      placeholder="One exercise per line"
      @input="onInput"
    />
    <template v-if="isOtherDay">
      <p>This will be logged for {{ formatDate(draft.date) }}, when you started writing it.</p>
      <button :disabled="busy" @click="setDraft({ ...draft, date })">Log it for today instead</button>
    </template>
    <button :disabled="busy || isBlank" @click="save">Save</button>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="actionError" role="alert">{{ actionError }}</p>
    <p v-if="draftError" role="alert">{{ draftError }}</p>

    <ul v-if="todays.length > 0" aria-label="Logged today">
      <li v-for="entry in todays" :key="entry.id">
        <span>{{ entry.raw_text }}</span>
        <button :disabled="busy" :aria-label="`Delete ${entry.raw_text}`" @click="remove(entry)">Delete</button>
      </li>
    </ul>
    <p v-if="unreadable > 0">{{ unreadable }} damaged log lines could not be read. They are still in the file.</p>
    <template v-if="loadError">
      <p role="alert">{{ loadError }}</p>
      <button :disabled="busy" @click="run(async () => void (await loadLog()), '')">Try again</button>
    </template>
  </section>
</template>
