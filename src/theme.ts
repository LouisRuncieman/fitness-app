import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { ref, watch } from 'vue'

export const MODES = { system: 'Phone', light: 'Light', dark: 'Dark' } as const
export const PALETTES = {
  ember: 'Ember',
  doubloon: 'Doubloon',
  signal: 'Signal',
  coral: 'Coral and Plum',
} as const
export type Mode = keyof typeof MODES
export type Palette = keyof typeof PALETTES

/** Storage can be blocked or hold an old value, and a theme is never worth failing to start over. */
function stored<T extends string>(key: string, options: Record<T, string>, fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    return value !== null && Object.hasOwn(options, value) ? (value as T) : fallback
  } catch {
    return fallback
  }
}

export const mode = ref(stored<Mode>('mode', MODES, 'system'))
export const palette = ref(stored<Palette>('palette', PALETTES, 'ember'))

const phoneIsDark = matchMedia('(prefers-color-scheme: dark)')

function apply() {
  const dark = mode.value === 'dark' || (mode.value === 'system' && phoneIsDark.matches)
  document.documentElement.dataset.mode = dark ? 'dark' : 'light'
  document.documentElement.dataset.palette = palette.value
  // The clock and battery must stay readable when the app and the phone differ.
  if (Capacitor.isNativePlatform()) {
    SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {})
  }
}

export function startTheme() {
  apply()
  phoneIsDark.addEventListener('change', apply)
  watch([mode, palette], () => {
    apply()
    try {
      localStorage.setItem('mode', mode.value)
      localStorage.setItem('palette', palette.value)
    } catch {
      // The choice still holds until the app closes.
    }
  })
}
