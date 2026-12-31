import { nextTick, ref } from 'vue'

export type View = 'day' | 'all' | 'progress' | 'program' | 'tools' | 'profile' | 'settings' | 'about' | 'debug'

/** Which page is open, for which day, and the way back. */
export function useNavigation(today: string) {
  const view = ref<View>('day')
  const date = ref(today)
  /** Pages left behind, for the Back button. */
  let visited: { view: View; date: string; scroll: number }[] = []
  /** Where the page was scrolled to. All days and Progress need it again once the log has been read. */
  let scrollBack = 0

  function go(target: View, day: string) {
    if (target === view.value && (target !== 'day' || day === date.value)) return
    visited.push({ view: view.value, date: date.value, scroll: window.scrollY })
    view.value = target
    date.value = day
    scrollBack = 0
    window.scrollTo(0, 0)
  }

  /** False if there is nothing to go back to. */
  function back(): boolean {
    const page = visited.pop()
    if (!page) return false
    view.value = page.view
    date.value = page.date
    scrollBack = page.scroll
    void nextTick(() => window.scrollTo(0, scrollBack))
    return true
  }

  function onPageReady() {
    if (scrollBack > 0) window.scrollTo(0, scrollBack)
    scrollBack = 0
  }

  /** Opens a day as if the app was just started on it. */
  function startAt(day: string) {
    go('day', day)
    visited = []
  }
  return { view, date, go, back, onPageReady, startAt }
}
