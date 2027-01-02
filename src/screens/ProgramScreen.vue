<script setup lang="ts">
import { computed, ref } from 'vue'
import { describe } from '../describe'
import { loaded, profile } from '../profile/profile'
import { log } from '../log/current'
import settings from '../settings.json'
import { isDayDone } from '../watch/workout'
import { changeProgram, dayPlans, previous, program, programError, schedule, shownName, source, wholeProgram, type Source } from '../program/current'
import { previewProgram, type Preview } from '../program/import'
import { programCsv } from '../program/pack'
import { formatDate } from '../program/program'
import { shareFile } from '../share'
import ProgramPack from './ProgramPack.vue'
import { useAction } from './useAction'

const props = defineProps<{ today: string }>()
const emit = defineEmits<{ profile: [] }>()

/** Nothing about you yet, so a program could not be made to fit. */
const isProfileEmpty = computed(() => loaded.value && !profile.value.targets?.length && Object.values(profile.value).every((value) => typeof value !== 'string' || !value.trim()))

const SHOWN = 14
const pasted = ref('')
const preview = ref<Preview>()
const { busy, message, error, run } = useAction()

const upcoming = computed(() => program.value.filter(({ date }) => date >= props.today))
/** A day that is done, or changed by hand, keeps its plan. */
const isEdited = computed(() => !!dayPlans.value.get(props.today)?.edited)
/** Days to come that were changed by hand, which an import does not touch either. */
const keptLater = computed(() => [...dayPlans.value].filter(([date, { edited }]) => date > props.today && edited).map(([date]) => date))
const todayIsKept = computed(() => isEdited.value || isDayDone(log.value?.entries ?? [], props.today, settings.minimumMinutes))
const counts = computed(() => {
  const changes = preview.value?.changes ?? []
  const count = (number: number, what: string) => (number === 0 ? [] : [`${number} ${what}`])
  return [
    ...count(changes.filter(({ before, after }) => before && after).length, 'changed'),
    ...count(changes.filter(({ before }) => !before).length, 'added'),
    ...count(changes.filter(({ after }) => !after).length, 'removed'),
  ].join(', ')
})

function check(name: string, text: string, kept?: Source['kept']) {
  message.value = ''
  error.value = ''
  preview.value = undefined
  try {
    const found = previewProgram(name, text, schedule.value, props.today, todayIsKept.value, kept)
    preview.value = { ...found, changes: found.changes.filter(({ date }) => !keptLater.value.includes(date)) }
  } catch (cause) {
    error.value = `This program cannot be used. ${describe(cause)}`
  }
}

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    check(file.name, await file.text())
  } catch (cause) {
    error.value = `The file could not be read. ${describe(cause)}`
  }
  // So the same file can be chosen again after it has been corrected.
  input.value = ''
}

const use = (next: Source, done: string) =>
  run(async () => {
    await changeProgram(next)
    preview.value = undefined
    pasted.value = ''
    message.value = done
  }, 'The program was not changed.')

const undo = () => check(previous.value!.name, previous.value!.csv, previous.value!.kept ?? [])

async function share() {
  error.value = ''
  try {
    const csv = programCsv(wholeProgram())
    await shareFile(`program-${props.today}.csv`, csv, 'Export program')
  } catch (cause) {
    error.value = `The program could not be exported. ${describe(cause)}`
  }
}

</script>

