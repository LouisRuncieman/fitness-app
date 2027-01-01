import { computed } from 'vue'
import { log } from '../log/current'
import { schedule } from '../program/current'
import { runDaysIn } from '../progress/runs'
import { bestsByDay } from './bests'
import { loaded, profile } from './profile'

/** The personal bests set on each day. None until the typed ones are known, which may stand above them. */
export const bestDays = computed(() => (loaded.value && log.value ? bestsByDay(log.value.entries, runDaysIn(schedule.value), profile.value) : new Map<string, never>()))
