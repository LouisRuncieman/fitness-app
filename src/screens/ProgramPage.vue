<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { describe } from '../describe'
import { programProgress } from '../log/history'
import { log } from '../log/current'
import { describeProgram, programs, schedule } from '../program/current'
import { listDays } from '../program/days'
import { formatDate, typeName, type TrainingType } from '../program/program'
import settings from '../settings.json'
import { dayProgress } from '../watch/workout'
import LineIcon from './LineIcon.vue'
import { useSaveOnLeave } from './useSaveOnLeave'
import WeekGrid from './WeekGrid.vue'

/** One program as a whole: how it went, what was written about it, and its weeks. */
const props = defineProps<{ first: string; today: string }>()
const emit = defineEmits<{ open: [date: string]; competition: [id: string] }>()

const program = computed(() => programs().find(({ first }) => first === props.first))
const days = computed(() => {
  const span = program.value
  if (!span) return []
  const entries = (log.value?.entries ?? []).filter(({ date }) => date >= span.first && date <= span.last)
  return listDays(
    schedule.value.filter(({ date }) => date >= span.first && date <= span.last),
    entries,
    span.first,
  )
})
const planned = computed(() => days.value.filter(({ plan }) => plan))
const done = computed(
  () => planned.value.filter(({ date, plan, entries }) => date <= props.today && (dayProgress(entries, settings.minimumMinutes).done === 1 || programProgress(plan!, entries).done)).length,
)
/** Today counts once it is done, as it is not missed until it is over. */
const soFar = computed(() => planned.value.filter(({ date }) => date < props.today).length)
const kinds = computed(() => {
  const count = new Map<string, { type: TrainingType; sessions: number }>()
  for (const { plan } of planned.value) {
    const name = typeName(plan!.type)
    count.set(name, { type: plan!.type, sessions: (count.get(name)?.sessions ?? 0) + 1 })
  }
  return [...count].sort((a, b) => b[1].sessions - a[1].sessions)
})

const title = ref('')
const notes = ref('')
const error = ref('')
watch(
  () => program.value?.first,
  () => {
    title.value = program.value?.title ?? program.value?.name ?? ''
    notes.value = program.value?.notes ?? ''
  },
  { immediate: true },
)
function save() {
  const span = program.value
  if (!span) return
  const typed = { title: title.value.trim() === (span.name ?? '') ? '' : title.value.trim(), notes: notes.value.trim() }
  if (typed.title === (span.title ?? '') && typed.notes === (span.notes ?? '')) return
  describeProgram(span.first, typed).catch((cause) => (error.value = `Not saved. ${describe(cause)}`))
}
useSaveOnLeave(save)
</script>

<template>
  <section v-if="program" class="space-y-3">
    <h1 class="sr-only">{{ title || 'Program' }}</h1>
    <div class="panel space-y-3">
      <label class="field-label">Name<input class="field" type="text" autocomplete="off" placeholder="Program" :value="title" @input="title = ($event.target as HTMLInputElement).value" @change="save" /></label>
      <p class="text-sm text-muted">{{ formatDate(program.first, today) }} to {{ formatDate(program.last, today) }}</p>
      <p v-if="program.first <= today"><span class="font-display text-2xl">{{ done }}</span> of {{ Math.max(soFar, done) }} sessions done<template v-if="program.last >= today">, {{ planned.length }} in all</template></p>
      <p v-else>{{ planned.length }} sessions</p>
      <ul class="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold" aria-label="Sessions by type">
        <li v-for="[name, { type, sessions }] in kinds" :key="name" class="flex items-center gap-1.5"><LineIcon :name="type" />{{ sessions }} {{ name }}</li>
      </ul>
      <label class="field-label">Notes<textarea class="field field-sizing-content resize-none py-3" rows="3" placeholder="What went well, what to change next time" :value="notes" @input="notes = ($event.target as HTMLTextAreaElement).value" @change="save" /></label>
      <p v-if="error" role="alert">{{ error }}</p>
    </div>
    <WeekGrid :days="days" :today="today" @open="emit('open', $event)" @competition="emit('competition', $event)" />
  </section>
  <p v-else class="panel">This program is no longer there.</p>
</template>
