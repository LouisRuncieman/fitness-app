import { Capacitor, registerPlugin } from '@capacitor/core'

const Speech = registerPlugin<{ listen(options: { language: string; prompt: string }): Promise<{ text: string }> }>('Speech')

/** What the phone heard, or nothing if its window was closed. Elsewhere there is only typing. */
export async function listen(): Promise<string> {
  if (!Capacitor.isNativePlatform()) return ''
  const { text } = await Speech.listen({ language: navigator.language, prompt: 'Squat, 3 sets of 5 at 95 kilos, then…' })
  return text.trim()
}
