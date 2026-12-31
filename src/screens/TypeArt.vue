<script setup lang="ts">
import type { TrainingType } from '../program/program'

/** One object for each type of training, in the colours of its card. */
defineProps<{ type: TrainingType }>()

type Fill = 'light' | 'second' | 'ink' | 'line'
/** Drawn from back to front on a grid of 120 by 80. */
const SHAPES: Record<TrainingType, [Fill, string][]> = {
  // A shoe.
  running: [
    ['light', 'M12 22C18 28 30 28 38 16L46 12C56 28 68 38 88 41C102 43 110 49 110 58H12C8 46 8 32 12 22Z'],
    ['second', 'M12 22C18 28 30 28 38 16L42 14C44 34 34 48 10 48C8 38 9 28 12 22Z'],
    ['second', 'M88 41C102 43 110 49 110 58H84C82 52 83 46 88 41Z'],
    ['ink', 'M8 58H112C113 66 109 69 103 69H18C11 69 8 65 8 58Z'],
    ['line', 'M52 30L60 22M61 37L69 29M71 41L78 34'],
  ],
  // A loaded barbell, from the front.
  powerlifting: [
    ['ink', 'M0 38H120V42H0Z'],
    ['second', 'M6 26H13V54H6ZM107 26H114V54H107Z'],
    ['light', 'M13 14H22V66H13ZM98 14H107V66H98Z'],
    ['second', 'M22 6H32V74H22ZM88 6H98V74H88Z'],
  ],
  // Rings on their straps.
  calisthenics: [
    ['second', 'M29 0H37V34H29ZM83 0H91V34H83Z'],
    ['light', 'M33 28a23 23 0 1 0 .1 0ZM33 38a13 13 0 1 1 -.1 0Z'],
    ['light', 'M87 28a23 23 0 1 0 .1 0ZM87 38a13 13 0 1 1 -.1 0Z'],
  ],
  // A dumbbell with six sides.
  bodybuilding: [
    ['light', 'M40 33H80V47H40Z'],
    ['line', 'M50 34V46M60 34V46M70 34V46'],
    ['second', 'M18 12H38L46 24V56L38 68H18L10 56V24ZM82 12H102L110 24V56L102 68H82L74 56V24Z'],
    ['line', 'M22 24V56M98 24V56'],
  ],
  // A lotus.
  yoga: [
    ['light', 'M60 70C34 72 12 62 4 40C24 36 46 46 60 70ZM60 70C86 72 108 62 116 40C96 36 74 46 60 70Z'],
    ['second', 'M60 70C38 62 26 42 28 18C46 24 58 44 60 70ZM60 70C82 62 94 42 92 18C74 24 62 44 60 70Z'],
    ['light', 'M60 70C42 50 42 26 60 6C78 26 78 50 60 70Z'],
  ],
  // A kettlebell with a bolt.
  conditioning: [
    ['second', 'M38 40L42 14C43 7 47 4 54 4H66C73 4 77 7 78 14L82 40H70L67 18C67 15 66 14 63 14H57C54 14 53 15 53 18L50 40Z'],
    ['light', 'M60 26C80 26 92 38 92 52C92 61 87 68 80 74H40C33 68 28 61 28 52C28 38 40 26 60 26Z'],
    ['ink', 'M65 33L48 53H59L55 68L73 47H62Z'],
  ],
}
</script>

<template>
  <svg class="type-art h-[64px] w-[96px] shrink-0" viewBox="-2 -2 124 84" aria-hidden="true">
    <path v-for="([fill, path], index) in SHAPES[type]" :key="index" :class="fill" :d="path" fill-rule="evenodd" />
  </svg>
</template>
