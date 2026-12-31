<script setup lang="ts">
import { computed } from 'vue'
import type { LogContents } from '../log/log'
import type { Category } from '../navigation'
import { schedule } from '../program/current'
import type { TrainedDay } from '../progress/days'
import { overview, WEEKS } from '../progress/overview'
import TypePattern from './TypePattern.vue'

/** One card for each kind of numbers, with the few that matter most. Each opens its own page. */
const props = defineProps<{ log: LogContents; all: TrainedDay[]; today: string }>()
const emit = defineEmits<{ show: [page: Category] }>()

const cards = computed(() => overview(props.log, props.all, schedule.value, props.today))
</script>

<template>
  <div class="space-y-3">
    <button
      v-for="card in cards"
      :key="card.page"
      class="press relative block w-full overflow-hidden text-left"
      :class="[card.type ? `poster rounded-[1.75rem] type-${card.type}` : 'panel', { 'inverse text-ink': card.page === 'training' }, card.type && 'px-5 py-4']"
      @click="emit('show', card.page)"
    >
      <TypePattern v-if="card.type" :type="card.type" />
      <span class="relative flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <span class="min-w-0 flex-1 basis-40">
          <span class="block text-sm font-semibold">{{ card.title }}</span>
          <span class="mt-1 block font-display text-3xl leading-tight">{{ card.value }}</span>
          <span v-for="line in card.lines" :key="line" class="block text-sm">{{ line }}</span>
        </span>
        <span v-if="card.bars.length > 0" class="shrink-0">
          <span class="flex h-14 w-28 items-end gap-1" aria-hidden="true">
            <span v-for="(share, index) in card.bars" :key="index" class="min-h-0.5 flex-1 rounded-t-sm" :class="card.type ? 'bg-current' : 'bg-accent'" :style="{ height: `${share * 100}%` }" />
          </span>
          <span class="mt-1 block text-xs">{{ card.barsLabel }}, {{ WEEKS }} weeks</span>
        </span>
      </span>
    </button>
  </div>
</template>
