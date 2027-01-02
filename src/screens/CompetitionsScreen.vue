<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { addCompetition, eventsOf, exercisesOf } from '../profile/competitions'
import { amountsText, resultOf } from '../profile/results'
import { log } from '../log/current'
import { competitionsAhead, competitionsOver, isGoal, suggested, withGoal, type Goal } from '../profile/goals'
import { editProfile, loaded, loadError, loadProfile, profile, saveError } from '../profile/profile'
import { schedule } from '../program/current'
import { formatDate } from '../program/program'
import CompetitionCard from './CompetitionCard.vue'

/** Every competition, those ahead first. Each has a page of its own. */
const props = defineProps<{ today: string }>()
const emit = defineEmits<{ open: [id: string] }>()

const goals = computed(() => profile.value.targets ?? [])
const ahead = computed(() => competitionsAhead(goals.value, props.today))
const over = computed(() => competitionsOver(goals.value, props.today))
const suggestions = computed(() => suggested(goals.value, schedule.value, props.today))
const dateOf = (date: string) => formatDate(date, props.today)

/** Each result of a competition gone by, as one line. */
const resultsOf = (goal: Goal) => {
  const day = (log.value?.entries ?? []).filter(({ date }) => date === goal.date)
  return eventsOf(goal).flatMap((event) => [
    ...(event.result ? [`${event.name}: ${event.result}`] : []),
    ...exercisesOf(event).flatMap((exercise) => (amountsText(exercise.name, resultOf(exercise, day)) ? [`${exercise.name}: ${amountsText(exercise.name, resultOf(exercise, day))}`] : [])),
  ])
}

const name = ref('')
function add(title: string, date?: string) {
  if (title.trim()) emit('open', addCompetition(title, date))
}

/** What was half typed in the form that older versions had. */
function keepOldForm() {
  for (const key of ['competitionForm', 'goalForm']) {
    try {
      const old: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
      if (!isGoal(old) || !old.isCompetition) continue
      if (old.title.trim()) void editProfile('targets', withGoal(goals.value, { ...goals.value.find(({ id }) => id === old.id), ...old }))
      localStorage.removeItem(key)
    } catch {
      // Then there is nothing to keep.
    }
  }
}
onMounted(async () => {
  await loadProfile()
  if (loaded.value) keepOldForm()
})
</script>

<template>
  <section class="space-y-3">
    <h1 class="sr-only">Competitions</h1>
    <p v-if="loadError || saveError" class="panel border-2 border-accent" role="alert">{{ loadError || saveError }}</p>
    <template v-if="loaded">
      <ul v-if="ahead.length > 0" class="space-y-3" aria-label="Competitions ahead">
        <li v-for="goal in ahead" :key="goal.id"><CompetitionCard :goal="goal" :today="today" opens @open="emit('open', goal.id)" /></li>
      </ul>

      <div v-for="day in suggestions" :key="day.date" class="panel flex flex-wrap items-center justify-between gap-3">
        <p class="min-w-0 flex-[1_1_9rem]"><span class="font-semibold">{{ day.session }}</span><br />{{ formatDate(day.date) }}, from your program</p>
        <button class="button-quiet shrink-0" :aria-label="`Add ${day.session}`" @click="add(day.session, day.date)">Add</button>
      </div>

      <form class="panel space-y-3" @submit.prevent="add(name)">
        <label class="field-label">
          New competition
          <input class="field" :value="name" autocomplete="off" autocapitalize="sentences" placeholder="Hyrox, a 10 km race…" @input="name = ($event.target as HTMLInputElement).value" />
        </label>
        <button class="button-quiet w-full" :disabled="!name.trim()">Add</button>
      </form>

      <div v-if="over.length > 0" class="panel">
        <h2 class="font-display text-xl">Past</h2>
        <ul class="divide-y divide-line">
          <li v-for="goal in over" :key="goal.id">
            <button class="press w-full py-3 text-left" @click="emit('open', goal.id)">
              <span class="block font-semibold">{{ goal.title }}</span>
              <span v-if="goal.date" class="block text-sm text-muted">{{ dateOf(goal.date) }}</span>
              <span v-for="(text, index) in resultsOf(goal)" :key="index" class="block text-sm">{{ text }}</span>
            </button>
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>
