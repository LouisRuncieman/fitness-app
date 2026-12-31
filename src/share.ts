import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

/** Opens the share sheet with a copy, so what is stored stays untouched. False if Android says it was cancelled. */
export async function shareFile(path: string, data: string, dialogTitle: string): Promise<boolean> {
  const { uri } = await Filesystem.writeFile({ path, directory: Directory.Cache, encoding: Encoding.UTF8, data })
  try {
    await Share.share({ files: [uri], dialogTitle })
    return true
  } catch (error) {
    // Android also reports this after some successful shares, so it is not worth showing.
    if (!(error instanceof Error && error.message === 'Share canceled')) throw error
    return false
  }
}
