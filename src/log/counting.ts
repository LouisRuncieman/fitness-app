import { ref } from 'vue'

/** How the weight and reps written for an exercise add up to all that was moved. */
export interface Counting {
  /** Two weights, such as a dumbbell in each hand: the weight written is one of them. */
  two: boolean
  /** The reps written are for each leg or arm. */
  sides: boolean
}

/** The two questions for Settings. Which exercises each is about goes by the name, and is not set one by one. */
interface Choices {
  /** False if the weight written for dumbbells is both together. */
  two?: boolean
  /** False if the reps written for one arm or leg at a time are both sides together. */
  sides?: boolean
}

const KEY = 'counting'

function read(): Choices {
  try {
    // "off" was how both were turned off, before there were two.
    const { off, two, sides } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Choices & { off?: boolean }
    return off ? { two: false, sides: false } : { two, sides }
  } catch {
    return {}
  }
}

export const choices = ref(read())

export function setCounting(change: Choices) {
  choices.value = { ...choices.value, ...change }
  localStorage.setItem(KEY, JSON.stringify(choices.value))
}

const ONE_ARM = /\b(?:single|one)[ -]arm/i
const ONE_WEIGHT = /\bgoblet\b/i
const PAIRED = /\b(?:dumbbells?|db)\b|\b(?:lateral raise|front raise|rear delt fly|hammer curl|farmer)/i
const EACH_SIDE = /\blunges?\b|\bsplit squats?\b|\bstep[ -]?ups?\b|\bpistol|\b(?:single|one)[ -](?:arm|leg)/i

/** What an exercise is, going by its name. */
export const countingOf = (name: string): Counting => ({
  two: PAIRED.test(name) && !/\bcable\b/i.test(name) && !ONE_ARM.test(name) && !ONE_WEIGHT.test(name),
  sides: EACH_SIDE.test(name),
})

/** What the written weight times reps is to be multiplied by. */
export function timesMoved(name: string): number {
  const { two, sides } = countingOf(name)
  return (two && choices.value.two !== false ? 2 : 1) * (sides && choices.value.sides !== false ? 2 : 1)
}
