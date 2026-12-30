<script setup lang="ts">
import { ref, watch } from 'vue'

export type View = 'day' | 'all' | 'settings' | 'about'

const props = defineProps<{ open: boolean; current: View | undefined }>()
const emit = defineEmits<{ close: []; choose: [view: View] }>()

const items: { view: View; label: string }[] = [
  { view: 'day', label: 'Today' },
  { view: 'all', label: 'All days' },
  { view: 'settings', label: 'Settings' },
  { view: 'about', label: 'About' },
]

// A modal dialog keeps focus and screen readers inside the menu while it is open.
const dialog = ref<HTMLDialogElement>()
watch(
  () => props.open,
  (open) => (open ? dialog.value?.showModal() : dialog.value?.close()),
)
</script>

<template>
  <!-- A tap on the dialog itself, not its contents, is a tap on the dimmed area outside. -->
  <dialog ref="dialog" class="menu" aria-label="Menu" @close="emit('close')" @click.self="emit('close')">
    <div class="menu-content">
      <p class="menu-title">Fitness</p>
      <nav aria-label="Main">
        <button
          v-for="item in items"
          :key="item.view"
          :aria-current="item.view === current ? 'page' : undefined"
          @click="emit('choose', item.view)"
        >
          {{ item.label }}
        </button>
      </nav>
      <button class="menu-close" @click="emit('close')">Close menu</button>
    </div>
  </dialog>
</template>
