<script setup lang="ts">
import { computed, ref } from 'vue'
import { log, refreshLog } from '../log/current'
import { isOld, oldLogRequest, readOldLog } from '../log/oldLogs'
import { changeChosen, deleteChosen, readLog } from '../log/storage'
import { formatDate } from '../program/program'
import { useAction } from './useAction'

/** Workouts from before the app, put in order by the user's own AI app. */
const props = defineProps<{ today: string }>()
const { busy, message, error, run } = useAction()

const text = ref('')
const found = ref<ReturnType<typeof readOldLog>>()
/** The days of which the date was wrong. */
const wrong = ref<string[]>([])
const added = computed(() => log.value?.entries.filter(isOld).length ?? 0)
const SHOWN = 8

const many = (count: number, word: string, more = `${word}s`) => `${count} ${count === 1 ? word : more}`
const dateOf = (date: string) => `${formatDate(date)} ${date.slice(0, 4)}`
const days = computed(() => [...new Set(found.value?.entries.map(({ date }) => date))].sort())

const copy = (what: string, then: string) =>
  run(async () => {
    await navigator.clipboard.writeText(what)
    message.value = then
  }, 'That did not work.')

const check = () =>
  run(async () => {
    found.value = readOldLog(text.value, await readLog(), props.today)
  }, 'The table could not be read.')

function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  void run(async () => {
    text.value = await file.text()
    found.value = readOldLog(text.value, await readLog(), props.today)
  }, 'The table could not be read.')
  // So the same file can be chosen again.
  input.value = ''
}

const add = () =>
  run(async () => {
    // Looked at again, in case something was logged since.
    const { entries, gone } = await changeChosen((contents) => {
      const read = readOldLog(text.value, contents, props.today)
      return { ...read, gone: [...read.gone, ...read.moved.flatMap(({ date, ids }) => (wrong.value.includes(date) ? ids : []))] }
    })
    await refreshLog()
    cancel()
    message.value = `Added ${many(entries.length, 'exercise')}.${gone.length > 0 ? ` Took out ${gone.length} from before.` : ''}`
  }, 'Nothing was added.')

const remove = () =>
  run(async () => {
    if (!confirm(`Take out all ${many(added.value, 'old exercise')}? Changes you made to them go too. What you logged in the app yourself stays.`)) return
    const count = await deleteChosen(isOld)
    await refreshLog()
    message.value = `Took out ${many(count, 'exercise')}.`
  }, 'Nothing was taken out.')

function cancel() {
  found.value = undefined
  wrong.value = []
  text.value = ''
}
</script>

<template>
  <section class="panel space-y-3">
    <h2 class="font-display text-xl">Old workouts</h2>
    <template v-if="found">
      <template v-if="found.problems.length > 0">
        <p role="alert">{{ many(found.problems.length, 'thing') }} to put right first. Nothing was added.</p>
        <ul class="list-disc space-y-1 pl-5 text-sm wrap-anywhere">
          <li v-for="problem in found.problems.slice(0, SHOWN)" :key="problem">{{ problem }}</li>
        </ul>
        <p v-if="found.problems.length > SHOWN" class="text-sm text-muted">And {{ found.problems.length - SHOWN }} more.</p>
      </template>
      <template v-else>
        <p v-if="days.length > 0">{{ many(found.entries.length, 'exercise') }} on {{ many(days.length, 'day') }}, from {{ dateOf(days[0]!) }} to {{ dateOf(days.at(-1)!) }}.</p>
        <p v-else-if="found.gone.length === 0">There is nothing new in this.</p>
        <p v-if="found.changed.length > 0" class="text-sm">Added before, and different now: {{ found.changed.map(dateOf).join(', ') }}. The table's version replaces what was there{{ found.gone.length > 0 ? `, and ${many(found.gone.length, 'exercise')} ${found.gone.length === 1 ? 'goes' : 'go'}` : '' }}.</p>
        <p v-if="found.known > 0" class="text-sm text-muted">{{ many(found.known, 'exercise') }} {{ found.known === 1 ? 'was' : 'were' }} added before.</p>
        <p v-if="found.out > 0" class="text-sm">{{ many(found.out, 'exercise') }} {{ found.out === 1 ? 'was' : 'were' }} taken out before, and {{ found.out === 1 ? 'stays' : 'stay' }} out. To bring everything back, take the old workouts out again and then add this.</p>
        <p v-if="found.returned > 0" class="text-sm">{{ many(found.returned, 'exercise') }} of these {{ found.returned === 1 ? 'was' : 'were' }} taken out before, and {{ found.returned === 1 ? 'comes' : 'come' }} back.</p>
        <div v-if="found.moved.length > 0" class="space-y-2 text-sm">
          <p>Did an earlier table have a wrong date? These days look the same. Tick one only if it is the same workout, and it goes from the wrong day.</p>
          <label v-for="{ date, to } in found.moved" :key="date" class="flex min-h-11 items-center gap-3 font-semibold"><input v-model="wrong" type="checkbox" :value="date" class="size-6 shrink-0 accent-[var(--accent)]" />{{ dateOf(date) }} should be {{ dateOf(to) }}</label>
        </div>
        <p v-if="found.taken.length > 0" class="text-sm">Left out, because you logged {{ found.taken.length === 1 ? 'that day' : 'those days' }} in the app: {{ found.taken.map(dateOf).join(', ') }}.</p>
        <p v-if="found.unknown.length > 0" class="text-sm wrap-anywhere">Not in the list of exercises, and added under these names: {{ found.unknown.join(', ') }}.</p>
      </template>
      <div class="flex flex-wrap gap-3">
        <button v-if="found.problems.length > 0" class="button flex-[1_1_8rem] whitespace-normal" :disabled="busy" @click="copy(`The app did not accept these rows:\n${found.problems.join('\n')}`, 'Copied. Paste it into the same chat.')">Copy for your AI</button>
        <button v-else-if="days.length > 0 || found.gone.length > 0" class="button flex-[1_1_8rem] whitespace-normal" :disabled="busy" @click="add">Add to my log</button>
        <button class="button-quiet" :disabled="busy" @click="cancel">Cancel</button>
      </div>
    </template>
    <template v-else>
      <p>Copy the message into your own AI app, with your old logs after it. It asks what is unclear and gives you a table to bring back here.</p>
      <p class="text-sm text-muted">It is only added to days before today. Your plan, and days you logged in the app, stay as they are.</p>
      <button class="button whitespace-normal" :disabled="busy" @click="copy(oldLogRequest(today), 'Copied. Paste it into a new chat in your AI app, then your logs.')">Copy message</button>
      <label class="button-quiet press relative flex w-full cursor-pointer items-center justify-center text-center whitespace-normal">
        Choose the file
        <input class="sr-only" type="file" :disabled="busy" @change="onFile" />
      </label>
      <label class="field-label">
        Or paste the table
        <textarea class="field max-h-48 resize-none py-3" rows="2" autocapitalize="off" spellcheck="false" :value="text" @input="text = ($event.target as HTMLTextAreaElement).value" />
      </label>
      <button v-if="text.trim()" class="button" :disabled="busy" @click="check">Check it</button>
      <button v-if="added > 0" class="press min-h-12 text-sm font-semibold underline" :disabled="busy" @click="remove">Take the old workouts out again ({{ added }})</button>
    </template>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
