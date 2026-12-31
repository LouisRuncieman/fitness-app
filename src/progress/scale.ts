export interface Scale {
  low: number
  high: number
  /** Bottom to top, both ends included. */
  ticks: number[]
}

const ROUND = [1, 2, 2.5, 5, 10]

/** Three lines at round numbers around the values. `steps` are for units that are not decimal, such as seconds. */
export function scaleFor(values: number[], fromZero: boolean, steps?: number[]): Scale {
  const least = fromZero ? 0 : Math.min(...values)
  const most = Math.max(...values)
  const needed = Math.max((most - least) / 2, most * 0.01, 1e-6)
  const size = 10 ** Math.floor(Math.log10(needed))
  const choices = steps ? [...steps, ...ROUND.map((step) => step * size)] : [...ROUND, 20, 50].map((step) => step * size)
  for (const step of choices.sort((a, b) => a - b)) {
    if (step < needed && !(steps?.includes(step) && step >= needed)) continue
    const low = Math.floor(least / step + 1e-9) * step
    if (low + 2 * step >= most - 1e-9) return { low, high: low + 2 * step, ticks: [low, low + step, low + 2 * step] }
  }
  return { low: least, high: most, ticks: [least, most] }
}
