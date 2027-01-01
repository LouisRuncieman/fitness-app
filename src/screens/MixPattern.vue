<script lang="ts">
import type { TrainingType } from '../program/program'
import { LEAN } from '../watch/activity'
import { flower } from './flower'

const GAP = 27
const range = (count: number) => Array.from({ length: count }, (_, i) => i)
/** An uneven number, with 0 in the middle. */
const around = (half: number) => range(2 * half + 1).map((i) => i - half)

/** The shapes of TypePattern.vue around the middle of a column, going on for `reach` px in every direction. */
function pathsOf(reach: number): Record<TrainingType, string> {
  const steps = Math.ceil(reach / 140)
  const rings = range(Math.ceil(reach / 24)).map((i) => 14 + i * 24).map((r) => `M${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`).join('')
  // A column leans away to the side as it goes down.
  const teeth = Math.ceil((reach * LEAN + 250) / 48)
  return {
    running: around(9).map((lane) => `M${lane * GAP - steps * 54} ${steps * 140}${range(2 * steps).map(() => 'c0 -70 54 -70 54 -140').join('')}`).join(''),
    calisthenics: around(9).map((lane) => `M${lane * GAP - steps * 54} ${steps * 140}l${2 * steps * 54} ${-2 * steps * 140}`).join(''),
    powerlifting: rings,
    bodybuilding: rings,
    yoga: flower(reach),
    conditioning: around(Math.ceil(reach / 26)).map((row) => `M${-teeth * 48} ${row * 26}${range(2 * teeth).map(() => 'l24 -24l24 24').join('')}`).join(''),
  }
}
const CLOSED = pathsOf(600)
/** Long enough for everything that opens under a card. */
const OPEN = pathsOf(2400)
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { blendOf, plainBlendOf, zoneOf } from '../watch/activity'

/** A day with several types: a leaning column for each, with its colour and lines, which run into the next. */
const props = defineProps<{ types: TrainingType[]; /** What opens under the card shows more of it. */ grows?: boolean }>()

const columns = computed(() =>
  props.types.map((type, index) => {
    const middle = (index + 0.5) / props.types.length
    const isLast = index === props.types.length - 1
    // The flower looks out of the top, and out of the corner if it is the last. The rest stand in the middle of their column, which leans.
    const place = type === 'yoga' ? (isLast ? {} : { right: 'auto', left: `calc(${middle * 100}cqw + 8px)` }) : { top: '50cqh', left: `calc(${middle * 100}cqw + ${((middle - 0.5) * LEAN * 100).toFixed(2)}cqh)` }
    return { type, place, isFlower: type === 'yoga', mask: zoneOf(index, props.types.length) }
  }),
)
</script>

<template>
  <div class="pattern-box pointer-events-none" aria-hidden="true">
    <div class="absolute inset-0" :class="{ '-bottom-[150rem]': grows }" :style="{ background: [plainBlendOf(types), blendOf(types)] as unknown as string }" />
    <div v-for="{ type, place, isFlower, mask } in columns" :key="type" class="absolute inset-0" :class="{ '-bottom-[150rem]': grows }" :style="{ maskImage: mask }">
      <svg class="pattern-middle" :class="{ 'is-flower': isFlower }" :style="{ ...place, stroke: `var(--${type}-pattern)` }"><path :d="(grows ? OPEN : CLOSED)[type]" /></svg>
    </div>
  </div>
</template>