<template>
  <section class="space-y-3">
    <h1 class="sr-only">New program</h1>
    <p v-if="programError" class="panel border-2 border-accent" role="alert">The program could not be read. Your log is safe. {{ programError }} The days since you last opened the app will have no plan.</p>

    <div v-if="!preview && !programError" class="panel space-y-3">
      <h2 class="font-display text-xl wrap-anywhere">{{ shownName(source) }}</h2>
      <p v-if="upcoming.length > 0">
        {{ upcoming.length }} {{ upcoming.length === 1 ? 'session' : 'sessions' }} left, until {{ formatDate(upcoming.at(-1)!.date) }}.
      </p>
      <p v-else>No sessions left. Import the next program below.</p>
      <div class="flex flex-wrap gap-3">
        <button class="button-quiet whitespace-normal" @click="share">Export program</button>
        <button v-if="previous" class="button-quiet whitespace-normal" :disabled="busy" @click="undo">Go back to the last one</button>
      </div>
    </div>

    <p v-if="message" class="panel" role="status">{{ message }}</p>
    <p v-if="error" class="panel border-2 border-accent" role="alert">{{ error }}</p>

    <div v-if="preview" class="panel space-y-3">
      <h2 class="font-display text-xl wrap-anywhere">{{ shownName(preview.source, 'The first program') }}</h2>
      <p v-if="preview.changes.length === 0">This is the same as what you have now. Nothing would change.</p>
      <template v-else>
        <p>{{ counts }}. Your log stays as it is.</p>
        <p v-if="preview.source.kept && preview.source.csv !== previous?.csv" class="text-sm text-muted">The {{ preview.source.kept.length === 1 ? 'day' : `${preview.source.kept.length} days` }} before it starts stay as they are.</p>
        <p v-if="todayIsKept" class="text-sm text-muted">Today keeps its plan, because {{ isEdited ? 'you changed it yourself' : 'it is already done' }}.</p>
        <p v-if="keptLater.length > 0" class="text-sm text-muted">What you changed yourself stays as well: {{ keptLater.map((date) => formatDate(date)).join(', ') }}.</p>
        <ul class="divide-y divide-line" aria-label="Changes">
          <li v-for="{ date, before, after } in preview.changes.slice(0, SHOWN)" :key="date" class="py-2">
            <p class="text-sm font-semibold">{{ formatDate(date) }}</p>
            <p v-if="!after" class="text-muted">{{ before!.session }} is removed</p>
            <p v-else-if="before && before.session !== after.session">{{ after.session }} <span class="text-muted">instead of {{ before.session }}</span></p>
            <p v-else>{{ after.session }}<span v-if="before" class="text-muted">, with new details</span></p>
          </li>
        </ul>
        <p v-if="preview.changes.length > SHOWN" class="text-muted">And {{ preview.changes.length - SHOWN }} more.</p>
      </template>
      <div class="flex flex-wrap gap-3">
        <button v-if="preview.changes.length > 0" class="button flex-[1_1_10rem] whitespace-normal" :disabled="busy" @click="use(preview.source, 'Done. Your days and notifications now follow this program.')">Use this program</button>
        <button class="button-quiet whitespace-normal" :disabled="busy" @click="preview = undefined">Cancel</button>
      </div>
    </div>

    <template v-else>
    <div v-if="isProfileEmpty" class="panel space-y-3 border-2 border-accent">
      <p>Your profile is empty. Fill it in first, so the program fits you.</p>
      <button class="button" @click="emit('profile')">Fill in About you</button>
    </div>
    <ProgramPack :today="today" />
    <div class="panel space-y-3">
      <h2 class="font-display text-xl">Import a program</h2>
      <p>You see what changes before anything is replaced. Days in your log are never changed.</p>
      <label class="button-quiet press whitespace-normal flex w-full cursor-pointer items-center justify-center text-center">
        Choose a CSV file
        <!-- Any type, because Android does not always know a CSV file as one. -->
        <input class="sr-only" type="file" @change="onFile" />
      </label>
      <label class="field-label">
        Or paste it here
        <textarea class="field max-h-60 resize-none py-3" rows="3" autocapitalize="off" spellcheck="false" :value="pasted" @input="pasted = ($event.target as HTMLTextAreaElement).value" />
      </label>
      <button class="button w-full" :disabled="pasted.trim() === ''" @click="check(`Pasted on ${formatDate(today)}`, pasted)">Check it</button>
    </div>
    </template>
  </section>
</template>
