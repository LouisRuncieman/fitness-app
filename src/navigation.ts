import { nextTick, ref } from 'vue'

export type View = 'home' | 'day' | 'all' | 'analytics' | Category | 'program' | 'tools' | 'profile' | 'basics' | 'history' | 'goals' | 'settings' | 'about' | 'debug'

/** The pages behind the Analytics overview. */
export const CATEGORIES = { training: 'Training', running: 'Running', strength: 'Strength', recovery: 'Recovery', body: 'Body', records: 'Personal bests' }
export type Category = keyof typeof CATEGORIES
export const isCategory = (view: View): view is Category => Object.hasOwn(CATEGORIES, view)

const PLACE = 'place'
/** Longer away than this, and opening the app is a fresh start. */
const KEPT_MS = 60 * 60_000

/** Which page is open, for which day, and the way back. */
export function useNavigation(today: string) {
  const view = ref<View>('home')
  const date = ref(today)
  /** Pages left behind, for the Back button. */
  let visited: { view: View; date: string; scroll: number }[] = []
  /** Where the page was scrolled to, if Back led to it. All days needs it again once the log has been read. */
  let scrollBack: number | undefined

  function go(target: View, day: string) {
    if (target === view.value && (target !== 'day' || day === date.value)) return
    visited.push({ view: view.value, date: date.value, scroll: window.scrollY })
    view.value = target
    date.value = day
    scrollBack = undefined
    window.scrollTo(0, 0)
  }

  /** Another tab of the same page, so Back does not step through them. */
  function swap(target: View) {
    view.value = target
    scrollBack = undefined
    window.scrollTo(0, 0)
  }

  /** False if there is nothing to go back to. */
  function back(): boolean {
    const page = visited.pop()
    if (!page) return false
    view.value = page.view
    date.value = page.date
    scrollBack = page.scroll
    void nextTick(() => window.scrollTo(0, page.scroll))
    return true
  }

  /** Once the page is as long as it was, it can go back to where it was scrolled, or else to its usual place. */
  function onPageReady(usual?: () => void) {
    if (scrollBack === undefined) usual?.()
    else if (scrollBack > 0) window.scrollTo(0, scrollBack)
    scrollBack = undefined
  }

  /** Opens a page as if the app was just started on it. Home is behind every other one. */
  function startAt(target: View, day: string) {
    go(target, day)
    visited = target === 'home' ? [] : [{ view: 'home', date: day, scroll: 0 }]
  }
  /** Android may close the app while it is out of sight, so the page is noted down on the way out. */
  function remember() {
    try {
      localStorage.setItem(PLACE, JSON.stringify({ view: view.value, date: date.value, today, at: Date.now() }))
    } catch {
      // It opens on Home instead, which does no harm.
    }
  }

  /** Back on that page, if the app was left only a while ago and it is still the same day. */
  function recall() {
    try {
      const left = JSON.parse(localStorage.getItem(PLACE) ?? 'null') as { view: View; date: string; today: string; at: number } | null
      if (left && left.today === today && Date.now() - left.at < KEPT_MS) startAt(left.view, left.date)
    } catch {
      // Damaged, so Home.
    }
  }
  return { view, date, go, swap, back, onPageReady, startAt, remember, recall }
}
