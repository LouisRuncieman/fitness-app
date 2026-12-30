import { Capacitor } from '@capacitor/core'
import { Haptics, NotificationType } from '@capacitor/haptics'

/** A short buzz after saving. It is only a nicety, so a phone that cannot do it is not an error. */
export function successBuzz() {
  if (Capacitor.isNativePlatform()) Haptics.notification({ type: NotificationType.Success }).catch(() => {})
}
