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

/** Where an item dragged by `dy` belongs: past every other item whose middle its leading edge has crossed. */
export function placeAt(boxes: Drag['boxes'], from: number, dy: number): number {
  const { top, height } = boxes[from]!
  const middle = (box: Drag['boxes'][number]) => box.top + box.height / 2
  const passedUp = boxes.slice(0, from).filter((box) => top + dy < middle(box)).length
  const passedDown = boxes.slice(from + 1).filter((box) => top + height + dy > middle(box)).length
  return from - passedUp + passedDown
}

/**
 * Dragging by a handle. Nothing moves in the page itself until `drop` is done: the items only look
 * moved, because an element that is really moved loses the finger that holds it.
 */
export function useReorder(list: Ref<HTMLElement | undefined>, drop: (from: number, to: number) => Promise<unknown>) {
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
    drag.value.to = placeAt(boxes, from, dy)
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
    if (Math.abs(event.clientY - screenY) > STEADY) hasMoved = true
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
    const { from, to } = drag.value
    settling.value = true
    try {
      if (from !== to) await drop(from, to)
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

  function lift(index: number) {
    if (!list.value) return
    holdBuzz()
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
    styleOf: (index: number) => (drag.value ? { transform: `translateY(${offset(index)}px)` } : undefined),
  }
}
