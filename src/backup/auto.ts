import { Capacitor, registerPlugin } from '@capacitor/core'
import { Filesystem } from '@capacitor/filesystem'
import { ref } from 'vue'
import { inStorage } from '../files'
import { readSettings } from './backup'

/*
 * The backup that Android makes by itself, also when the app is not opened. It is written natively
 * (AutoBackup.java), from the app's files. The choices kept in the web view are written to a file for it.
 */

export type Every = 'day' | 'week'
/** One file written over, or a new one each time. */
export type Mode = 'one' | 'each'
export interface AutoStatus {
  isOn: boolean
  every: Every
  mode: Mode
  isInDrive?: boolean
  /** When it last worked, in milliseconds. */
  lastAt?: number
  error?: string
}

const Plugin = registerPlugin<{
  status(): Promise<AutoStatus>
  choose(options: { mode: Mode; every: Every }): Promise<void>
  every(options: { every: Every }): Promise<void>
  stop(): Promise<void>
}>('AutoBackup')

export const hasAutoBackup = () => Capacitor.isNativePlatform()
export const autoStatus = ref<AutoStatus>()

/** On opening and leaving the app. Failing must not disturb anything: the last file written then stays. */
export async function refreshAutoBackup(): Promise<void> {
  if (!hasAutoBackup()) return
  try {
    await Filesystem.writeFile({ ...inStorage('auto-backup-settings.json'), data: JSON.stringify(readSettings()) })
    autoStatus.value = await Plugin.status()
  } catch {
    // Settings shows what is known.
  }
}

const then = async (done: Promise<void>) => {
  try {
    await done
  } finally {
    await refreshAutoBackup()
  }
}
export const chooseAutoBackup = async (mode: Mode, every: Every) => {
  // Before the first one is made.
  await refreshAutoBackup()
  await then(Plugin.choose({ mode, every }))
}
export const setEvery = (every: Every) => then(Plugin.every({ every }))
export const stopAutoBackup = () => then(Plugin.stop())
