<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { daysUntil, isGoal, past, suggested, upcoming, withGoal, type Goal } from '../profile/goals'
import { editProfile, profile } from '../profile/profile'
import { schedule } from '../program/current'
import { formatDate, type ProgramDay } from '../program/program'

/** Goals and competitions, on the Profile page. */
const props = defineProps<{ today: string }>()

const goals = computed(() => profile.value.targets ?? [])
const ahead = computed(() => upcoming(goals.value, props.today))
const over = computed(() => past(goals.value, props.today))
const suggestions = computed(() => suggested(goals.value, schedule.value, props.today))

/** What is being typed. Its id is a new one, or that of the goal being changed. */
const form = ref(stored())
// Android may close the app while it is being typed.
watch(form, (goal) => (goal ? localStorage.setItem('goalForm', JSON.stringify(goal)) : localStorage.removeItem('goalForm')), { deep: true, flush: 'sync' })
function stored(): Goal | undefined {
  try {
    const goal: unknown = JSON.parse(localStorage.getItem('goalForm') ?? 'null')
    return isGoal(goal) ? goal : undefined
  } catch {
    return undefined
  }
}
const isNew = computed(() => !goals.value.some(({ id }) => id === form.value?.id))
const box = ref<HTMLFormElement>()

async function open(goal: Goal) {
  form.value = { ...goal }
  await nextTick()
  box.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}
const save = (list: Goal[]) => void editProfile('targets', list)

function submit() {
  const { title, date, notes, ...rest } = form.value!
  if (!title.trim()) return
  save(withGoal(goals.value, { ...rest, title: title.trim(), ...(date && { date }), ...(notes?.trim() && { notes: notes.trim() }) }))
  form.value = undefined
}

function remove(goal: Goal) {
  if (!confirm(`Delete "${goal.title}"?`)) return
  save(goals.value.filter(({ id }) => id !== goal.id))
  form.value = undefined
}

function flag(name: 'isCompetition' | 'isMain' | 'isDone', isOn: boolean) {
  const { [name]: _, ...rest } = form.value!
  form.value = { ...rest, ...(isOn && { [name]: true }) }
}

const add = ({ session, date }: ProgramDay) => save(withGoal(goals.value, { id: newId(), title: session, isCompetition: true, date }))

function when({ date }: Goal): string {
  if (!date) return 'No date'
  const days = daysUntil(date, props.today)
  if (days < 0) return formatDate(date)
  return `${formatDate(date)}, ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}`
}
const newId = () => crypto.randomUUID()
const value = (event: Event) => (event.target as HTMLInputElement).value
</script>

<template>
  <div class="panel space-y-3">
    <h2 class="font-display text-xl">Goals</h2>
    <p v-if="ahead.length === 0 && !form" class="text-muted">A competition, or anything else to train for.</p>

    <ul v-if="ahead.length > 0" class="divide-y divide-line" aria-label="Goals ahead">
      <li v-for="goal in ahead" :key="goal.id">
        <button class="press w-full py-3 text-left" :aria-label="`Change ${goal.title}`" @click="open(goal)">
          <span class="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <span v-if="goal.isMain" class="rounded-full bg-ink px-3 text-page">Main goal</span>
            <span v-if="goal.isCompetition" class="rounded-full border-2 border-current px-3">Competition</span>
          </span>
          <span class="block font-display text-xl leading-tight">{{ goal.title }}</span>
          <span class="block text-sm">{{ when(goal) }}</span>
          <span v-if="goal.notes" class="log-text block text-sm text-muted">{{ goal.notes }}</span>
        </button>
      </li>
    </ul>

    <div v-for="day in form ? [] : suggestions" :key="day.date" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-line p-3">
      <p class="min-w-0 flex-[1_1_9rem]"><span class="font-semibold">{{ day.session }}</span><br />{{ formatDate(day.date) }}, from your program</p>
      <button class="button-quiet shrink-0" :aria-label="`Add ${day.session}`" @click="add(day)">Add</button>
    </div>

    <form v-if="form" ref="box" class="space-y-3 border-t border-line pt-4" @submit.prevent="submit">
      <h3 class="font-semibold">{{ isNew ? 'New goal' : 'Change goal' }}</h3>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-2" role="radiogroup" aria-label="Kind of goal">
        <label
          v-for="option in [{ is: true, label: 'Competition' }, { is: false, label: 'Other goal' }]"
          :key="option.label"
          class="choice day-choice press relative flex min-h-12 items-center justify-center rounded-2xl px-3 text-center font-semibold"
        >
          <input class="sr-only" type="radio" name="goal-kind" :checked="!!form.isCompetition === option.is" @change="flag('isCompetition', option.is)" />
          {{ option.label }}
        </label>
      </div>
      <label class="field-label">
        Name
        <input class="field" :value="form.title" autocomplete="off" autocapitalize="sentences" :placeholder="form.isCompetition ? 'ATHX, Hyrox, a 10 km race…' : 'Deadlift 200 kg, first muscle-up…'" @input="form.title = value($event)" />
      </label>
      <label class="field-label">
        Date{{ form.isCompetition ? '' : ', if it has one' }}
        <input class="field" type="date" :value="form.date ?? ''" @input="form.date = value($event)" />
      </label>
      <label class="field-label">
        Notes
        <textarea class="field field-sizing-content block resize-none py-3" rows="2" :value="form.notes ?? ''" :placeholder="form.isCompetition ? 'Events, targets, and later the result' : 'Where you are now, and why it matters'" @input="form.notes = value($event)" />
      </label>
      <label class="flex min-h-12 items-center gap-3 font-semibold"><input class="size-5 accent-ink" type="checkbox" :checked="form.isMain" @change="flag('isMain', !form.isMain)" />My main goal</label>
      <label v-if="!isNew" class="flex min-h-12 items-center gap-3 font-semibold"><input class="size-5 accent-ink" type="checkbox" :checked="form.isDone" @change="flag('isDone', !form.isDone)" />Done</label>
      <div class="flex flex-wrap gap-3">
        <button class="button flex-1" :disabled="!form.title.trim()">Save</button>
        <button type="button" class="button-quiet" @click="form = undefined">Cancel</button>
        <button v-if="!isNew" type="button" class="button-quiet" @click="remove(form)">Delete</button>
      </div>
    </form>
    <button v-else class="button-quiet w-full" @click="open({ id: newId(), title: '', isCompetition: true })">Add a goal</button>

    <details v-if="over.length > 0">
      <summary class="min-h-12 py-3 font-semibold">Past goals ({{ over.length }})</summary>
      <ul class="divide-y divide-line">
        <li v-for="goal in over" :key="goal.id">
          <button class="press w-full py-3 text-left" :aria-label="`Change ${goal.title}`" @click="open(goal)">
            <span class="block font-semibold">{{ goal.title }}</span>
            <span class="block text-sm text-muted">{{ [goal.isDone && 'Done', goal.date && when(goal)].filter(Boolean).join(', ') }}</span>
            <span v-if="goal.notes" class="log-text block text-sm">{{ goal.notes }}</span>
          </button>
        </li>
      </ul>
    </details>
  </div>
</template>
