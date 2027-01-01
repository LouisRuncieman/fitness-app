<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Celebration } from '../celebrations/celebrations'
import { successBuzz } from '../haptics'
import TypePattern from './TypePattern.vue'

/** A well done for days in a row, or for getting going again. */
const props = defineProps<{ celebration?: Celebration }>()
const emit = defineEmits<{ close: [celebration: Celebration] }>()

const LOOKS = { program: 'powerlifting', streak: 'conditioning', again: 'calisthenics', back: 'bodybuilding', goal: 'powerlifting', best: 'powerlifting' } as const
/** A goal looks like the training it was for. */
const look = computed(() => props.celebration && (props.celebration.type ?? LOOKS[props.celebration.kind]))
const COLOURS = ['running', 'yoga', 'calisthenics', 'conditioning', 'powerlifting']
/** Shapes that fly out from the thumb. */
const pieces = Array.from({ length: 20 }, (_, i) => {
  const angle = (i / 20) * 2 * Math.PI
  const distance = i % 2 ? 11 : 7
  return {
    '--x': `${(Math.cos(angle) * distance).toFixed(1)}rem`,
    '--y': `${(Math.sin(angle) * distance).toFixed(1)}rem`,
    '--turn': `${i * 47}deg`,
    background: `var(--${COLOURS[i % COLOURS.length]})`,
    borderRadius: i % 3 ? '0' : '99px',
  }
})

const words = computed(() => {
  const { kind, days, name } = props.celebration!
  if (kind === 'best') return { title: name!, text: 'The best you have ever logged. Well done.' }
  if (kind === 'goal') return { title: name!, text: 'You set it, you trained for it, and your log says you did it. Well done.' }
  if (kind === 'back') return { title: 'You’re back on track', text: `After some missed days you trained ${days} in a row. That is the hard part. Well done.` }
  if (kind === 'program') return { title: `${name} of the whole program`, text: 'Every session, all of it. That’s the real thing. Brilliant work.' }
  if (kind === 'again') return { title: 'Straight back to it', text: `One missed day, then ${days} in a row. Well done.` }
  return { title: `${name} in a row`, text: 'You’re keeping at it. Good work.' }
})

const dialog = ref<HTMLDialogElement>()
/** The second half of a double tap on what was there before would close it unseen. */
const DOUBLE_TAP_MS = 600
let openedAt = -Infinity
function tapAway() {
  if (props.celebration && performance.now() - openedAt >= DOUBLE_TAP_MS) emit('close', props.celebration)
}
watch(
  // Another one can come right after it, but the same one can be worked out afresh.
  () => props.celebration && `${props.celebration.kind} ${props.celebration.id} ${props.celebration.name}`,
  (celebration) => {
    if (celebration) {
      if (!dialog.value?.open) dialog.value?.showModal()
      openedAt = performance.now()
      successBuzz()
    } else if (!celebration) dialog.value?.close()
  },
  { flush: 'post', immediate: true },
)
</script>

<template>
  <!-- A tap on the dialog itself, not its contents, is a tap on the dimmed area outside. -->
  <dialog
    ref="dialog"
    class="sheet mx-0 mt-auto mb-0 max-h-[90dvh] w-full max-w-none rounded-t-[1.75rem] bg-card text-ink"
    aria-labelledby="celebration-title"
    @close="celebration && emit('close', celebration)"
    @click.self="tapAway"
  >
    <!-- Focus starts on the words, so they are read out first. -->
    <div v-if="celebration" tabindex="-1" autofocus class="px-5 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] outline-none">
      <div class="poster overflow-hidden rounded-[1.75rem]">
        <div class="relative overflow-hidden p-5" :class="`type-${look}`">
          <TypePattern :type="look!" />
          <div class="relative grid w-fit place-items-center">
            <template v-if="celebration.big">
              <span v-for="(piece, index) in pieces" :key="index" class="burst" :style="piece" aria-hidden="true" />
            </template>
            <svg class="thumb relative size-28 fill-white stroke-current stroke-[1.4]" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8 11l3.6-8c1.9 0 3.1 1.5 2.7 3.4L13.7 10h5.7a1.8 1.8 0 0 1 1.7 2.3l-2.2 7.2A2 2 0 0 1 17 21H8zM3 11h5v10H3z" />
            </svg>
          </div>
          <p class="relative mt-3 flex flex-wrap items-baseline gap-x-2" aria-hidden="true">
            <span v-if="celebration.kind === 'goal' || celebration.kind === 'best'" class="font-display text-xl">{{ celebration.kind === 'goal' ? 'Goal reached' : 'New best' }}</span>
            <template v-else>
              <span class="font-display text-[min(5.5rem,26vw)] leading-[0.9]">{{ celebration.days }}</span>
              <span class="font-display text-xl">days</span>
            </template>
          </p>
          <h2 id="celebration-title" class="relative mt-3 font-display text-[min(1.75rem,8vw)] leading-[1.05]">{{ words.title }}</h2>
          <p class="relative mt-2 font-medium">{{ words.text }}</p>
        </div>
      </div>
      <button class="button mt-6" @click="tapAway">Keep going</button>
    </div>
  </dialog>
</template>
