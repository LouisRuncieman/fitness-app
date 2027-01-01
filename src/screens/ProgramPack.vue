<script setup lang="ts">
import { Share } from '@capacitor/share'
import { computed, ref, watch } from 'vue'
import { describe } from '../describe'
import { log } from '../log/current'
import settings from '../settings.json'
import { isDayDone } from '../watch/workout'
import { keepPlans } from '../log/storage'
import { loaded, loadError, loadProfile, profile } from '../profile/profile'
import { loadProgram, program, schedule } from '../program/current'
import { createPack, type Request } from '../program/pack'
import { addDays, formatDate } from '../program/program'
import { shareFile } from '../share'
import { useAction } from './useAction'

const props = defineProps<{ today: string }>()

// Until today is done, it can still be changed.
const firstOpen = computed(() => (isDayDone(log.value?.entries ?? [], props.today, settings.minimumMinutes) ? addDays(props.today, 1) : props.today))
const lastDay = computed(() => schedule.value.at(-1)?.date ?? props.today)
const hasDaysLeft = computed(() => lastDay.value >= firstOpen.value)

const kind = ref<Request['kind']>('next')
const weeks = ref(4)
const wishes = ref('')
const { busy, message, error, run } = useAction()
const pack = ref('')

// A new program follows on, unless a later day is chosen.
const followsOn = computed(() => (hasDaysLeft.value ? addDays(lastDay.value, 1) : firstOpen.value))
const chosen = ref('')
const start = computed(() => (chosen.value >= firstOpen.value ? chosen.value : followsOn.value))
// The days left of a program that has not started yet begin where it does.
const nextPlanned = computed(() => program.value.find(({ date }) => date >= firstOpen.value)?.date ?? firstOpen.value)
const from = computed(() => (kind.value === 'next' ? start.value : nextPlanned.value))
const to = computed(() => (kind.value === 'rest' ? lastDay.value : addDays(from.value, weeks.value * 7 - 1)))

// It would no longer be what is copied.
watch([kind, weeks, wishes, chosen], () => (pack.value = ''))

async function create(): Promise<string> {
  await loadProfile()
  if (!loaded.value) throw new Error(loadError.value)
  await loadProgram()
  const { entries, plans, efforts } = await keepPlans(program.value, props.today)
  return createPack(
    { profile: profile.value, entries, plans, efforts, program: schedule.value, today: props.today },
    { kind: kind.value, from: from.value, to: to.value, wishes: wishes.value },
  )
}

const withPack = (action: (text: string) => Promise<void>) => run(async () => action(await create()), 'That did not work.')

const copy = () =>
  withPack(async (text) => {
    await navigator.clipboard.writeText(text)
    message.value = 'Copied. Paste it into a new chat in your AI app, then bring its answer back below.'
  })

const share = () =>
  withPack(async (text) => {
    try {
      await Share.share({ text, dialogTitle: 'Send to your AI' })
    } catch (cause) {
      // Too long for some apps as text.
      if (describe(cause) !== 'Share canceled') await shareFile(`program-request-${props.today}.txt`, text, 'Send to your AI')
    }
  })

const see = () =>
  withPack(async (text) => {
    pack.value = pack.value ? '' : text
  })
</script>

<template>
  <div class="panel space-y-4">
    <h2 class="font-display text-xl">Plan with AI</h2>
    <p>One message with your profile, what was planned, what you really did, and how to write the program. Paste it into your own AI app. Nothing is sent from here.</p>
    <div v-if="hasDaysLeft" class="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-2" role="radiogroup" aria-label="What to plan">
      <label
        v-for="option in [{ value: 'next', label: 'Next program' }, { value: 'rest', label: 'Days left' }] as const"
        :key="option.value"
        class="choice day-choice press relative flex min-h-14 items-center justify-center rounded-2xl px-3 text-center font-semibold"
      >
        <input class="sr-only" type="radio" name="plan-kind" :value="option.value" :checked="kind === option.value" @change="kind = option.value" />
        {{ option.label }}
      </label>
    </div>
    <label v-if="kind === 'next'" class="field-label">
      Starts
      <input class="field min-h-12" type="date" :min="firstOpen" :value="start" @input="chosen = ($event.target as HTMLInputElement).value" />
    </label>
    <div v-if="kind === 'next'" class="flex flex-wrap items-center justify-between gap-2">
      <span class="font-semibold">Weeks</span>
      <div class="-mx-2 flex flex-wrap items-center gap-1">
        <button class="clock-step press" aria-label="Fewer weeks" :disabled="weeks <= 1" @click="weeks--">−</button>
        <output class="min-w-14 text-center font-display text-2xl">{{ weeks }}</output>
        <button class="clock-step press" aria-label="More weeks" :disabled="weeks >= 12" @click="weeks++">+</button>
      </div>
    </div>
    <p class="text-sm text-muted">{{ formatDate(from) }} to {{ formatDate(to) }}</p>
    <label class="field-label">
      What you want from it
      <textarea class="field field-sizing-content resize-none py-3" rows="2" placeholder="More running, a deadlift peak, travelling in week 2…" :value="wishes" @input="wishes = ($event.target as HTMLTextAreaElement).value" />
    </label>
    <div class="flex flex-wrap gap-3">
      <button class="button flex-[1_1_8rem] whitespace-normal" :disabled="busy" @click="copy">Copy message</button>
      <button class="button-quiet" :disabled="busy" @click="share">Share</button>
    </div>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <button class="press min-h-12 text-sm font-semibold" :aria-expanded="pack !== ''" @click="see">{{ pack ? 'Hide the message' : 'See the message' }}</button>
    <pre v-if="pack" class="log-text max-h-96 overflow-y-auto rounded-2xl bg-page p-4 font-sans text-sm" tabindex="0">{{ pack }}</pre>
  </div>
</template>
