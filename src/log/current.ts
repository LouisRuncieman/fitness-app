import { ref, shallowRef } from 'vue'
import { describe } from '../describe'
import { dayPlans, loadProgram, plansLoaded, program } from '../program/current'
import { localDate } from '../program/program'
import type { LogContents } from './log'
import { renamed } from './rename'
import { listsApart } from './sets'
import { addChosen, changeChosen, keepPlans, plansSaved, readLog } from './storage'

/** The log as it was last read, for every page. Undefined until then. */
export const log = shallowRef<LogContents>()
/** Why it could not be read the last time. What was read before stays. */
export const logProblem = ref('')

async function readWithPlans(): Promise<LogContents> {
  try {
    await loadProgram()
    const contents = await keepPlans(program.value, localDate(new Date()))
    // Old wordings are brought up to the library's.
    const named = await addChosen(({ entries }) => renamed(entries))
    // And a list of reps to the sets it stands for.
    const apart = (await changeChosen(({ entries, seenIds }) => listsApart(entries, seenIds))).entries.length
    return named + apart > 0 ? await readLog() : contents
  } catch {
    // The copies can wait for the next time, but the log itself should show.
    return readLog()
  }
}

/** Reads it again. Call this after anything was written to it. False if that failed, which `logProblem` explains. */
export async function refreshLog(): Promise<boolean> {
  try {
    const saves = plansSaved()
    let contents = await readWithPlans()
    // A plan was changed while this was being read.
    if (plansSaved() !== saves) contents = await readLog()
    dayPlans.value = contents.plans
    plansLoaded.value = true
    log.value = contents
    logProblem.value = ''
    return true
  } catch (cause) {
    logProblem.value = `The saved log could not be read. ${describe(cause)}`
    return false
  }
}
