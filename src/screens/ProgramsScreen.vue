<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { loaded, loadProfile, profile } from '../profile/profile'
import { programs, schedule } from '../program/current'
import { addDays, axisDate, formatDate, type TrainingType } from '../program/program'
import { weekOf } from '../progress/days'
import type { View } from '../navigation'

/** Every program followed, newest first, each with the weeks that were its own. */
const props = defineProps<{ today: string }>()
const emit = defineEmits<{ open: [first: string]; show: [view: View] }>()
onMounted(loadProfile)

const plans = computed(() => new Map(schedule.value.map((plan) => [plan.date, plan])))
const cards = computed(() =>
  [...programs()].reverse().map(({ first, last, title, name }) => {
    const weeks: { monday: string; days: { date: string; type?: TrainingType; isIn: boolean }[] }[] = []
    for (let monday = weekOf(first); monday <= last; monday = addDays(monday, 7)) {
      const days = Array.from({ length: 7 }, (_, index) => {
        const date = addDays(monday, index)
        const isIn = date >= first && date <= last
        return { date, isIn, type: isIn ? plans.value.get(date)?.type : undefined }
      })
      weeks.push({ monday, days })
    }
    const state = first > props.today ? 'Next' : last >= props.today ? 'Now' : ''
    return { first, last, name: title || name || 'Program', weeks, state }
  }),
)
const hasNext = computed(() => cards.value.some(({ state }) => state === 'Next'))
const needsBasics = computed(() => loaded.value && !profile.value.sessions?.length)
</script>

<template>
  <section class="space-y-3">
    <h1 class="sr-only">All programs</h1>
    <!-- Dotted: a place for what is not there yet. -->
    <button v-if="!hasNext" class="add-card press block w-full text-left" @click="emit('show', 'program')">
      <span class="block font-display text-lg">Add your next program ›</span>
      <span class="block text-sm text-muted">Nothing follows the one you have.</span>
    </button>
    <button v-if="needsBasics" class="add-card press block w-full text-left" @click="emit('show', 'basics')">
      <span class="block font-display text-lg">Create your basic sessions ›</span>
      <span class="block text-sm text-muted">For days with no program.</span>
    </button>
    <button v-for="card in cards" :key="card.first" class="program-card panel press block w-full text-left" @click="emit('open', card.first)">
      <span class="flex items-start justify-between gap-2">
        <span class="min-w-0 font-display text-xl wrap-anywhere">{{ card.name }}</span>
        <span v-if="card.state" class="shrink-0 rounded-full bg-ink px-3 py-0.5 text-sm font-semibold text-page">{{ card.state }}</span>
      </span>
      <span class="block text-sm text-muted">{{ formatDate(card.first, today) }} to {{ formatDate(card.last, today) }}, {{ card.weeks.length }} {{ card.weeks.length === 1 ? 'week' : 'weeks' }}</span>
      <span class="mt-3 block space-y-1" aria-hidden="true">
        <span v-for="week in card.weeks" :key="week.monday" class="grid grid-cols-[3.75rem_repeat(7,minmax(0,1fr))] items-center gap-1">
          <span class="text-xs text-muted">{{ axisDate(week.monday, today).replace(/ \d{4}$/, '') }}</span>
          <span v-for="day in week.days" :key="day.date" class="grid h-7 place-items-center rounded-lg text-xs font-semibold" :class="[day.type ? `type-${day.type}` : day.isIn ? 'bg-page' : 'opacity-0', { 'outline-2 outline-ink': day.date === today }]">
            {{ Number(day.date.slice(8)) }}
          </span>
        </span>
      </span>
    </button>
    <button v-if="hasNext" class="button-quiet w-full" @click="emit('show', 'program')">Add a new program</button>
  </section>
</template>
