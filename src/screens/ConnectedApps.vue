<script setup lang="ts">
import { computed, ref } from 'vue'
import { KINDS, lead, SOURCES, sources, type Kind, type Source } from '../watch/sources'
import GarminSettings from './GarminSettings.vue'
import HealthSettings from './HealthSettings.vue'

// Both read while hidden, so keep this mounted.
defineEmits<{ logged: []; healthProblem: [text: string]; garminProblem: [text: string] }>()

const garmin = ref<InstanceType<typeof GarminSettings>>()
const health = ref<InstanceType<typeof HealthSettings>>()
const hasHealth = ref(false)
const hasGarmin = ref(false)

/** The app that was connected second, until the screen is left. */
const leads = ref<Source>()
function added(source: Source, kinds?: Kind[]) {
  if (!(source === 'garmin' ? hasHealth.value : hasGarmin.value)) return
  lead(source, kinds)
  leads.value = source
  if (source === 'health') void health.value?.run()
}

const connected = computed(() => (['garmin', 'health'] as const).filter((source) => (source === 'garmin' ? hasGarmin.value : hasHealth.value)))
/** What only one of them has. */
const ONLY: [what: string, source: Source][] = [
  ['Blood pressure', 'health'],
  ['Body Battery, stress, sleep score, VO2 max, training load', 'garmin'],
]
function catchUp() {
  if (sources.value.workouts === 'garmin') void garmin.value?.catchUp()
}
async function choose(kind: Kind, event: Event) {
  const source = (event.target as HTMLSelectElement).value as Source
  await garmin.value?.choose(kind, source)
  if (source === 'health') await health.value?.run()
}
</script>

<template>
  <section class="panel space-y-4">
    <h2 class="font-display text-xl">Connected apps</h2>
    <HealthSettings ref="health" @logged="$emit('logged')" @workouts="catchUp" @problem="$emit('healthProblem', $event)" @connected="hasHealth = $event" @added="added('health', $event)" />
    <GarminSettings ref="garmin" class="border-t border-line pt-4" @logged="$emit('logged')" @problem="$emit('garminProblem', $event)" @connected="hasGarmin = $event" @added="added('garmin')" />
    <div v-if="connected.length > 0" class="space-y-2 border-t border-line pt-4">
      <h3 class="font-semibold">Where your data comes from</h3>
      <p v-if="leads && connected.length > 1" class="text-sm" role="status">{{ SOURCES[leads] }} has taken over everything it has. Change any of it here.</p>
      <ul class="divide-y divide-line">
        <li v-for="(label, kind) in KINDS" :key="kind" class="flex min-h-12 items-center justify-between gap-3 py-1">
          <span class="min-w-0">{{ label }}</span>
          <select v-if="connected.length > 1" class="field mt-0 w-auto shrink-0" :aria-label="label" :value="sources[kind]" :disabled="garmin?.busy" @change="choose(kind, $event)">
            <option v-for="source in connected" :key="source" :value="source">{{ SOURCES[source] }}</option>
          </select>
          <span v-else class="shrink-0 text-sm text-muted">{{ SOURCES[connected[0]!] }}</span>
        </li>
        <template v-for="[what, source] in ONLY" :key="what">
          <li v-if="connected.includes(source)" class="flex min-h-12 items-center justify-between gap-3 py-1">
            <span class="min-w-0">{{ what }}</span>
            <span class="shrink-0 text-sm text-muted">{{ SOURCES[source] }}</span>
          </li>
        </template>
      </ul>
      <p class="text-sm text-muted">What is in your log already stays.</p>
    </div>
  </section>
</template>
