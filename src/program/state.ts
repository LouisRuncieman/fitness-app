import { computed, ref, shallowRef } from 'vue'
import type { DayRecord } from '../log/log'
import type { ProgramDay } from './program'

/*
 * What the day rules read of the plan. It imports nothing that reads or writes files, so the log and the
 * workout rules can use it. current.ts loads it and changes it.
 */

/** Empty until it has been read, and if it cannot be. The built-in one must never stand in for a real one. */
export const program = shallowRef<ProgramDay[]>([])
/** Why the program could not be read. */
export const programError = ref('')
/** The log's own copies, by date. */
export const dayPlans = shallowRef<ReadonlyMap<string, DayRecord>>(new Map())
/** Until the log's copies have been read, a day must not be changed: its last change may be missing here. */
export const plansLoaded = ref(false)

/** What each day's plan is: the log's copy where there is one, or else the program's. */
export const schedule = computed(() => mergePlans(program.value, dayPlans.value))

export function mergePlans(days: ProgramDay[], records: ReadonlyMap<string, DayRecord>): ProgramDay[] {
  const own = [...records.values()].flatMap(({ day, edited }) => edited ?? day ?? [])
  return [...days.filter(({ date }) => !records.has(date)), ...own].sort((a, b) => a.date.localeCompare(b.date))
}
