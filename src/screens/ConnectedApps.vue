<script setup lang="ts">
import { ref } from 'vue'
import { preferred, SOURCES, stepsSource, type Source } from '../watch/sources'
import GarminSettings from './GarminSettings.vue'
import HealthSettings from './HealthSettings.vue'

// Both read while hidden, so keep this mounted.
defineEmits<{ logged: []; healthProblem: [text: string]; garminProblem: [text: string] }>()

const garmin = ref<InstanceType<typeof GarminSettings>>()
const hasHealth = ref(false)
const hasGarmin = ref(false)
// The choice does not move steps, so it is not followed.
const isStepsFromHealth = stepsSource() === 'health'
</script>

<template>
  <section class="panel space-y-4">
    <h2 class="font-display text-xl">Connected apps</h2>
    <HealthSettings @logged="$emit('logged')" @problem="$emit('healthProblem', $event)" @connected="hasHealth = $event" />
    <GarminSettings ref="garmin" class="border-t border-line pt-4" @logged="$emit('logged')" @problem="$emit('garminProblem', $event)" @connected="hasGarmin = $event" />
    <div v-if="hasHealth && hasGarmin" class="space-y-2 border-t border-line pt-4">
      <label class="flex items-center justify-between gap-3">
        <span class="font-semibold">Use data from</span>
        <select class="field mt-0 w-auto" :value="preferred" :disabled="garmin?.busy" @change="garmin?.choose(($event.target as HTMLSelectElement).value as Source)">
          <option v-for="(name, source) in SOURCES" :key="source" :value="source">{{ name }}</option>
        </select>
      </label>
      <p class="text-sm text-muted">
        For workouts, sleep and HRV, weight, calories and more. For workouts and sleep, the other one fills in what is missing. Blood pressure only comes from Health Connect. What is in your log
        already stays.
      </p>
      <p v-if="isStepsFromHealth" class="text-sm text-muted">Steps still come from Health Connect, which counts your phone too.</p>
    </div>
  </section>
</template>
