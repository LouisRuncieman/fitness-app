import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { ref, watch } from 'vue'

export const MODES = { system: 'Phone', light: 'Light', dark: 'Dark' } as const
export type Mode = keyof typeof MODES

/** Storage can be blocked or hold an old value, and a theme is never worth failing to start over. */
function storedMode(): Mode {
  try {
    const value = localStorage.getItem('mode')
    return value !== null && Object.hasOwn(MODES, value) ? (value as Mode) : 'system'
  } catch {
    return 'system'
  }
}

export const mode = ref(storedMode())

const phoneIsDark = matchMedia('(prefers-color-scheme: dark)')

function apply() {
  const dark = mode.value === 'dark' || (mode.value === 'system' && phoneIsDark.matches)
  document.documentElement.dataset.mode = dark ? 'dark' : 'light'
  // The clock and battery must stay readable when the app and the phone differ.
  if (Capacitor.isNativePlatform()) {
    SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {})
  }
}

export function startTheme() {
  apply()
  phoneIsDark.addEventListener('change', apply)
  watch(mode, () => {
    apply()
    try {
      localStorage.setItem('mode', mode.value)
    } catch {
      // The choice still holds until the app closes.
    }
  })
}
