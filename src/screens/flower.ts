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

const RINGS = 15
export const FLOWER = `M-13 0a13 13 0 1 0 26 0a13 13 0 1 0-26 0${Array.from({ length: RINGS }, (_, ring) => petals(56 + ring * 40, Math.min(46, 19 + ring * 9))).join('')}`
