<script setup lang="ts">
import { computed } from 'vue'
import { program } from '../program/bundled'
import { lookUp } from '../program/program'
import settings from '../settings.json'

const props = defineProps<{ date: string }>()

const result = computed(() => lookUp(program, props.date))

const formatDate = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
</script>

<template>
  <section>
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
      <p v-else>The program has nothing for today.</p>
      <h2>Minimum</h2>
      <p>Train for at least {{ settings.minimumMinutes }} minutes, and make it hard.</p>
    </template>
  </section>
</template>
