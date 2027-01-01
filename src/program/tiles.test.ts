import { expect, it } from 'vitest'
import { tileSizes } from './tiles'

const row = (text: string) => tileSizes([...text].map((letter) => letter === 'W')).map((size) => size[0]!).join('')

it('puts three in a row, and never leaves one over beside a wide one', () => {
  expect(['......', '.....W', '....W...', '.......', 'W', '', '..WW.'].map(row)).toEqual(['tttttt', 'ttthhw', 'hhhhwttt', 'ttthhhh', 'w', '', 'hhwwh'])
})
