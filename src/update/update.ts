import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { ref } from 'vue'

/*
 * New versions of the app, from its releases on GitHub. Nothing is installed by itself: Android asks
 * first, and only takes a version that is signed with the same key.
 */

/** Never one from a branch, however many of those there are. */
const LATEST = 'https://api.github.com/repos/LouisRuncieman/quarter/releases/latest'
/** New versions can follow each other within minutes. GitHub answers a phone 60 times an hour. */
const ASK_EVERY_MS = 2 * 60_000

export const version = import.meta.env.VITE_APP_VERSION ?? 'dev'

export interface Release {
  version: string
  url: string
  sha256: string
}

const Update = registerPlugin<{
  install(options: { url: string; sha256: string }): Promise<void>
  addListener(event: 'progress', listener: (progress: { percent: number }) => void): Promise<PluginListenerHandle>
}>('Update')

/** 0.0.57 is build 57. Undefined for a version made while developing. */
const buildOf = (name: string) => {
  const build = /^v?0\.0\.(\d+)$/.exec(name)?.[1]
  return build === undefined ? undefined : Number(build)
}

/** The release GitHub answered with, if it is later than this version. One from a branch is a prerelease. One that is still being uploaded has no file yet. */
export function newer(answer: unknown, current: string): Release | undefined {
  const { tag_name = '', prerelease, assets = [] } = (answer ?? {}) as { tag_name?: string; prerelease?: boolean; assets?: { name?: string; state?: string; browser_download_url?: string; digest?: string | null }[] }
  const own = buildOf(current)
  const build = buildOf(tag_name)
  const file = assets.find(({ name, state }) => name === 'quarter.apk' && state === 'uploaded')
  const sha256 = /^sha256:([0-9a-f]{64})$/i.exec(file?.digest ?? '')?.[1]
  if (own === undefined || build === undefined || build <= own || prerelease || !file?.browser_download_url || !sha256) return undefined
  return { version: `0.0.${build}`, url: file.browser_download_url, sha256 }
}

/** The version that can be installed, once known. */
export const available = ref<Release>()
let checkedAt = -Infinity

/** Asks GitHub for the latest version, at most every two minutes unless the user asks. */
export async function checkForUpdate(isAsked = false): Promise<void> {
  if (!Capacitor.isNativePlatform() || (!isAsked && Date.now() - checkedAt < ASK_EVERY_MS)) return
  checkedAt = Date.now()
  let response: Response
  try {
    response = await fetch(LATEST, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' })
  } catch {
    // Offline when the app was opened, so the next time may be better.
    checkedAt = -Infinity
    throw new Error('GitHub could not be reached. Is the phone online?')
  }
  if (!response.ok) throw new Error(`GitHub answered with error ${response.status}. Try again later.`)
  available.value = newer(await response.json(), version)
}

/** Downloads it and opens Android's own question. */
export async function install({ url, sha256 }: Release, onProgress: (percent: number) => void): Promise<void> {
  const listener = await Update.addListener('progress', ({ percent }) => onProgress(percent))
  try {
    await Update.install({ url, sha256 })
  } finally {
    await listener.remove()
  }
}
