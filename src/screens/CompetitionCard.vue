<script setup lang="ts">
import { computed } from 'vue'
import { planFor, typesFor } from '../profile/competitions'
import { daysUntil, type Goal } from '../profile/goals'
import { formatDate, typeName } from '../program/program'
import GoldStars from './GoldStars.vue'
import LineIcon from './LineIcon.vue'
import MixPattern from './MixPattern.vue'
import TypePattern from './TypePattern.vue'

/** A competition at a glance: on Home, in the list and at the top of its own page. */
const props = defineProps<{ goal: Goal; today: string; /** Above its name. */ label?: string; opens?: boolean }>()
const emit = defineEmits<{ open: [] }>()

const types = computed(() => typesFor(props.goal, planFor(props.goal)))
const days = computed(() => (props.goal.date ? daysUntil(props.goal.date, props.today) : undefined))
const when = computed(() => {
  const { date } = props.goal
  if (!date) return 'No date yet'
  // The days to go already say which year it is, unless they are many.
  const isNear = days.value! >= 0 && days.value! < 300
  return isNear ? formatDate(date) : `${formatDate(date)} ${date.slice(0, 4)}`
})
</script>

<template>
  <component :is="opens ? 'button' : 'div'" class="poster is-gold relative block w-full overflow-hidden rounded-[1.75rem] px-5 py-4 text-left" :class="[`type-${types[0]}`, { press: opens }]" @click="opens && emit('open')">
    <MixPattern v-if="types.length > 1" :types="types" />
    <TypePattern v-else :type="types[0]!" />
    <GoldStars />
    <span v-if="label" class="home-label relative"><LineIcon name="goal" />{{ label }}</span>
    <span class="relative flex items-end justify-between gap-4" :class="label ? 'mt-3' : 'mt-8'">
      <span class="min-w-0">
        <component :is="opens ? 'span' : 'h1'" class="block font-display text-2xl leading-tight">{{ goal.title }}</component>
        <span class="block text-sm font-semibold">{{ when }}</span>
      </span>
      <span v-if="days !== undefined && days >= 0" class="shrink-0 text-center">
        <span class="block font-display leading-none" :class="days === 0 ? 'text-xl' : 'text-3xl'">{{ days === 0 ? 'Today' : days }}</span>
        <span v-if="days > 0" class="text-sm font-semibold">{{ days === 1 ? 'day' : 'days' }} to go</span>
      </span>
    </span>
    <span v-if="!label" class="relative mt-3 flex flex-wrap items-center gap-x-3.5 text-sm font-semibold"><span v-for="type in types" :key="type" class="flex items-center gap-1.5"><LineIcon :name="type" /><span class="first-letter:uppercase">{{ typeName(type) }}</span></span></span>
  </component>
</template>
