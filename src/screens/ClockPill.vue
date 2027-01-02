<script setup lang="ts">
import { ref } from 'vue'
import { isRunning, moment, pause, reset, shown, start } from '../tools/runner'

/** The clock, carried on to other pages. A tap goes back to it. Holding it offers what is most wanted. */
const emit = defineEmits<{ open: [] }>()
const isMenu = ref(false)

const act = (action: () => void) => {
  isMenu.value = false
  action()
}
const tap = () => (isMenu.value ? (isMenu.value = false) : emit('open'))
</script>

<template>
  <div class="contents">
    <!-- A tap anywhere else puts the actions away, and does nothing more. -->
    <div v-if="isMenu" class="clock-away fixed inset-0 z-10" @click="isMenu = false" />
    <div class="fixed right-[calc(0.75rem+env(safe-area-inset-right))] bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex flex-col items-end gap-2">
      <div v-if="isMenu" class="clock-menu flex flex-col gap-1 rounded-3xl border-2 border-ink bg-card p-2" role="group" aria-label="Clock actions">
        <button v-if="isRunning" class="press min-h-12 px-5 text-left font-semibold" @click="act(pause)">Pause</button>
        <button v-else-if="!moment.done" class="press min-h-12 px-5 text-left font-semibold" @click="act(start)">Carry on</button>
        <button class="press min-h-12 px-5 text-left font-semibold" @click="act(reset)">Delete</button>
      </div>
      <!-- Android’s long press arrives as a request for a menu, with no tap after it. -->
      <button class="clock-pill press min-h-12 select-none rounded-full bg-ink px-5 font-display text-xl text-page" aria-label="Back to the clock" aria-haspopup="true" :aria-expanded="isMenu" @click="tap" @contextmenu.prevent="isMenu = true">
        {{ moment.done ? 'Time!' : isRunning ? shown : `Paused ${shown}` }}
      </button>
    </div>
  </div>
</template>
