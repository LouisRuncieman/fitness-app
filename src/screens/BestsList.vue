<script setup lang="ts">
import { computed, ref } from 'vue'
import type { LogEntry } from '../log/log'
import { liftBests, runBest, RUN_BESTS, type LiftBest } from '../profile/bests'
import { editProfile, parseKg, profile, type ProfileField } from '../profile/profile'
import { formatDate } from '../program/program'
import { runDaysIn } from '../progress/runs'
import { schedule } from '../program/current'
import { formatDuration } from '../watch/workout'

/** All-time bests: filled in from the log, and the owner's own figure stands until it is beaten. */
const props = defineProps<{ entries: LogEntry[]; today: string }>()

const emit = defineEmits<{ open: [date: string] }>()

const lifts = computed(() => liftBests(props.entries, profile.value))
const runs = computed(() => RUN_BESTS.map((run) => ({ ...run, best: runBest(props.entries, runDaysIn(schedule.value), profile.value, run) })))

const typedAt = (field: ProfileField) =>
  void editProfile('bestsAt', { ...profile.value.bestsAt, [field]: new Date().toISOString() })
const valueOf = (event: Event) => (event.target as HTMLInputElement).value

function setLift({ key, field }: LiftBest, event: Event) {
  if (!field) return void editProfile('bests', { ...profile.value.bests, [key]: { kg: valueOf(event), at: new Date().toISOString() } })
  void editProfile(field, valueOf(event))
  typedAt(field)
}
function setRun(field: ProfileField, event: Event) {
  void editProfile(field, valueOf(event))
  typedAt(field)
}
/** The box being typed in keeps what is in it, or the log would fill it in again under the finger. */
const draft = ref<{ id: string; text: string }>()
const shown = (id: string, text: string | number) => (draft.value?.id === id ? draft.value.text : text)
const hold = (id: string, event: Event) => (draft.value = { id, text: valueOf(event) })

/** Old bests are common, so another year is named. */
const dateOf = (date: string) => `${formatDate(date)}${date.slice(0, 4) === props.today.slice(0, 4) ? '' : ` ${date.slice(0, 4)}`}`
const hint = (typed: string) => (typed.trim() && !parseKg(typed) ? 'Use a number, such as 42.5' : '')
</script>

<template>
  <div class="panel space-y-4">
    <fieldset>
      <legend class="mb-2 font-display text-xl">Best lifts (kg)</legend>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-3">
        <div v-for="lift in lifts" :key="lift.key" class="min-w-0">
          <label class="mb-1 block wrap-anywhere" :for="lift.field ? `profile-${lift.field}` : `best-${lift.key}`">{{ lift.name }}</label>
          <!-- What stands, which may be newer than what was typed. -->
          <input :id="lift.field ? `profile-${lift.field}` : `best-${lift.key}`" class="min-h-12 w-full rounded-2xl bg-page px-4 placeholder:text-muted" inputmode="decimal" autocomplete="off" placeholder="kg" :value="shown(lift.key, lift.best?.date ? lift.best.value : lift.typed)" @focus="hold(lift.key, $event)" @input="hold(lift.key, $event), setLift(lift, $event)" @blur="draft = undefined" />
          <p v-if="hint(lift.typed)" class="mt-1 text-sm">{{ hint(lift.typed) }}</p>
          <button v-else-if="lift.best?.date" type="button" class="press min-h-11 text-left text-sm underline" :aria-label="`Open the day of your best ${lift.name}`" @click="emit('open', lift.best.date)">{{ dateOf(lift.best.date) }}</button>
          <p v-else-if="lift.best" class="mt-1 text-sm text-muted">Typed by you</p>
        </div>
      </div>
    </fieldset>
    <fieldset>
      <legend class="mb-2 font-display text-xl">Best run times</legend>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-3">
        <div v-for="{ field, label, best } in runs" :key="field" class="min-w-0">
          <label class="mb-1 block" :for="`profile-${field}`">{{ label }}</label>
          <input :id="`profile-${field}`" class="min-h-12 w-full rounded-2xl bg-page px-4 placeholder:text-muted" autocomplete="off" placeholder="mm:ss" :value="shown(field, best?.date ? formatDuration(best.value) : profile[field])" @focus="hold(field, $event)" @input="hold(field, $event), setRun(field, $event)" @blur="draft = undefined" />
          <button v-if="best?.date" type="button" class="press min-h-11 text-left text-sm underline" :aria-label="`Open the day of your best ${label}`" @click="emit('open', best.date)">{{ dateOf(best.date) }}</button>
          <p v-else-if="best" class="mt-1 text-sm text-muted">Typed by you</p>
        </div>
      </div>
    </fieldset>
    <p class="text-sm text-muted">Filled in from your log. Type over one and yours stays until you beat it. Empty it to go back to the log.</p>
  </div>
</template>
