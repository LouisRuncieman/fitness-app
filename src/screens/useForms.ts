import { ref } from 'vue'
import { describe } from '../describe'
import { createDraft, draftEntry, isBlank, type Draft, type Editor } from '../log/draft'
import { formatExercise } from '../log/exercise'
import { exerciseOf } from '../log/history'
import { createEntry, editEntry, type LogContents, type LogEntry } from '../log/log'
import { readDraft, readEditor, writeDraft, writeEditor } from '../log/storage'

/** The form of a whole workout. Android may close the app at any moment, so every edit is stored. */
export function useForms() {
  /** While this is open, it is the only form on screen, whichever day is shown. */
  const editor = ref<Editor>()
  // Until what was stored has been read, typing would overwrite it.
  const loaded = ref(false)
  /** Why the last edit was not stored. */
  const error = ref('')
  let draft: Draft | undefined
  let old: Editor | undefined

  async function setEditor(next: Editor | undefined) {
    editor.value = next
    try {
      await writeEditor(next)
      error.value = ''
    } catch (cause) {
      error.value = `Unsaved changes will be lost if the app closes. ${describe(cause)}`
    }
  }

  /** Reads what was stored, once. Rejects if that failed, and can then be tried again. */
  async function load() {
    if (loaded.value) return
    draft = await readDraft()
    const stored = await readEditor()
    if (stored?.summary || stored?.watchText !== undefined) editor.value = stored
    else old = stored
    loaded.value = true
  }

  /** Exercises that were still in a form of version 0.0.284 or older, as the entries they were to be. */
  function leftOver({ entries, seenIds }: LogContents): LogEntry[] {
    const found: LogEntry[] = []
    if (draft && !isBlank(draft)) {
      const entry = draftEntry({ ...draft, exercise: { ...draft.exercise, name: draft.exercise.name.trim() || 'Exercise' } }, new Date())
      if (!seenIds.has(entry.id)) found.push(entry)
    }
    if (old?.isNew && !seenIds.has(old.id)) found.push({ ...createEntry(old.id, old.date, new Date(), { ...old.exercise, name: old.exercise.name.trim() || old.plan?.name || 'Exercise' }), ...(old.plan && { planned: formatExercise(old.plan) }) })
    const changed = old && !old.isNew && entries.find(({ id }) => id === old!.id)
    if (changed) found.push(editEntry(changed, { ...old!.exercise, name: old!.exercise.name.trim() || exerciseOf(changed)?.name || 'Exercise' }))
    return found
  }
  async function clearLeftOver() {
    // First, because a changed entry has nothing else to tell that it was already saved.
    if (old) await writeEditor(undefined)
    if (draft && !isBlank(draft)) await writeDraft(createDraft(draft.date))
    draft = old = undefined
  }
  return { editor, loaded, error, setEditor, load, leftOver, clearLeftOver }
}
