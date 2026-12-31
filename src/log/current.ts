import { ref, shallowRef } from 'vue'
import { describe } from '../describe'
import { dayPlans, loadProgram, plansLoaded, program } from '../program/current'
import { localDate } from '../program/program'
import type { LogContents } from './log'
import { keepPlans, readLog } from './storage'

/** The log as it was last read, for every page. Undefined until then. */
export const log = shallowRef<LogContents>()
/** Why it could not be read the last time. What was read before stays. */
export const logProblem = ref('')

async function readWithPlans(): Promise<LogContents> {
  try {
    await loadProgram()
    return await keepPlans(program.value, localDate(new Date()))
  } catch {
    // The copies can wait for the next time, but the log itself should show.
    return readLog()
  }
}

/** Reads it again. Call this after anything was written to it. False if that failed, which `logProblem` explains. */
export async function refreshLog(): Promise<boolean> {
  try {
    const contents = await readWithPlans()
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
