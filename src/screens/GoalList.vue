<script setup lang="ts">
import { computed } from 'vue'
import type { LogContents } from '../log/log'
import { check, daysUntil, TERMS, type CheckedGoal, type Term } from '../profile/goals'
import { describeTarget } from '../profile/targets'
import { schedule } from '../program/current'
import { formatDate } from '../program/program'
import { typed, useGoalForm } from './useGoalForm'

/** Goals in the user's own words, on the Profile page. Those that the log can check tick themselves off. */
const props = defineProps<{ today: string; log?: LogContents }>()

const { goals, form, isNew, box, open, submit, remove, newId } = useGoalForm('goalForm')
const data = computed(() => ({ entries: props.log?.entries ?? [], body: props.log?.body, schedule: schedule.value, today: props.today }))
const checked = computed(() => check(goals.value, data.value))
const groups = computed(() =>
  [...(Object.keys(TERMS) as Term[]), undefined].flatMap((term) => {
    const list = checked.value.filter(({ goal, isReached }) => !isReached && goal.term === term)
    return list.length > 0 ? [{ term, label: term && TERMS[term], list }] : []
  }),
)
const reached = computed(() => checked.value.filter(({ isReached }) => isReached))
/** What the app makes of the title that is being typed. */
const typing = computed(() => form.value && check([{ ...form.value, isManual: undefined, isDone: undefined, since: goals.value.find(({ id, title }) => id === form.value!.id && title === form.value!.title.trim()) ? form.value!.since : props.today }], data.value)[0])

function due(date: string): string {
  const days = daysUntil(date, props.today)
  return `By ${formatDate(date)}${days === 0 ? ', today' : days > 0 ? `, ${days} ${days === 1 ? 'day' : 'days'} left` : ', which has passed'}`
}
const reachedText = ({ goal, progress }: CheckedGoal) => (progress.reachedOn && !goal.isDone ? `${formatDate(progress.reachedOn)}, from your log` : 'Ticked off by you')

function flag(name: 'isDone' | 'isManual', isOn: boolean) {
  const { [name]: _, ...rest } = form.value!
  form.value = { ...rest, ...(isOn && { [name]: true }) }
}
</script>

<template>
  <div class="panel space-y-3">
    <h2 class="font-display text-xl">Goals</h2>
    <p v-if="groups.length === 0 && !form" class="text-muted">A lift, a run, a streak, or anything else in your own words. If your log can show it, it ticks itself off.</p>

    <section v-for="{ term, label, list } in groups" :key="term ?? 'any'" :aria-label="label ?? 'Other goals'">
      <h3 v-if="label" class="text-sm font-semibold text-muted">{{ label }}</h3>
      <ul class="divide-y divide-line">
        <li v-for="{ goal, progress } in list" :key="goal.id">
          <button class="press w-full py-3 text-left" :aria-label="`Change ${goal.title}`" @click="open(goal)">
            <span class="block font-display text-xl leading-tight">{{ goal.title }}</span>
            <span v-if="progress.part !== undefined" class="goal-bar my-2"><span :style="{ width: `${progress.part * 100}%` }" /></span>
            <span v-if="progress.text" class="block text-sm">{{ progress.text }}</span>
            <span v-if="goal.date" class="block text-sm">{{ due(goal.date) }}</span>
            <span v-if="goal.notes" class="log-text block text-sm text-muted">{{ goal.notes }}</span>
          </button>
        </li>
      </ul>
    </section>

    <form v-if="form" ref="box" class="space-y-3 border-t border-line pt-4" @submit.prevent="submit(today)">
      <h3 class="font-semibold">{{ isNew ? 'New goal' : 'Change goal' }}</h3>
      <label class="field-label">
        Goal
        <input class="field" :value="form.title" autocomplete="off" autocapitalize="sentences" placeholder="Deadlift 200 kg, 5 km under 25 min…" @input="form.title = typed($event)" />
      </label>
      <div v-if="form.title.trim()" class="text-sm" aria-live="polite">
        <template v-if="typing?.target">
          <p>{{ form.isManual ? 'Your log can show' : 'Ticks itself off when your log shows' }} {{ describeTarget(typing.target) }}.</p>
          <p v-if="typing.progress.before" class="text-muted">You did this before: {{ typing.progress.before }}. It counts again from today.</p>
          <p v-else-if="typing.progress.text" class="text-muted">{{ typing.progress.text }}</p>
        </template>
        <p v-else class="text-muted">Your log can’t show this one, so tick it off yourself.</p>
      </div>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(min(4.5rem,100%),1fr))] gap-2" role="radiogroup" aria-label="How far ahead">
        <label
          v-for="(label, term) in TERMS"
          :key="term"
          class="choice day-choice press relative flex min-h-12 items-center justify-center rounded-2xl px-2 text-center text-sm font-semibold"
        >
          <input class="sr-only" type="radio" name="goal-term" :checked="form.term === term" @change="form.term = term" />
          {{ label.replace(' term', '') }}
        </label>
      </div>
      <label class="field-label">
        By when, if it matters
        <input class="field" type="date" :value="form.date ?? ''" @input="form.date = typed($event)" />
      </label>
      <label class="field-label">
        Notes
        <textarea class="field field-sizing-content block resize-none py-3" rows="2" :value="form.notes ?? ''" placeholder="Where you are now, and why it matters" @input="form.notes = typed($event)" />
      </label>
      <label v-if="typing?.target" class="flex min-h-12 items-center gap-3 font-semibold"><input class="size-5 accent-ink" type="checkbox" :checked="!form.isManual" @change="flag('isManual', !form.isManual)" />Tick it off for me</label>
      <label v-if="!isNew && (!typing?.target || form.isManual || form.isDone || !typing.progress.reachedOn)" class="flex min-h-12 items-center gap-3 font-semibold"><input class="size-5 accent-ink" type="checkbox" :checked="form.isDone" @change="flag('isDone', !form.isDone)" />Done</label>
      <div class="flex flex-wrap gap-3">
        <button class="button flex-1" :disabled="!form.title.trim()">Save</button>
        <button type="button" class="button-quiet" @click="form = undefined">Cancel</button>
        <button v-if="!isNew" type="button" class="button-quiet" @click="remove">Delete</button>
      </div>
    </form>
    <button v-else class="button-quiet w-full" @click="open({ id: newId(), title: '' })">Add a goal</button>

    <details v-if="reached.length > 0">
      <summary class="min-h-12 py-3 font-semibold">Goals reached ({{ reached.length }})</summary>
      <ul class="divide-y divide-line">
        <li v-for="item in reached" :key="item.goal.id">
          <button class="press w-full py-3 text-left" :aria-label="`Change ${item.goal.title}`" @click="open(item.goal)">
            <span class="block font-semibold">{{ item.goal.title }}</span>
            <span class="block text-sm text-muted">{{ reachedText(item) }}</span>
          </button>
        </li>
      </ul>
    </details>
  </div>
</template>
