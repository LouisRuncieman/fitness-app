<script setup lang="ts">
import { computed } from 'vue'
import { program } from '../program/bundled'
import { addDays, formatDate, lookUp } from '../program/program'
import settings from '../settings.json'

const props = defineProps<{ date: string; today: string }>()

const result = computed(() => lookUp(program, props.date))

// Makes it hard to mistake another day's session for today's.
const otherDay = computed(() => {
  if (props.date === props.today) return ''
  if (props.date === addDays(props.today, 1)) return 'Tomorrow'
  if (props.date === addDays(props.today, -1)) return 'Yesterday'
  return 'Not today'
})
</script>

<template>
  <section>
    <p v-if="otherDay" class="other-day">{{ otherDay }}</p>
    <p class="date">{{ formatDate(date) }}</p>

    <template v-if="result.kind === 'session'">
      <h1>{{ result.day.session }}</h1>
      <h2>Goal</h2>
      <p class="sentence">{{ result.day.goal }}</p>
      <h2>Minimum</h2>
      <p class="sentence">{{ result.day.minimum }}</p>
    </template>

    <template v-else>
      <h1>No session planned</h1>
      <p v-if="result.kind === 'before'">The program starts on {{ formatDate(result.firstDay.date) }}.</p>
      <p v-else-if="result.kind === 'after'">The program finished on {{ formatDate(result.lastDay.date) }}.</p>
      <p v-else>The program has nothing for this day.</p>
      <h2>Minimum</h2>
      <p>Train for at least {{ settings.minimumMinutes }} minutes, and make it hard.</p>
    </template>
  </section>
</template>
