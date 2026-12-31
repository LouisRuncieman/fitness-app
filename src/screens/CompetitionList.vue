<script setup lang="ts">
import { computed } from 'vue'
import { competitionsAhead, competitionsOver, daysUntil, suggested, type Goal } from '../profile/goals'
import { schedule } from '../program/current'
import { formatDate } from '../program/program'
import { typed, useGoalForm } from './useGoalForm'

/** Competitions, on the Profile page. */
const props = defineProps<{ today: string }>()

const { goals, form, isNew, box, open, save, submit, remove, newId } = useGoalForm<Goal>('competitionForm')
const ahead = computed(() => competitionsAhead(goals.value, props.today))
const over = computed(() => competitionsOver(goals.value, props.today))
const suggestions = computed(() => suggested(goals.value, schedule.value, props.today))

function when({ date }: Goal): string {
  if (!date) return 'No date yet'
  const days = daysUntil(date, props.today)
  if (days < 0) return formatDate(date)
  return `${formatDate(date)}, ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}`
}
</script>

<template>
  <div class="panel space-y-3">
    <h2 class="font-display text-xl">Competitions</h2>

    <ul v-if="ahead.length > 0" class="divide-y divide-line" aria-label="Competitions ahead">
      <li v-for="goal in ahead" :key="goal.id">
        <button class="press w-full py-3 text-left" :aria-label="`Change ${goal.title}`" @click="open(goal)">
          <span class="block font-display text-xl leading-tight">{{ goal.title }}</span>
          <span class="block text-sm">{{ when(goal) }}</span>
          <span v-if="goal.notes" class="log-text block text-sm text-muted">{{ goal.notes }}</span>
        </button>
      </li>
    </ul>

    <div v-for="day in form ? [] : suggestions" :key="day.date" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-line p-3">
      <p class="min-w-0 flex-[1_1_9rem]"><span class="font-semibold">{{ day.session }}</span><br />{{ formatDate(day.date) }}, from your program</p>
      <button class="button-quiet shrink-0" :aria-label="`Add ${day.session}`" @click="save({ id: newId(), title: day.session, isCompetition: true, date: day.date })">Add</button>
    </div>

    <form v-if="form" ref="box" class="space-y-3 border-t border-line pt-4" @submit.prevent="submit({ isCompetition: true, ...(form.isDone && { isDone: true }) })">
      <h3 class="font-semibold">{{ isNew ? 'New competition' : 'Change competition' }}</h3>
      <label class="field-label">
        Name
        <input class="field" :value="form.title" autocomplete="off" autocapitalize="sentences" placeholder="ATHX, Hyrox, a 10 km race…" @input="form.title = typed($event)" />
      </label>
      <label class="field-label">
        Date
        <input class="field" type="date" :value="form.date ?? ''" @input="form.date = typed($event)" />
      </label>
      <label class="field-label">
        Notes
        <textarea class="field field-sizing-content block resize-none py-3" rows="2" :value="form.notes ?? ''" placeholder="Events, targets, and later the result" @input="form.notes = typed($event)" />
      </label>
      <div class="flex flex-wrap gap-3">
        <button class="button flex-1" :disabled="!form.title.trim()">Save</button>
        <button type="button" class="button-quiet" @click="form = undefined">Cancel</button>
        <button v-if="!isNew" type="button" class="button-quiet" @click="remove">Delete</button>
      </div>
    </form>
    <button v-else class="button-quiet w-full" @click="open({ id: newId(), title: '', isCompetition: true })">Add a competition</button>

    <details v-if="over.length > 0">
      <summary class="min-h-12 py-3 font-semibold">Past competitions ({{ over.length }})</summary>
      <ul class="divide-y divide-line">
        <li v-for="goal in over" :key="goal.id">
          <button class="press w-full py-3 text-left" :aria-label="`Change ${goal.title}`" @click="open(goal)">
            <span class="block font-semibold">{{ goal.title }}</span>
            <span class="block text-sm text-muted">{{ when(goal) }}</span>
            <span v-if="goal.notes" class="log-text block text-sm">{{ goal.notes }}</span>
          </button>
        </li>
      </ul>
    </details>
  </div>
</template>
