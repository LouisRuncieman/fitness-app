import { onBeforeUnmount, onMounted } from 'vue'

/** Saves what is being typed when its box goes, or the app does: Android may close it at any moment. */
export function useSaveOnLeave(save: () => void) {
  const onHide = () => document.visibilityState === 'hidden' && save()
  onMounted(() => document.addEventListener('visibilitychange', onHide))
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onHide)
    save()
  })
}
