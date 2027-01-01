import { computed, nextTick, onUnmounted, ref, type Ref } from 'vue'
import { holdBuzz } from './haptics'

/** How close to the edge of the screen the page starts to scroll along. */
const EDGE = 90
const SCROLL_STEP = 8
/** How long the handle is held before the item comes loose, so scrolling past it moves nothing. */
export const HOLD_MS = 300
/** Less is a finger that trembled. */
const STEADY = 6
/** The same while holding, where the finger is still settling. */
const STEADY_HOLD = 10

interface Drag {
  from: number
  to: number
  /** The item it is held over, to be dropped on. */
  onto?: number | undefined
  /** On the page, not the screen, so scrolling moves the item along too. */
  startY: number
  y: number
  boxes: { top: number; height: number }[]
}

/** Moves an item of a list to another place. */
export function moved<T>(list: T[], from: number, to: number): T[] {
  const rest = list.filter((_, index) => index !== from)
  return [...rest.slice(0, to), list[from]!, ...rest.slice(to)]
}

/**
 * Where an item goes when the finger is at `y`: past every other item it has crossed the middle of. One that
 * can be joined has its edges for that, and a middle where the item is dropped on it.
 */
export function landingAt(boxes: Drag['boxes'], from: number, y: number, canJoin: (index: number) => boolean = () => false): { to: number; onto?: number } {
  const down = y >= boxes[from]!.top
  const step = down ? 1 : -1
  let to = from
  for (let index = from + step; boxes[index]; index += step) {
    const { top, height } = boxes[index]!
    // How far into it, from the side the finger comes from.
    const depth = (down ? y - top : top + height - y) / height
    const isJoinable = canJoin(index)
    if (depth > (isJoinable ? 0.75 : 0.5)) to = index
    else return isJoinable && depth > 0.25 ? { to, onto: index } : { to }
  }
  return { to }
}

/**
 * Dragging by a handle. Nothing moves in the page itself until `drop` is done: the items only look
 * moved, because an element that is really moved loses the finger that holds it.
 */
export function useReorder(list: Ref<HTMLElement | undefined>, drop: (from: number, to: number, onto?: number) => Promise<unknown>, on: { canJoin?: (from: number, index: number) => boolean; lift?: (index: number) => void; move?: () => void } = {}) {
  const drag = ref<Drag>()
  const settling = ref(false)
  let pointer: number | undefined
  let screenX = 0
  let screenY = 0
  let frame = 0
  let hold: ReturnType<typeof setTimeout> | undefined
  let hasMoved = false

  const follow = () => {
    if (!drag.value) return
    const { boxes, from, startY } = drag.value
    const [first, item, last] = [boxes[0]!, boxes[from]!, boxes.at(-1)!]
    // Not out of the list, which would also make the page longer and longer.
    const highest = first.top - item.top
    const lowest = last.top + last.height - item.top - item.height
    const dy = Math.min(lowest, Math.max(highest, screenY + window.scrollY - startY))
    drag.value.y = startY + dy
    const { to, onto } = landingAt(boxes, from, screenY + window.scrollY, (index) => on.canJoin?.(from, index) ?? false)
    drag.value = { ...drag.value, to, onto }
  }
  const scrollAlong = () => {
    const step = !hasMoved ? 0 : screenY < EDGE ? -SCROLL_STEP : screenY > window.innerHeight - EDGE ? SCROLL_STEP : 0
    if (step !== 0) {
      window.scrollBy(0, step)
      follow()
    }
    frame = requestAnimationFrame(scrollAlong)
  }
  const onMove = (event: PointerEvent) => {
    if (event.pointerId !== pointer) return
    if (!drag.value) {
      // The finger is on its way somewhere else, such as down the page.
      if (Math.hypot(event.clientX - screenX, event.clientY - screenY) > STEADY_HOLD) stop()
      return
    }
    if (!hasMoved && Math.abs(event.clientY - screenY) > STEADY) {
      hasMoved = true
      on.move?.()
    }
    if (!hasMoved) return
    screenY = event.clientY
    follow()
  }
  function stop() {
    pointer = undefined
    clearTimeout(hold)
    cancelAnimationFrame(frame)
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onCancel)
  }
  /** Also for when the list turns into another one. */
  function cancel() {
    stop()
    drag.value = undefined
  }
  const onCancel = (event: PointerEvent) => {
    if (event.pointerId === pointer) cancel()
  }
  async function onUp(event: PointerEvent) {
    if (event.pointerId !== pointer) return
    stop()
    if (!drag.value) return
    const { from, to, onto } = drag.value
    settling.value = true
    try {
      if (hasMoved && (from !== to || onto !== undefined)) await drop(from, to, onto)
    } finally {
      settling.value = false
      drag.value = undefined
    }
  }

  function start(event: PointerEvent, index: number) {
    if (drag.value || pointer !== undefined || event.button !== 0) return
    pointer = event.pointerId
    hasMoved = false
    screenX = event.clientX
    screenY = event.clientY
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    // Also when the page starts to scroll.
    window.addEventListener('pointercancel', onCancel)
    hold = setTimeout(() => lift(index), HOLD_MS)
  }

  async function lift(index: number) {
    const held = pointer
    holdBuzz()
    on.lift?.(index)
    // What it closes makes the list shorter.
    await nextTick()
    if (!list.value || pointer === undefined || pointer !== held) return
    const y = screenY + window.scrollY
    const boxes = [...list.value.children].map((item) => {
      const { top, height } = item.getBoundingClientRect()
      return { top: top + window.scrollY, height }
    })
    drag.value = { from: index, to: index, startY: y, y, boxes }
    frame = requestAnimationFrame(scrollAlong)
  }

  /** Once the item is loose, the page must stay where it is. Android decides that at the first move. */
  const onTouchMove = (event: TouchEvent) => {
    if (drag.value && event.cancelable) event.preventDefault()
  }

  /** The arrow keys do the same. */
  async function onKey(event: KeyboardEvent, index: number, count: number) {
    const to = index + (event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0)
    if (to === index) return
    event.preventDefault()
    if (to < 0 || to >= count) return
    const handle = event.currentTarget as HTMLElement
    await drop(index, to)
    // An element loses the focus when it is moved or disabled, and then the next key would do nothing.
    await nextTick()
    handle.focus()
  }

  const offset = (index: number): number => {
    if (!drag.value) return 0
    const { from, to, y, startY, boxes } = drag.value
    const { height } = boxes[from]!
    if (index === from) {
      if (!settling.value) return y - startY
      // In its new place, until the list has really changed.
      const between = to > from ? boxes.slice(from + 1, to + 1) : boxes.slice(to, from)
      return Math.sign(to - from) * between.reduce((sum, box) => sum + box.height, 0)
    }
    if (index > from && index <= to) return -height
    if (index < from && index >= to) return height
    return 0
  }

  onUnmounted(stop)
  return {
    start,
    onTouchMove,
    cancel,
    onKey,
    dragged: computed(() => drag.value?.from),
    /** Where it would land. */
    target: computed(() => drag.value?.to),
    onto: computed(() => drag.value?.onto),
    styleOf: (index: number) => (drag.value ? { transform: `translateY(${offset(index)}px)` } : undefined),
  }
}
