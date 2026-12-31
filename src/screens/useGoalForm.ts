import { computed, nextTick, ref, watch, type Ref } from 'vue'
import { isGoal, withGoal, type Goal } from '../profile/goals'
import { editProfile, profile } from '../profile/profile'

/** Up to version 0.0.89 there was one form for both, kept under the key of the goals. */
function separate() {
  try {
    const text = localStorage.getItem('goalForm') ?? 'null'
    if (!(JSON.parse(text) as Goal | null)?.isCompetition) return
    localStorage.setItem('competitionForm', text)
    localStorage.removeItem('goalForm')
  } catch {
    // Then there is nothing to keep.
  }
}

/**
 * The form for one goal or competition. What is typed is kept under `key`, because Android may close the app
 * meanwhile. `isForm` checks what else is in it.
 */
export function useGoalForm<Form extends Goal>(key: string, isForm: (goal: Goal) => boolean = () => true) {
  separate()
  const stored = (): Form | undefined => {
    try {
      const goal: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
      return isGoal(goal) && isForm(goal) ? (goal as Form) : undefined
    } catch {
      return undefined
    }
  }
  const goals = computed(() => profile.value.targets ?? [])
  /** Its id is a new one, or that of the goal being changed. */
  const form = ref(stored()) as Ref<Form | undefined>
  watch(form, (goal) => (goal ? localStorage.setItem(key, JSON.stringify(goal)) : localStorage.removeItem(key)), { deep: true, flush: 'sync' })
  const isNew = computed(() => !goals.value.some(({ id }) => id === form.value?.id))
  const box = ref<HTMLFormElement>()

  async function open(goal: Form) {
    form.value = { ...goal }
    await nextTick()
    box.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  const save = (goal: Goal) => void editProfile('targets', withGoal(goals.value, goal))

  /** Stores the form's title, date and notes, with what else is given. */
  function submit(more: Partial<Goal>) {
    const { id, title, date, notes } = { ...form.value!, ...more }
    if (!title.trim()) return
    save({ id, ...more, title: title.trim(), ...(date && { date }), ...(notes?.trim() && { notes: notes.trim() }) })
    form.value = undefined
  }

  function remove() {
    const { id, title } = form.value!
    if (!confirm(`Delete "${title}"?`)) return
    void editProfile('targets', goals.value.filter((goal) => goal.id !== id))
    form.value = undefined
  }

  const newId = () => crypto.randomUUID()
  return { goals, form, isNew, box, open, save, submit, remove, newId }
}

/** Not v-model, which ignores the word still being typed on Android keyboards. */
export const typed = (event: Event) => (event.target as HTMLInputElement).value
