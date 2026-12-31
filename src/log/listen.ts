import { Capacitor, registerPlugin } from '@capacitor/core'

const Speech = registerPlugin<{ listen(options: { language: string; prompt: string }): Promise<{ text: string }> }>('Speech')

/** What the phone heard, or "" if its window was closed. Undefined where there is only typing. */
export async function listen(): Promise<string | undefined> {
  if (!Capacitor.isNativePlatform()) return undefined
  const { text } = await Speech.listen({ language: navigator.language, prompt: 'Squat, 3 sets of 5 at 95 kilos, then…' })
  return text.trim()
}
