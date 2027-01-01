<script setup lang="ts">
/** A few gold stars in the corner of a competition's card. Nothing else has them. */
const STARS = [
  [182, 15, 8.5],
  [163, 9, 4.5],
  [150, 20, 3],
  [137, 9, 3.5],
  [122, 17, 2.5],
]
const star = ([x, y, r]: number[]) => `M${x} ${y! - r!}Q${x! + r! * 0.16} ${y! - r! * 0.16} ${x! + r!} ${y}Q${x! + r! * 0.16} ${y! + r! * 0.16} ${x} ${y! + r!}Q${x! - r! * 0.16} ${y! + r! * 0.16} ${x! - r!} ${y}Q${x! - r! * 0.16} ${y! - r! * 0.16} ${x} ${y! - r!}z`
</script>

<template>
  <svg class="gold-stars pointer-events-none absolute top-0 right-0 w-[min(17rem,100%)]" viewBox="0 0 200 28" preserveAspectRatio="xMaxYMin meet" aria-hidden="true"><path v-for="at in STARS" :key="at[0]" :d="star(at)" /></svg>
</template>
