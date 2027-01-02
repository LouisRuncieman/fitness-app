import { nextTick, ref } from 'vue'

export type View = 'home' | 'day' | 'all' | 'analytics' | Category | 'program' | 'programs' | 'programme' | 'log' | 'tools' | 'profile' | 'basics' | 'history' | 'goals' | 'competitions' | 'competition' | 'settings' | 'about' | 'debug'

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
  /** The id of what is shown, on a page that shows one of several. */
  const item = ref('')
  /** Pages left behind, for the Back button. */
  let visited: { view: View; date: string; item: string; scroll: number }[] = []
  /** Where the page was scrolled to, if Back led to it. All days needs it again once the log has been read. */
  let scrollBack: number | undefined

  /** The days and programs: the Program tab goes back to where it was left among them. */
  const isProgram = (of: View) => of === 'all' || of === 'day' || of === 'programs' || of === 'programme'
  let left: { view: View; date: string; item: string; scroll: number; at: number } | undefined
  function noteProgram() {
    if (isProgram(view.value)) left = { view: view.value, date: date.value, item: item.value, scroll: window.scrollY, at: Date.now() }
  }

  /** False if nothing was left, or too long ago. */
  function resumeProgram(): boolean {
    if (!left || Date.now() - left.at >= KEPT_MS) return false
    const page = left
    go(page.view, page.date, page.item)
    scrollBack = page.scroll
    void nextTick(() => window.scrollTo(0, page.scroll))
    return true
  }

  function go(target: View, day: string, id = '') {
    if (target === view.value && (target !== 'day' || day === date.value)) return
    noteProgram()
    visited.push({ view: view.value, date: date.value, item: item.value, scroll: window.scrollY })
    view.value = target
    date.value = day
    item.value = id
    scrollBack = undefined
    window.scrollTo(0, 0)
  }

  /** Another tab of the same page, so Back does not step through them. */
  function swap(target: View) {
    view.value = target
    scrollBack = undefined
    window.scrollTo(0, 0)
  }

  /** The page Back would lead to. */
  const cameFrom = () => visited.at(-1)?.view

  /** False if there is nothing to go back to. */
  function back(): boolean {
    const page = visited.pop()
    if (!page) return false
    noteProgram()
    view.value = page.view
    date.value = page.date
    item.value = page.item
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
  function startAt(target: View, day: string, id = '') {
    go(target, day, id)
    visited = target === 'home' ? [] : [{ view: 'home', date: day, item: '', scroll: 0 }]
  }
  /** Android may close the app while it is out of sight, so the page is noted down on the way out. */
  function remember() {
    try {
      localStorage.setItem(PLACE, JSON.stringify({ view: view.value, date: date.value, item: item.value, today, at: Date.now() }))
    } catch {
      // It opens on Home instead, which does no harm.
    }
  }

  /** Back on that page, if the app was left only a while ago and it is still the same day. */
  function recall() {
    try {
      const left = JSON.parse(localStorage.getItem(PLACE) ?? 'null') as { view: View; date: string; item?: string; today: string; at: number } | null
      if (left && left.today === today && Date.now() - left.at < KEPT_MS) startAt(left.view, left.date, left.item)
    } catch {
      // Damaged, so Home.
    }
  }
  return { view, date, item, go, swap, back, cameFrom, isProgram, resumeProgram, onPageReady, startAt, remember, recall }
}
