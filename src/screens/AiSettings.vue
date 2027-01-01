<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { hasKey, saveKey } from '../ai/key'
import { level, LEVELS, setLevel } from '../ai/level'
import { limitThisMonth, spentThisMonth } from '../ai/spend'
import { describe } from '../describe'

const isSaved = ref(false)
const typed = ref('')
const error = ref('')
const dollars = (value: number) => `$${value.toFixed(2)}`

async function save(key: string | undefined) {
  error.value = ''
  try {
    await saveKey(key)
    isSaved.value = !!key
    typed.value = ''
  } catch (cause) {
    error.value = describe(cause)
  }
}

onMounted(async () => {
  try {
    isSaved.value = await hasKey()
  } catch {
    // Nowhere to keep one, as in a browser.
  }
})
</script>

<template>
  <section class="panel space-y-3">
    <fieldset class="space-y-2">
      <legend class="mb-2 font-display text-xl">AI</legend>
      <label v-for="(option, value) in LEVELS" :key="value" class="press flex items-start gap-3 rounded-2xl border-2 p-3" :class="level === value ? 'border-ink' : 'border-line'">
        <input class="mt-1 size-5 shrink-0 accent-[var(--accent)]" type="radio" name="ai-level" :checked="level === value" @change="setLevel(value)" />
        <span>
          <span class="font-semibold">{{ option.label }}</span>
          <span v-if="value !== 'basic'" class="ml-2 rounded-full border border-current px-2 text-xs text-muted">beta</span>
          <span class="block text-sm text-muted">{{ option.about }}</span>
        </span>
      </label>
    </fieldset>
    <template v-if="level !== 'basic'">
      <p class="text-sm">Nothing uses AI yet, so nothing is spent.</p>
      <p class="font-semibold">Spent this month: {{ dollars(spentThisMonth()) }} of {{ dollars(limitThisMonth()) }}</p>
      <template v-if="isSaved">
        <p>Your API key is saved on this phone.</p>
        <button type="button" class="button-quiet" @click="save(undefined)">Remove the key</button>
      </template>
      <form v-else class="space-y-2" @submit.prevent="typed.trim() && save(typed.trim())">
        <label class="field-label">
          Anthropic API key
          <input v-model="typed" class="field" type="password" autocomplete="off" spellcheck="false" />
        </label>
        <button class="button" :disabled="!typed.trim()">Save key</button>
      </form>
      <p class="text-sm text-muted">Also set a monthly spend limit in Anthropic’s Console. It still holds if the app is removed.</p>
    </template>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
