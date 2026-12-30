import lines from './lines.json'

export type LineKind = keyof typeof lines

interface Line {
  text: string
  /** Only for quotes. The others are the app's own words. */
  by?: string
}

/**
 * The line for a date. It depends on the date alone, so scheduling again never changes it, and each
 * list is gone through in order before anything repeats.
 */
export function lineFor(date: string, kind: LineKind): string {
  const list: Line[] = lines[kind]
  const day = Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000)
  const { text, by } = list[day % list.length]!
  return by ? `“${text.replace('--', ' ')}” ${by}` : text
}
