const MIN_DISTANCE = 60

/** 1 for a swipe to the left (next), -1 for a swipe to the right (previous), 0 for neither. */
export function swipeStep(dx: number, dy: number): -1 | 0 | 1 {
  // Mostly vertical movement is scrolling.
  if (Math.abs(dx) < MIN_DISTANCE || Math.abs(dx) < 2 * Math.abs(dy)) return 0
  return dx < 0 ? 1 : -1
}
