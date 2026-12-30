// @vitest-environment happy-dom
import { nextTick } from 'vue'
import { beforeEach, expect, it, vi } from 'vitest'

const phone = { matches: false, change: () => {} }
const setStyle = vi.fn(async () => {})
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true },
  SystemBars: { setStyle: (options: unknown) => (setStyle as (options: unknown) => Promise<void>)(options) },
  SystemBarsStyle: { Dark: 'DARK', Light: 'LIGHT' },
}))

async function start() {
  vi.resetModules()
  const theme = await import('./theme')
  theme.startTheme()
  return theme
}
const shown = () => ({ ...document.documentElement.dataset })

beforeEach(() => {
  localStorage.clear()
  setStyle.mockClear()
  phone.matches = false
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return phone.matches
    },
    addEventListener: (_event: string, listener: () => void) => (phone.change = listener),
  }))
})

it('follows the phone until light or dark is chosen', async () => {
  const theme = await start()
  expect(shown()).toEqual({ mode: 'light', palette: 'ember' })
  phone.matches = true
  phone.change()
  expect(shown().mode).toBe('dark')
  expect(setStyle).toHaveBeenLastCalledWith({ style: 'DARK' })
  theme.mode.value = 'light'
  await nextTick()
  phone.change()
  expect(shown().mode).toBe('light')
  expect(setStyle).toHaveBeenLastCalledWith({ style: 'LIGHT' })
})

it('remembers the choice, and ignores a stored value it does not know', async () => {
  const theme = await start()
  theme.mode.value = 'dark'
  theme.palette.value = 'signal'
  await nextTick()
  await start()
  expect(shown()).toEqual({ mode: 'dark', palette: 'signal' })
  localStorage.setItem('palette', 'toString')
  await start()
  expect(shown()).toEqual({ mode: 'dark', palette: 'ember' })
})
