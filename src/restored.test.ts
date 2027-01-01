import { beforeEach, expect, it, vi } from 'vitest'
import { ifRestored } from './restored'

const native = vi.hoisted(() => ({ wasRestored: vi.fn() }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true }, registerPlugin: () => native }))

beforeEach(() => vi.resetAllMocks())

it('only brings the page back if Android closed the app itself', async () => {
  const then = vi.fn()
  for (const restored of [false, true]) {
    native.wasRestored.mockResolvedValue({ restored })
    ifRestored(then)
    await new Promise((resolve) => setTimeout(resolve))
    expect(then).toHaveBeenCalledTimes(restored ? 1 : 0)
  }
})
