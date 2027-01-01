<script setup lang="ts">
import { ref } from 'vue'
import { isCategory, type View } from '../navigation'

/** More is not a page: it opens a drawer over the one that is open. */
type Item = View | 'more'

const props = defineProps<{ current: View; moreOpen: boolean }>()
const emit = defineEmits<{ choose: [item: Item] }>()

const bar = ref<HTMLElement>()
defineExpose({ focusMore: () => bar.value?.querySelector<HTMLElement>('[aria-haspopup]')?.focus({ preventScroll: true }) })

/** In the lines of LineIcon.vue. */
const items: { view: Item; label: string; icon: string }[] = [
  { view: 'home', label: 'Home', icon: 'M2.5 11.5L12 3l9.5 8.5M5.5 9.5V21h13V9.5' },
  { view: 'all', label: 'Program', icon: 'M3 5h18v16H3zM3 10.5h18M8 2v5M16 2v5' },
  { view: 'analytics', label: 'Analytics', icon: 'M4 21v-7M12 21V4M20 21V9.5' },
  { view: 'tools', label: 'Tools', icon: 'M3.5 13.5a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M12 14V9.5M9 2h6' },
  { view: 'more', label: 'More', icon: 'M4 6.5h16M4 12h16M4 17.5h16' },
]
/** A day is part of the program. The other pages are all behind More. */
const placeOf = (view: View) => (view === 'day' ? 'all' : view === 'history' ? 'analytics' : isCategory(view) ? 'analytics' : items.some((item) => item.view === view) ? view : 'more')
const marked = (item: Item) => {
  if (props.moreOpen) return item === 'more' ? 'true' : undefined
  return item === placeOf(props.current) ? 'page' : undefined
}
</script>

<template>
  <nav
    ref="bar"
    class="bottom-bar fixed inset-x-0 bottom-0 z-30 border-t border-line bg-page pt-1.5 pr-[calc(0.25rem+env(safe-area-inset-right))] pb-[calc(0.375rem+env(safe-area-inset-bottom))] pl-[calc(0.25rem+env(safe-area-inset-left))]"
    aria-label="Main"
  >
    <button
      v-for="{ view, label, icon } in items"
      :key="view"
      :aria-current="marked(view)"
      :aria-haspopup="view === 'more' ? 'dialog' : undefined"
      :aria-expanded="view === 'more' ? moreOpen : undefined"
      @click="emit('choose', view)"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="icon" /></svg>
      {{ label }}
    </button>
  </nav>
</template>
