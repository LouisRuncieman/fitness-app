<script setup lang="ts">
import { computed } from 'vue'
import type { LogContents } from '../log/log'
import { check, goalsByYear, type CheckedGoal } from '../profile/goals'
import { profile } from '../profile/profile'
import { LOOKS } from '../profile/targets'
import { schedule } from '../program/current'
import TypePattern from './TypePattern.vue'

/** Every goal by the year it was set in, with when it was reached. `log` is undefined until it has been read. */
const props = defineProps<{ today: string; log?: LogContents }>()

const years = computed(() => (props.log ? goalsByYear(check(profile.value.targets ?? [], { entries: props.log.entries, schedule: schedule.value, today: props.today })) : []))
const day = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
const type = ({ target, isReached }: CheckedGoal) => (target && isReached ? LOOKS[target.kind] : undefined)

function summary(list: CheckedGoal[]): string {
  const reached = list.filter(({ isReached }) => isReached).length
  if (reached === 0) return list.length === 1 ? 'One goal set' : `${list.length} goals set`
  return reached === list.length ? `${reached === 1 ? 'Reached' : `All ${reached} reached`}. Well done!` : `${reached} of ${list.length} reached. Well done!`
}
</script>

<template>
  <section class="space-y-6 pt-2">
    <h1 class="sr-only">Goals by year</h1>
    <p v-if="log && years.length === 0" class="panel">No goals yet. Set one on the Profile page, and it is kept here for good.</p>
    <section v-for="{ year, list } in years" :key="year ?? 'none'" class="space-y-3">
      <div class="px-2">
        <h2 class="font-display text-4xl leading-none">{{ year ?? 'No date' }}</h2>
        <p class="mt-1">{{ summary(list) }}</p>
      </div>
      <ul class="space-y-3">
        <li v-for="item in list" :key="item.goal.id" class="relative overflow-hidden" :class="type(item) ? `poster rounded-[1.75rem] px-5 py-4 type-${type(item)}` : 'panel'">
          <TypePattern v-if="type(item)" :type="type(item)!" />
          <div class="relative flex items-start justify-between gap-3">
            <h3 class="min-w-0 font-display text-2xl leading-tight">{{ item.goal.title }}</h3>
            <svg v-if="item.isReached" class="mt-1 size-7 shrink-0 fill-none stroke-current stroke-[4]" viewBox="0 0 24 24" role="img" aria-label="Reached"><path d="M4 13l5 5L20 6" /></svg>
          </div>
          <div class="relative mt-1 text-sm">
            <p v-if="item.goal.since">Set on {{ day(item.goal.since) }}</p>
            <p v-if="item.reachedOn" class="font-semibold">Reached on {{ day(item.reachedOn) }}</p>
            <p v-else-if="item.isReached" class="font-semibold">Reached</p>
            <template v-else>
              <p v-if="item.goal.date">To reach by {{ day(item.goal.date) }}</p>
              <span v-if="item.progress.part !== undefined" class="goal-bar my-2"><span :style="{ width: `${item.progress.part * 100}%` }" /></span>
              <p v-if="item.progress.text">{{ item.progress.text }}</p>
            </template>
            <p v-if="item.goal.notes" class="log-text mt-1">{{ item.goal.notes }}</p>
          </div>
        </li>
      </ul>
    </section>
  </section>
</template>
