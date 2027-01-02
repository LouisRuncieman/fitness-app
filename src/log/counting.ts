import { listedCounting } from './library'

/** How the weight and reps written for an exercise add up to all that was moved. */
export interface Counting {
  /** Two weights, such as a dumbbell in each hand: the weight written is one of them. */
  two: boolean
  /** The reps written are for each leg or arm. */
  sides: boolean
}

const ONE_ARM = /\b(?:single|one)[ -]arm/i
const ONE_WEIGHT = /\b(?:goblet|pullover|snatch)\b/i
const PAIRED = /\b(?:dumbbells?|db|double kettlebell)\b|\b(?:lateral raise|front raise|rear delt fly|hammer curl|farmer)/i
const EACH_SIDE = /\blunges?\b|\bsplit squats?\b|\bstep[ -]?ups?\b|\bpistol|\bconcentration curl|\b(?:single|one)[ -](?:arm|leg)/i

/** As the exercise list has it, or else going by the name. */
export const countingOf = (name: string): Counting => listedCounting(name) ?? {
  two: PAIRED.test(name) && !/\b(?:cable|machine|plate)\b/i.test(name) && !ONE_ARM.test(name) && !ONE_WEIGHT.test(name),
  sides: EACH_SIDE.test(name),
}

/** What the written weight times reps is to be multiplied by: the weight is one dumbbell, and the reps one side. */
export function timesMoved(name: string): number {
  const { two, sides } = countingOf(name)
  return (two ? 2 : 1) * (sides ? 2 : 1)
}
