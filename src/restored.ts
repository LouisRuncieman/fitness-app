import { Capacitor, registerPlugin } from '@capacitor/core'

const Screen = registerPlugin<{ wasRestored(): Promise<{ restored: boolean }> }>('Screen')

/** Runs `then` if Android is bringing back an app it closed itself. A fresh start opens on Home. */
export function ifRestored(then: () => void): void {
  // A browser has no such thing, and a reload keeps the page.
  if (!Capacitor.isNativePlatform()) return then()
  void Promise.resolve()
    .then(() => Screen.wasRestored())
    // If it cannot tell, it opens on Home.
    .then(({ restored }) => restored && then())
    .catch(() => {})
}
