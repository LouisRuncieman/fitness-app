// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'

const MILLION = 1_000_000
/** As when the app starts. */
async function start() {
  vi.resetModules()
  return { ...(await import('./spend')), ...(await import('./level')) }
}
const answer = (input: number, output: number) => () => Promise.resolve({ usage: { input_tokens: input, output_tokens: output } })

beforeEach(() => {
  localStorage.clear()
  vi.useRealTimers()
})

it('spends nothing on Basic', async () => {
  const { spend } = await start()
  const call = vi.fn(answer(1, 1))
  await expect(spend('claude-haiku-5-5', { input: 1, output: 1 }, call)).rejects.toThrow('limit')
  expect(call).not.toHaveBeenCalled()
})

it('counts what was really used, and refuses a call that might not fit', async () => {
  const { spend, setLevel, spentThisMonth } = await start()
  setLevel('premium')
  await spend('claude-sonnet-5-6', { input: 1000, output: 50_000 }, answer(1000, 40_000))
  expect(spentThisMonth()).toBeCloseTo(0.402)
  const call = vi.fn(answer(1, 1))
  await expect(spend('claude-sonnet-5-6', { input: 0, output: 0.16 * MILLION }, call)).rejects.toThrow('limit')
  expect(call).not.toHaveBeenCalled()
})

it('keeps the count of a call that failed, and over a restart', async () => {
  const first = await start()
  first.setLevel('premium')
  await expect(first.spend('claude-sonnet-5-6', { input: 0, output: 100_000 }, () => Promise.reject(new Error('cut off')))).rejects.toThrow('cut off')
  expect((await start()).spentThisMonth()).toBeCloseTo(1)
})

it('starts again next month, but not when the clock is set back', async () => {
  vi.useFakeTimers({ now: new Date('2027-02-10T00:00:00Z') })
  localStorage.setItem('aiSpend', '{"month":"2027-01","usd":2}')
  expect((await start()).spentThisMonth()).toBe(0)
  localStorage.setItem('aiSpend', '{"month":"2027-03","usd":2}')
  expect((await start()).spentThisMonth()).toBe(2)
})

it('spends nothing more this month if the count is damaged', async () => {
  localStorage.setItem('aiSpend', '{"mon')
  const { spend, setLevel } = await start()
  setLevel('pro')
  await expect(spend('claude-haiku-5-5', { input: 1, output: 1 }, answer(1, 1))).rejects.toThrow('limit')
})

it('keeps what was set aside if the bill cannot be read', async () => {
  const { spend, setLevel, spentThisMonth } = await start()
  setLevel('premium')
  await spend('claude-sonnet-5-6', { input: 0, output: 100_000 }, () => Promise.resolve({ usage: {} as never }))
  expect(spentThisMonth()).toBeCloseTo(1)
})

it('takes nothing off a new month for a call that began in the last one', async () => {
  vi.useFakeTimers({ now: new Date('2027-01-31T23:59:59Z') })
  const { spend, setLevel, spentThisMonth } = await start()
  setLevel('premium')
  await spend('claude-sonnet-5-6', { input: 0, output: 190_000 }, async () => {
    vi.setSystemTime(new Date('2027-02-01T00:00:01Z'))
    await spend('claude-sonnet-5-6', { input: 0, output: 150_000 }, answer(0, 150_000))
    return { usage: { input_tokens: 0, output_tokens: 10 } }
  })
  expect(spentThisMonth()).toBeCloseTo(1.5)
})
