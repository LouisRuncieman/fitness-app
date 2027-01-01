<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { lastBackup, missingFrom, parseBackup, readBefore, shareBackup, startRestore, startUndo, type Backup } from '../backup/backup'
import { exportLog } from '../log/export'
import { decodeLog } from '../log/log'
import { formatDate, localDate } from '../program/program'
import { useAction } from './useAction'

const { busy, message, error, run } = useAction()
const made = ref(lastBackup())
const chosen = ref<Backup>()
const before = ref<Awaited<ReturnType<typeof readBefore>>>()
const isUndoing = ref(false)
const contents = computed(() => (chosen.value ? decodeLog(chosen.value.log).entries : []))
/** What it has besides the log, such as "profile, program and settings". */
const others = computed(() => ['profile', 'program'].filter((name) => chosen.value && !missingFrom(chosen.value).includes(name)))
const joined = (names: string[]) => names.join(', ').replace(/, ([^,]*)$/, ' and $1')
const savedOn = ({ savedAt }: { savedAt: string }) => formatDate(localDate(new Date(savedAt)))

const save = () =>
  run(async () => {
    const { isSent, missing } = await shareBackup()
    message.value = [
      isSent ? '' : 'Android did not say whether the file was saved. Check that it is there.',
      missing.length > 0 ? `Your ${missing.join(' and ')} could not be read, so only the rest is in this backup. Your log is.` : '',
    ].join(' ').trim()
    made.value = lastBackup()
  }, 'No backup was made.')

/** The log alone, to read in a spreadsheet. */
const spreadsheet = () =>
  run(async () => {
    const { exported, unreadable } = await exportLog(localDate(new Date()))
    message.value = [exported === 0 ? 'There is nothing in the log to export yet.' : '', unreadable > 0 ? `${unreadable} damaged log lines could not be included.` : ''].join(' ').trim()
  }, 'The log could not be exported.')

function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  void run(async () => {
    chosen.value = parseBackup(await file.text())
  }, 'Nothing was restored.')
  // So the same file can be chosen again.
  input.value = ''
}

// The restore itself is done when the app starts again.
const restore = () =>
  run(async () => {
    if (isUndoing.value) await startUndo(before.value!)
    else await startRestore(chosen.value!)
    location.reload()
  }, 'Nothing was restored.')

function cancel() {
  chosen.value = undefined
  isUndoing.value = false
}

onMounted(async () => {
  before.value = await readBefore()
})
</script>

<template>
  <section class="panel space-y-3">
    <h2 class="font-display text-xl">Backup</h2>
    <template v-if="chosen || isUndoing">
      <p v-if="isUndoing">
        Your profile, program and settings go back to how they were before the restore on {{ savedOn(before!) }}. Your log keeps everything.
      </p>
      <p v-if="chosen">
        Saved on {{ savedOn(chosen) }}, with {{ contents.length }} log {{ contents.length === 1 ? 'entry' : 'entries' }} and your {{ joined([...others, 'settings']) }}.
      </p>
      <p v-if="chosen">What is in your log now stays, and anything missing is added. What you deleted or changed since the backup stays that way. Your {{ joined([...others, 'settings']) }} are replaced.</p>
      <div class="flex flex-wrap gap-3">
        <button class="button flex-[1_1_8rem] whitespace-normal" :disabled="busy" @click="restore">{{ isUndoing ? 'Undo' : 'Restore' }}</button>
        <button class="button-quiet" :disabled="busy" @click="cancel">Cancel</button>
      </div>
    </template>
    <template v-else>
      <p>One file with your log, profile, program and settings. Keep it off this phone, such as in Google Drive.</p>
      <p class="text-sm text-muted">{{ made ? `Last backup file made on ${formatDate(made)}.` : 'No backup yet.' }}</p>
      <button class="button" :disabled="busy" @click="save">Back up now</button>
      <button class="button-quiet w-full" :disabled="busy" @click="spreadsheet">Export log</button>
      <label class="button-quiet press relative flex w-full cursor-pointer items-center justify-center text-center whitespace-normal">
        Restore a backup
        <input class="sr-only" type="file" :disabled="busy" @change="onFile" />
      </label>
      <button v-if="before" class="button-quiet w-full whitespace-normal" :disabled="busy" @click="isUndoing = true">Undo the last restore</button>
    </template>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
