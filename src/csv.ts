/**
 * Parses CSV text into rows of cells, including quoted commas, quotes and line breaks.
 * Throws if the quotes do not add up, because rows could then be swallowed without a trace.
 */
export function parseCsv(text: string, separator = ','): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  /** The quoted part of this cell has ended. */
  let closed = false

  const endRow = () => {
    row.push(cell)
    if (row.length > 1 || row[0] !== '') rows.push(row)
    row = []
    cell = ''
    closed = false
  }

  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  for (let i = 0; i < source.length; i++) {
    const char = source[i]
    if (quoted) {
      if (char !== '"') cell += char
      else if (source[i + 1] === '"') {
        cell += '"'
        i++
      } else {
        quoted = false
        closed = true
      }
    } else if (char === separator) {
      row.push(cell)
      cell = ''
      closed = false
    } else if (char === '\n') endRow()
    else if (closed) {
      if (char?.trim()) throw new Error(`The quotes are wrong after "${cell.slice(0, 40)}". Write a quote inside a quoted cell twice.`)
    } else if (char === '"' && cell.trim() === '') {
      // Anywhere else it is only text, such as the inches of a 24" box.
      quoted = true
      cell = ''
    } else cell += char
  }
  if (quoted) throw new Error(`A quote is never closed, before "${cell.trim().slice(0, 40)}"`)
  endRow()
  return rows
}

/** Writes CSV text that spreadsheets open correctly, quoting cells only where needed. */
export function formatCsv(rows: string[][]): string {
  const cell = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)
  // The byte order mark makes Excel read × and – correctly.
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',') + '\r\n').join('')
}
