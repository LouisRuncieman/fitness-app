/*
 * A five-petalled flower with rings that follow it, for yoga. The widgets draw the same (TypePattern.java).
 * In px, around its middle.
 */
const PETALS = 5
const TURN = (2 * Math.PI) / PETALS
/** A little turned, so that no petal stands straight down. */
const START = Math.PI * 0.18

const at = (radius: number, angle: number) => `${(radius * Math.sin(angle)).toFixed(1)} ${(-radius * Math.cos(angle)).toFixed(1)}`

/** Round petals with their tips at `radius`, and dips between them. */
function petals(radius: number, depth: number): string {
  const dip = radius - depth
  const bulge = dip + (depth * 4) / 3
  return `M${at(dip, START - TURN / 2)}${Array.from({ length: PETALS }, (_, petal) => {
    const from = START + (petal - 0.5) * TURN
    return `C${at(bulge, from + TURN * 0.1)} ${at(bulge, from + TURN * 0.9)} ${at(dip, from + TURN)}`
  }).join('')}z`
}

/** With its outermost petals at least `reach` from its middle. */
export const flower = (reach: number) => Array.from({ length: Math.ceil((reach - 58) / 52) + 1 }, (_, ring) => petals(58 + ring * 52, Math.min(60, 20 + ring * 12))).join('')
