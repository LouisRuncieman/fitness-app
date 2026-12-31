<script setup lang="ts">
import { isCategory, type View } from '../navigation'

defineProps<{ current: View }>()
const emit = defineEmits<{ choose: [view: View] }>()

/** In the lines of LineIcon.vue. */
const items: { view: View; label: string; icon: string }[] = [
  { view: 'home', label: 'Home', icon: 'M2.5 11.5L12 3l9.5 8.5M5.5 9.5V21h13V9.5' },
  { view: 'day', label: 'Program', icon: 'M3 5h18v16H3zM3 10.5h18M8 2v5M16 2v5' },
  { view: 'tools', label: 'Tools', icon: 'M3.5 13.5a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M12 14V9.5M9 2h6' },
  { view: 'analytics', label: 'Analytics', icon: 'M4 21v-7M12 21V4M20 21V9.5' },
  { view: 'more', label: 'More', icon: 'M4 6.5h16M4 12h16M4 17.5h16' },
]
/** The other pages are all behind More. */
const placeOf = (view: View) => (isCategory(view) ? 'analytics' : items.some((item) => item.view === view) ? view : 'more')
</script>

<template>
  <nav
    class="bottom-bar fixed inset-x-0 bottom-0 z-10 border-t border-line bg-page pt-1.5 pr-[calc(0.25rem+env(safe-area-inset-right))] pb-[calc(0.375rem+env(safe-area-inset-bottom))] pl-[calc(0.25rem+env(safe-area-inset-left))]"
    aria-label="Main"
  >
    <button v-for="{ view, label, icon } in items" :key="view" :aria-current="view === placeOf(current) ? 'page' : undefined" @click="emit('choose', view)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="icon" /></svg>
      {{ label }}
    </button>
  </nav>
</template>
