import lines from './lines.json'

export type LineKind = keyof typeof lines

export interface Line {
  text: string
  /** Only for quotes. The others are the app's own words. */
  by?: string
}

/** Goes through a list in order. `position` must depend on the date alone, so scheduling again never changes a line. */
export function lineAt(kind: LineKind, position: number): Line {
  const list: Line[] = lines[kind]
  return list[position % list.length]!
}

/** A quote gets its marks. */
export const wordsOf = ({ text, by }: Line) => (by ? `“${text.replace('--', ' ')}”` : text)
export const asText = (line: Line) => (line.by ? `${wordsOf(line)} ${line.by}` : line.text)
