import { expect, it } from 'vitest'
import { createQueue } from './queue'

it('runs one at a time, in order, also after one that failed', async () => {
  const inTurn = createQueue()
  const steps: string[] = []
  const action = (name: string, wait: number, fails = false) =>
    inTurn(async () => {
      steps.push(`${name} starts`)
      await new Promise((done) => setTimeout(done, wait))
      steps.push(`${name} ends`)
      if (fails) throw new Error(name)
      return name
    })
  const results = await Promise.allSettled([action('a', 5, true), action('b', 0), action('c', 0)])
  expect(steps).toEqual(['a starts', 'a ends', 'b starts', 'b ends', 'c starts', 'c ends'])
  expect(results.map(({ status }) => status)).toEqual(['rejected', 'fulfilled', 'fulfilled'])
})
