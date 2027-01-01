import { registerPlugin } from '@capacitor/core'

/*
 * The owner's own Anthropic API key. It is typed in, never built into the app: the repository and its
 * downloads are public. It is encrypted on the phone and left out of backups.
 */
const Secrets = registerPlugin<{ read(options: { name: string }): Promise<{ text?: string }>; write(options: { name: string; text?: string }): Promise<void> }>('Secrets')

export const hasKey = async () => !!(await Secrets.read({ name: 'ai' })).text
/** Without a key, the stored one is deleted. */
export const saveKey = (key: string | undefined) => Secrets.write({ name: 'ai', ...(key && { text: key }) })
