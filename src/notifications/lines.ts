import lines from './lines.json'

export type LineKind = keyof typeof lines

interface Line {
  text: string
  /** Only for quotes. The others are the app's own words. */
  by?: string
}

/** Goes through a list in order. `position` must depend on the date alone, so scheduling again never changes a line. */
export function lineAt(kind: LineKind, position: number): string {
  const list: Line[] = lines[kind]
  const { text, by } = list[position % list.length]!
  return by ? `“${text.replace('--', ' ')}” ${by}` : text
}
