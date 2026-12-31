import { ref, watch } from 'vue'

/** What was said but is not in the log yet. Android may close the app at any moment, so it is stored. */
export interface Words {
  /** Changes with every edit, so saving the same words twice cannot log them twice. */
  batch: string
  /** The day it was said on. */
  date: string
  text: string
}

const KEY = 'spokenWords'

function stored(): Words | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Words> | null
    return [value?.batch, value?.date, value?.text].every((field) => typeof field === 'string') ? (value as Words) : undefined
  } catch {
    return undefined
  }
}

export const words = ref(stored())
watch(
  words,
  (value) => {
    if (value) localStorage.setItem(KEY, JSON.stringify(value))
    else localStorage.removeItem(KEY)
  },
  { flush: 'sync' },
)

/** They belong to the day they were started on. */
export const setWords = (text: string, date: string) => (words.value = { batch: crypto.randomUUID(), date: words.value?.date ?? date, text })
export const addWords = (heard: string, date: string) => setWords([words.value?.text, heard.trim()].filter(Boolean).join('\n'), date)
