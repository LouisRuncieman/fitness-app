import { ref } from 'vue'
import { describe } from '../describe'

/** What a page's buttons share: one thing at a time, and what came of it. */
export function useAction() {
  const busy = ref(false)
  const message = ref('')
  const error = ref('')

  /** Does nothing while something else is busy. `failure` comes before the reason. */
  async function run(action: () => Promise<void>, failure: string) {
    if (busy.value) return
    busy.value = true
    message.value = ''
    error.value = ''
    try {
      await action()
    } catch (cause) {
      error.value = `${failure} ${describe(cause)}`
    } finally {
      busy.value = false
    }
  }
  return { busy, message, error, run }
}
