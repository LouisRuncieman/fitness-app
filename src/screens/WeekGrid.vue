<script setup lang="ts">
import { computed } from 'vue'
import type { DayRow } from '../program/days'
import { addDays, axisDate } from '../program/program'
import { weekOf } from '../progress/days'
import DayTile from './DayTile.vue'

/** Days in weeks from Monday to Sunday. A day of a week that is not among them leaves its place empty. */
const props = defineProps<{ days: DayRow[]; today: string; /** Only the squares: the page says what they are. */ plain?: boolean }>()
const emit = defineEmits<{ open: [date: string]; competition: [id: string] }>()

const weeks = computed(() => {
  const byDate = new Map(props.days.map((day) => [day.date, day]))
  return [...new Set(props.days.map(({ date }) => weekOf(date)))].map((monday) => ({
    monday,
    places: Array.from({ length: 7 }, (_, index) => {
      const date = addDays(monday, index)
      return { date, day: byDate.get(date) }
    }),
  }))
})
</script>

<template>
  <div :class="plain ? 'space-y-1' : 'space-y-3'">
    <div v-if="!plain" class="grid grid-cols-7 gap-1 text-center text-xs font-bold text-muted" aria-hidden="true">
      <span v-for="(letter, index) in 'MTWTFSS'" :key="index">{{ letter }}</span>
    </div>
    <div v-for="week in weeks" :key="week.monday">
      <h3 v-if="!plain" class="mb-1 text-sm font-semibold text-muted">Week of {{ axisDate(week.monday, today) }}</h3>
      <ol class="grid grid-cols-7 gap-1">
        <template v-for="place in week.places" :key="place.date">
          <DayTile v-if="place.day" :day="place.day" :today="today" @open="emit('open', $event)" @competition="emit('competition', $event)" />
          <li v-else class="rounded-2xl bg-line opacity-40" aria-hidden="true"></li>
        </template>
      </ol>
    </div>
  </div>
</template>
