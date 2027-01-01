import { ref } from 'vue'
import { exerciseKey } from './exercise'
import { keyNow } from './library'

/** How the weight and reps written for an exercise add up to all that was moved. */
export interface Counting {
  /** Two weights, such as a dumbbell in each hand: the weight written is one of them. */
  two: boolean
  /** The reps written are for each leg or arm. */
  sides: boolean
}

interface Choices {
  /** Only what is written is counted. */
  off?: boolean
  /** The owner's word on an exercise, by its key. */
  byName: Record<string, Counting>
}

const KEY = 'counting'

function read(): Choices {
  try {
    const { off, byName = {} } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Choices>
    return { off, byName }
  } catch {
    return { byName: {} }
  }
}

export const choices = ref(read())

function write(next: Choices) {
  choices.value = next
  localStorage.setItem(KEY, JSON.stringify(next))
}

export const setCountsBoth = (isOn: boolean) => write({ ...choices.value, off: !isOn })
export const setCounting = (name: string, counting: Counting) =>
  write({ ...choices.value, byName: { ...choices.value.byName, [exerciseKey(name)]: counting } })

const ONE_ARM = /\b(?:single|one)[ -]arm/i
const ONE_WEIGHT = /\bgoblet\b/i
const PAIRED = /\b(?:dumbbells?|db)\b|\b(?:lateral raise|front raise|rear delt fly|hammer curl|farmer)/i
const EACH_SIDE = /\blunges?\b|\bsplit squats?\b|\bstep[ -]?ups?\b|\bpistol|\b(?:single|one)[ -](?:arm|leg)/i

/** Going by the name, until the owner says otherwise. */
export const usualCounting = (name: string): Counting => ({
  two: PAIRED.test(name) && !/\bcable\b/i.test(name) && !ONE_ARM.test(name) && !ONE_WEIGHT.test(name),
  sides: EACH_SIDE.test(name),
})

export function countingOf(name: string): Counting {
  const { byName } = choices.value
  const key = exerciseKey(name)
  return byName[key] ?? Object.entries(byName).find(([stored]) => keyNow(stored) === key)?.[1] ?? usualCounting(name)
}

/** What the written weight times reps is to be multiplied by. */
export function timesMoved(name: string): number {
  if (choices.value.off) return 1
  const { two, sides } = countingOf(name)
  return (two ? 2 : 1) * (sides ? 2 : 1)
}
