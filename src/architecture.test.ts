import { expect, it } from 'vitest'

/*
 * How the code is layered. A failure here means a new import points the wrong way: move what is shared
 * into a module lower down, rather than changing the rule.
 */

const files = Object.fromEntries(
  Object.entries(import.meta.glob<string>(['./**/*.{ts,vue}', '!./**/*.test.ts', '!./**/*.d.ts', '!./testing/**'], { query: '?raw', import: 'default', eager: true })).map(([path, text]) => [path.slice(2), text]),
)

/** What a file imports from the app. Types alone are left out, as they are gone once it is built. */
function importsOf(path: string) {
  return [...files[path]!.matchAll(/^(?:import|export)\s+(?!type\s)(?:[^'"]*?\sfrom\s+)?['"](\.[^'"]+)['"]/gm)].flatMap(([, to]) => {
    const target = new URL(to!, `file:///${path}`).pathname.slice(1)
    return [target, `${target}.ts`].find((candidate) => candidate in files) ?? []
  })
}

it('has no files that import each other in a circle', () => {
  const done = new Set<string>()
  const circles: string[] = []
  const visit = (path: string, trail: string[]) => {
    if (trail.includes(path)) circles.push([...trail.slice(trail.indexOf(path)), path].join(' → '))
    else if (!done.has(path)) {
      for (const next of importsOf(path)) visit(next, [...trail, path])
      done.add(path)
    }
  }
  for (const path of Object.keys(files)) visit(path, [])
  expect(circles).toEqual([])
})

it('keeps rules out of the screens: only the app itself imports from them', () => {
  const wrong = Object.keys(files)
    .filter((path) => !path.startsWith('screens/') && path !== 'App.vue' && path !== 'main.ts')
    .flatMap((path) => importsOf(path).filter((to) => to.startsWith('screens/')).map((to) => `${path} → ${to}`))
  expect(wrong).toEqual([])
})

it('opens the log only where it is kept safe', () => {
  const users = Object.keys(files).filter((path) => /\bLOG\b|['"]log\.jsonl['"]/.test(files[path]!))
  expect(users.sort()).toEqual(['backup/backup.ts', 'backup/safety.ts', 'log/storage.ts'])
})
