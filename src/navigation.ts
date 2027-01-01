import { nextTick, ref } from 'vue'

export type View = 'home' | 'day' | 'all' | 'analytics' | Category | 'program' | 'tools' | 'profile' | 'goals' | 'settings' | 'about' | 'debug' | 'more'

/** The pages behind the Analytics overview. */
export const CATEGORIES = { training: 'Training', running: 'Running', strength: 'Strength', recovery: 'Recovery', body: 'Body', records: 'Personal bests' }
export type Category = keyof typeof CATEGORIES
export const isCategory = (view: View): view is Category => Object.hasOwn(CATEGORIES, view)

/** Which page is open, for which day, and the way back. */
export function useNavigation(today: string) {
  const view = ref<View>('home')
  const date = ref(today)
  /** Pages left behind, for the Back button. */
  let visited: { view: View; date: string; scroll: number }[] = []
  /** Where the page was scrolled to. All days needs it again once the log has been read. */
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

  /** Once the page is as long as it was, it can go back to where it was scrolled. */
  function onPageReady() {
    if (scrollBack > 0) window.scrollTo(0, scrollBack)
    scrollBack = 0
  }

  /** Opens a page as if the app was just started on it. Home is behind every other one. */
  function startAt(target: View, day: string) {
    go(target, day)
    visited = target === 'home' ? [] : [{ view: 'home', date: day, scroll: 0 }]
  }
  return { view, date, go, back, onPageReady, startAt }
}
