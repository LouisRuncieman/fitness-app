<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { autoStatus, chooseAutoBackup, refreshAutoBackup, setEvery, stopAutoBackup, type Every, type Mode } from '../backup/auto'
import { formatDate, localDate } from '../program/program'
import { useAction } from './useAction'

const { busy, error, run } = useAction()
const every = ref<Every>('day')
const mode = ref<Mode>('one')
watch(
  autoStatus,
  (status) => {
    if (!status) return
    every.value = status.every
    mode.value = status.mode
  },
  { immediate: true },
)
onMounted(refreshAutoBackup)

const EVERY: Record<Every, string> = { day: 'Daily', week: 'Weekly' }
const MODES: Record<Mode, string> = { one: 'One file', each: 'New each time' }
const at = (time: number) => `${formatDate(localDate(new Date(time)))} at ${new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`

const choose = () => run(() => chooseAutoBackup(mode.value, every.value), 'Nothing was changed.')
function chooseEvery(chosen: Every) {
  every.value = chosen
  if (autoStatus.value?.isOn) void run(() => setEvery(chosen), 'Nothing was changed.')
}
const stop = () => run(stopAutoBackup, 'It could not be turned off.')
</script>

<template>
  <section class="panel space-y-3" aria-label="Automatic backup">
    <h2 class="font-display text-xl">Automatic backup</h2>
    <p>A copy made by itself at about 3 in the morning, without opening the app. It only saves: restoring is still up to you.</p>
    <fieldset>
      <legend class="mb-1 text-sm font-semibold">How often</legend>
      <div class="flex gap-1 rounded-full bg-page p-1">
        <label v-for="(label, value) in EVERY" :key="value" class="choice press flex-1 rounded-full py-3 text-center font-semibold">
          <input class="sr-only" type="radio" name="backup-every" :checked="every === value" :disabled="busy" @change="chooseEvery(value)" />{{ label }}
        </label>
      </div>
    </fieldset>
    <fieldset>
      <legend class="mb-1 text-sm font-semibold">Files</legend>
      <div class="flex gap-1 rounded-full bg-page p-1">
        <label v-for="(label, value) in MODES" :key="value" class="choice press flex-1 rounded-full py-3 text-center font-semibold">
          <input v-model="mode" class="sr-only" type="radio" name="backup-files" :value="value" :disabled="busy" />{{ label }}
        </label>
      </div>
      <p class="mt-1 text-sm text-muted">
        {{ mode === 'one' ? 'Recommended. Written over each time, in Google Drive or on the phone.' : 'A dated file each time, which add up. Only into a folder on the phone, as Android cannot pick a folder in Google Drive.' }}
      </p>
    </fieldset>
    <template v-if="autoStatus?.isOn">
      <p class="text-sm" :class="autoStatus.lastAt ? 'text-muted' : ''">
        {{ autoStatus.lastAt ? `Last made ${at(autoStatus.lastAt)}` : 'None made yet' }}, {{ autoStatus.isInDrive ? 'to Google Drive' : 'to this phone' }}.
      </p>
      <p v-if="autoStatus.error" class="font-semibold" role="alert">{{ autoStatus.error }}</p>
      <p v-if="mode !== autoStatus.mode" class="text-sm font-semibold">To change the files, choose where again.</p>
      <button class="button w-full" :disabled="busy" @click="choose">Choose where again</button>
      <button class="button-quiet w-full" :disabled="busy" @click="stop">Turn off</button>
    </template>
    <button v-else class="button w-full" :disabled="busy" @click="choose">Turn on and choose where</button>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
