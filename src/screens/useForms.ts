import { ref } from 'vue'
import { describe } from '../describe'
import { createDraft, dropSaved, type Draft, type Editor } from '../log/draft'
import { readDraft, readEditor, writeDraft, writeEditor } from '../log/storage'

/** What is typed but not in the log yet. Android may close the app at any moment, so every edit is stored. */
export function useForms(date: string) {
  const draft = ref(createDraft(date))
  /** While this is open, it is the only form on screen, whichever day is shown. */
  const editor = ref<Editor>()
  // Until the stored draft has been read, typing would overwrite it.
  const loaded = ref(false)
  /** Why the last edit was not stored. */
  const error = ref('')

  async function store(write: Promise<void>, what: string) {
    try {
      await write
      error.value = ''
    } catch (cause) {
      error.value = `${what} will be lost if the app closes. ${describe(cause)}`
    }
  }
  function setDraft(next: Draft) {
    draft.value = next
    return store(writeDraft(next), 'Unsaved text')
  }
  function setEditor(next: Editor | undefined) {
    editor.value = next
    return store(writeEditor(next), 'Unsaved changes')
  }

  /** Reads what was stored, once. Rejects if that failed, and can then be tried again. */
  async function load() {
    if (loaded.value) return
    draft.value = (await readDraft()) ?? draft.value
    editor.value = await readEditor()
    loaded.value = true
  }

  /** Empties what turns out to be in the log: it was saved just before the app closed. */
  async function clearSaved(seenIds: Set<string>) {
    const unsaved = dropSaved(draft.value, seenIds)
    if (unsaved !== draft.value) await setDraft(unsaved)
    if (editor.value?.isNew && seenIds.has(editor.value.id)) await setEditor(undefined)
  }
  return { draft, editor, loaded, error, setDraft, setEditor, load, clearSaved }
}
