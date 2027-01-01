<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { formatClock } from '../tools/clock'

/** Any time, typed as on Android's own timer: the digits come in from the right, as minutes and seconds. */
const props = defineProps<{ label: string; seconds: number; min: number; max: number }>()
const emit = defineEmits<{ set: [seconds: number]; cancel: [] }>()

const typed = ref('')
const box = ref<HTMLElement>()
// So that Set is not left behind the bottom bar.
onMounted(() => box.value?.scrollIntoView?.({ block: 'nearest' }))
const pad = computed(() => typed.value.padStart(4, '0'))
/** Seconds over 59 are fine: 87 is 1:27. */
const asTyped = computed(() => Number(pad.value.slice(0, 2)) * 60 + Number(pad.value.slice(2)))
/** What Set gives. */
const result = computed(() => (typed.value === '' ? props.seconds : Math.min(props.max, Math.max(props.min, asTyped.value))))
const press = (digits: string) => {
  const next = typed.value + digits
  // Leading zeros take no room, but 0 alone is a time too: no cap.
  if (next.replace(/^0+/, '').length <= 4) typed.value = next.slice(-4)
}
</script>

<template>
  <div ref="box" class="w-full scroll-mb-24 space-y-3 rounded-2xl bg-page p-3" role="group" :aria-label="`${label}, minutes and seconds`">
    <p class="text-center font-display text-5xl" :class="{ 'text-muted': typed === '' }" aria-hidden="true">
      {{ typed === '' ? formatClock(seconds) : `${Number(pad.slice(0, 2))}:${pad.slice(2)}` }}
    </p>
    <!-- Said when what was typed is not what will be set, such as 0:87. -->
    <p class="min-h-5 text-center text-sm text-muted" role="status">{{ typed !== '' && (result !== asTyped || Number(pad.slice(2)) > 59) ? `Sets ${formatClock(result)}` : '' }}</p>
    <div class="grid grid-cols-3 gap-2">
      <button v-for="digit in ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0']" :key="digit" type="button" class="key press" @click="press(digit)">{{ digit }}</button>
      <button type="button" class="key press" aria-label="Delete the last digit" @click="typed = typed.slice(0, -1)">⌫</button>
    </div>
    <div class="flex gap-2">
      <button type="button" class="button-quiet flex-1" @click="emit('cancel')">Cancel</button>
      <button type="button" class="button flex-1" @click="emit('set', result)">Set</button>
    </div>
  </div>
</template>
