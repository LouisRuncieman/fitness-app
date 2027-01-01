<script setup lang="ts">
import healthConnect from '../assets/health-connect.png'
import { formatFeel } from '../log/exercise'
import type { LogEntry } from '../log/log'
import settings from '../settings.json'
import { counts, isLoggedByWatch } from '../watch/activity'
import { summaryStats, summaryTitle } from '../watch/workout'
import GarminMark from './GarminMark.vue'

/** The whole workout at a glance, from the watch or typed in. The exercises in it are listed elsewhere. */
defineProps<{
  entries: LogEntry[]
  disabled: boolean
  /** Something is open for editing, here or elsewhere. */
  editing: boolean
  /** The entry the editor slot belongs to, or "new". */
  editorFor?: string
}>()
const emit = defineEmits<{ add: []; edit: [entry: LogEntry]; remove: [entry: LogEntry] }>()
/** Its note is in the log, unless there is an RPE from an older version to change here. */
const isNotedInLog = (entry: LogEntry) => isLoggedByWatch(entry) && !entry.exercise?.rpe
const feelOf = (entry: LogEntry) => entry.exercise && formatFeel(isLoggedByWatch(entry) ? { ...entry.exercise, notes: '' } : entry.exercise)
const watchName = settings.watch.name
</script>

<template>
  <section v-if="entries.length > 0" class="panel space-y-5" aria-label="Workout summary">
    <div v-for="entry in entries" :key="entry.id">
      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 class="font-display text-xl">{{ summaryTitle(entry, counts) }}</h2>
        <!-- Health Connect is only read for what Garmin's app wrote there, so both came from Garmin. -->
        <p class="text-sm">
          <template v-if="!entry.watch">Added by hand</template>
          <template v-else><GarminMark /><span v-if="entry.watch.source !== 'garmin'" class="ml-2 inline-flex items-center gap-1.5 align-middle">via <img class="brand-icon" :src="healthConnect" alt="" />Health Connect</span></template>
        </p>
      </div>
      <dl class="mt-3 flex flex-wrap gap-x-6 gap-y-3">
        <div v-for="{ label, value, unit } in summaryStats(entry)" :key="label" class="flex flex-col-reverse">
          <dt class="text-sm">{{ label }}</dt>
          <dd class="font-display text-xl leading-none">{{ value }}<span v-if="unit" class="ml-1 text-sm">{{ unit }}</span></dd>
        </div>
      </dl>
      <p v-if="feelOf(entry)" class="log-text mt-3">{{ feelOf(entry) }}</p>
      <slot v-if="editorFor === entry.id" name="editor" />
      <div v-if="!editing" class="mt-1 flex gap-4 text-sm">
        <button v-if="!isNotedInLog(entry)" class="press min-h-12 pr-2 font-semibold" :disabled="disabled" :aria-label="`Edit ${entry.raw_text}`" @click="emit('edit', entry)">Edit</button>
        <button class="press min-h-12 pr-2" :disabled="disabled" :aria-label="`Delete ${entry.raw_text}`" @click="emit('remove', entry)">Delete</button>
      </div>
    </div>
  </section>
  <section v-else class="rounded-[1.75rem] border-2 border-ink p-5" :class="editorFor === 'new' ? 'bg-card' : 'border-dashed'" aria-label="Workout summary">
    <h2 class="font-display text-xl">{{ editorFor === 'new' ? 'Add workout' : 'No workout yet' }}</h2>
    <p v-if="editorFor !== 'new'" class="mt-1">It appears here once {{ watchName }} has it. No watch? Add the time yourself.</p>
    <slot v-if="editorFor === 'new'" name="editor" />
    <button v-if="!editing" class="button-quiet mt-3 px-5" :disabled="disabled" @click="emit('add')">Add by hand</button>
  </section>
</template>
