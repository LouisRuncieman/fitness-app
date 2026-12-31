<script setup lang="ts">
import { computed, ref } from 'vue'
import type { LogEntry } from '../log/log'
import { schedule } from '../program/current'
import { formatDate } from '../program/program'
import type { TrainedDay } from '../progress/days'
import { recordsIn } from '../progress/records'
import { runDaysIn } from '../progress/runs'

const props = defineProps<{ entries: LogEntry[]; days: TrainedDay[] }>()
const emit = defineEmits<{ open: [date: string] }>()

const FEW = 5
const showsAll = ref(false)
const records = computed(() => recordsIn(props.entries, props.days, runDaysIn(schedule.value)))
const groups = computed(() => [
  { title: 'Time', list: records.value.time },
  { title: 'Runs', list: records.value.runs },
  { title: 'Heaviest sets', list: showsAll.value ? records.value.lifts : records.value.lifts.slice(0, FEW) },
])
</script>

<template>
  <div class="panel space-y-4">
    <h2 class="font-display text-xl">Records</h2>
    <template v-for="{ title, list } in groups" :key="title">
      <div v-if="list.length > 0">
        <h3 class="text-sm text-muted">{{ title }}</h3>
        <ul>
          <li v-for="record in list" :key="record.label" class="border-t border-line first:border-0">
            <component
              :is="record.date ? 'button' : 'div'"
              class="flex min-h-14 w-full flex-wrap items-center justify-between gap-x-3 py-2 text-left"
              :class="{ press: record.date }"
              @click="record.date && emit('open', record.date)"
            >
              <span class="min-w-0 wrap-anywhere">
                {{ record.label }}
                <span v-if="record.date" class="block text-sm text-muted">{{ title === 'Time' && record.label === 'Biggest week' ? 'From ' : '' }}{{ formatDate(record.date) }}</span>
              </span>
              <span class="font-display text-xl">{{ record.text }}</span>
            </component>
          </li>
        </ul>
      </div>
    </template>
    <button v-if="records.lifts.length > FEW" class="button-quiet w-full" :aria-expanded="showsAll" @click="showsAll = !showsAll">{{ showsAll ? 'Show fewer lifts' : 'Show all lifts' }}</button>
  </div>
</template>
