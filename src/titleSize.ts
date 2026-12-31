/** Font size for a day's title: as large as its longest word allows inside the card, and smaller for long titles. */
export function titleSize(title: string): string {
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length))
  // One letter of the display font is up to about 0.8 of its size wide.
  return `min(${title.length > 14 ? 1.75 : 2.5}rem, ${Math.floor(100 / (longest * 0.8))}cqi)`
}
