<script lang="ts">
import { ref } from 'vue'

// Shared, because the card is on Home and on About, and a download goes on when the page changes.
const percent = ref<number>()
/** Only known once Update is tapped, because a later one can come out at any time. */
const fetching = ref('')
const error = ref('')
</script>
<script setup lang="ts">
import { describe } from '../describe'
import { available, checkForUpdate, install } from '../update/update'

async function update() {
  if (!available.value || percent.value !== undefined) return
  percent.value = 0
  error.value = ''
  const known = available.value
  try {
    // A later one may have come out since the card appeared. If GitHub cannot say, the known one still does.
    await checkForUpdate(true).catch(() => {})
    const release = available.value ?? known
    fetching.value = release.version
    await install(release, (value) => (percent.value = value))
  } catch (cause) {
    error.value = describe(cause)
  } finally {
    percent.value = undefined
    fetching.value = ''
  }
}
</script>

<template>
  <div v-if="available" class="panel space-y-3">
    <p class="font-semibold">An update is available.</p>
    <button class="button w-full" :disabled="percent !== undefined" @click="update">{{ percent === undefined ? 'Update' : fetching ? `Downloading ${fetching}… ${percent}%` : 'Checking…' }}</button>
    <p v-if="error" role="alert">{{ error }}</p>
  </div>
</template>
