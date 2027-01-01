import { program as bundled } from './bundled'
import type { ProgramDay } from './program'

/** The day's bare minimum exercise. A copy of the built-in program from before it had them still gets its own. */
export const bareExercise = (plan: ProgramDay | undefined) =>
  plan && (plan.minimumExercise ?? bundled.find(({ date, session }) => date === plan.date && session === plan.session)?.minimumExercise)
