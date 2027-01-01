export type TileSize = 'third' | 'half' | 'wide'

/**
 * How wide each tile of All days is: three in a row, and a few that have a row to themselves. What is left over
 * before one of those goes two in a row, so a day is never as wide as today only because of where it landed.
 */
export function tileSizes(isWide: boolean[]): TileSize[] {
  const sizes: TileSize[] = []
  let run = 0
  const endRun = () => {
    const halves = run % 3 === 1 ? Math.min(run, 4) : run % 3
    for (let index = 0; index < run; index++) sizes.push(index < run - halves ? 'third' : 'half')
    run = 0
  }
  for (const wide of isWide) {
    if (!wide) run++
    else {
      endRun()
      sizes.push('wide')
    }
  }
  endRun()
  return sizes
}
