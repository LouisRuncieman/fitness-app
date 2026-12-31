import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'

/** Private app storage: kept across updates, deleted if the app is uninstalled. */
export const inStorage = (path: string) => ({ directory: Directory.Data, encoding: Encoding.UTF8, path })
export type StoredFile = ReturnType<typeof inStorage>

/** Undefined only if the file does not exist yet. Any other problem must be shown, not hidden. */
export async function readText(file: StoredFile): Promise<string | undefined> {
  try {
    const { data } = await Filesystem.readFile(file)
    return typeof data === 'string' ? data : await data.text()
  } catch (error) {
    if (isMissingFile(error)) return undefined
    throw error
  }
}

export function isMissingFile(error: unknown): boolean {
  const { code, message } = error as { code?: string; message?: string }
  // The browser version has no error codes.
  return Capacitor.isNativePlatform() ? code === 'OS-PLUG-FILE-0008' : message === 'File does not exist.'
}
